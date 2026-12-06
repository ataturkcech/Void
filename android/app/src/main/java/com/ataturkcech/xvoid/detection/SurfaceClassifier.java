package com.ataturkcech.xvoid.detection;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Layer 2: Data-driven Surface Classifier with ordered fallback signals and hysteresis.
 */
public final class SurfaceClassifier {

    public enum SurfaceState {
        FEED,
        NOT_FEED,
        UNKNOWN
    }

    public static final class ClassificationResult {
        public final SurfaceState state;
        public final SurfaceState rawState;
        public final List<String> matchedSignals;
        public final String activeItemSignature;
        public final String reason;

        public ClassificationResult(
                SurfaceState state,
                SurfaceState rawState,
                List<String> matchedSignals,
                String activeItemSignature,
                String reason
        ) {
            this.state = state;
            this.rawState = rawState;
            this.matchedSignals = matchedSignals == null ? Collections.emptyList() : Collections.unmodifiableList(matchedSignals);
            this.activeItemSignature = activeItemSignature == null ? "" : activeItemSignature;
            this.reason = reason == null ? "" : reason;
        }
    }

    private static final class HysteresisState {
        SurfaceState stableState = SurfaceState.UNKNOWN;
        long feedCandidateSinceMs = -1L;
        long nonFeedSinceMs = -1L;
    }

    private static final int MAX_SCAN_NODES = 250;

    private final RuleStore ruleStore;
    private final Map<String, HysteresisState> hysteresisByPkg = new HashMap<>();

    public SurfaceClassifier(RuleStore ruleStore) {
        this.ruleStore = ruleStore;
    }

    public RuleSet getRuleSet() {
        return ruleStore.getActiveRuleSet();
    }

    public void resetPackage(String packageName) {
        if (packageName != null) {
            hysteresisByPkg.remove(packageName);
        }
    }

    public void resetAll() {
        hysteresisByPkg.clear();
    }

    /**
     * Evaluates raw surface state + applies enter/exit hysteresis using monotonic time.
     */
    public synchronized ClassificationResult classify(
            String packageName,
            String activityClass,
            NodeSnapshot root,
            boolean imeOpen,
            long nowElapsedMs
    ) {
        ClassificationResult raw = classifyRaw(packageName, activityClass, root, imeOpen);
        RuleSet rules = ruleStore.getActiveRuleSet();
        HysteresisState hs = hysteresisByPkg.computeIfAbsent(packageName == null ? "" : packageName, k -> new HysteresisState());

        if (raw.rawState == SurfaceState.FEED) {
            hs.nonFeedSinceMs = -1L;
            if (hs.stableState == SurfaceState.FEED) {
                return new ClassificationResult(SurfaceState.FEED, raw.rawState, raw.matchedSignals, raw.activeItemSignature, raw.reason);
            }
            if (hs.feedCandidateSinceMs < 0L) {
                hs.feedCandidateSinceMs = nowElapsedMs;
            }
            if (nowElapsedMs - hs.feedCandidateSinceMs >= rules.hysteresisEnterMs) {
                hs.stableState = SurfaceState.FEED;
                return new ClassificationResult(SurfaceState.FEED, raw.rawState, raw.matchedSignals, raw.activeItemSignature, raw.reason);
            }
            // Still in hysteresis warm-up (< 1s): do not enter FEED yet
            return new ClassificationResult(SurfaceState.UNKNOWN, raw.rawState, raw.matchedSignals, raw.activeItemSignature, "hysteresis_enter_wait");
        }

        // raw is NOT_FEED or UNKNOWN
        hs.feedCandidateSinceMs = -1L;
        if (raw.rawState == SurfaceState.NOT_FEED) {
            // Explicit NOT_FEED (DM, Home, Comments, Profile) exits FEED immediately
            hs.nonFeedSinceMs = -1L;
            hs.stableState = SurfaceState.NOT_FEED;
            return new ClassificationResult(SurfaceState.NOT_FEED, raw.rawState, raw.matchedSignals, raw.activeItemSignature, raw.reason);
        }

        if (hs.stableState == SurfaceState.FEED) {
            if (hs.nonFeedSinceMs < 0L) {
                hs.nonFeedSinceMs = nowElapsedMs;
            }
            if (nowElapsedMs - hs.nonFeedSinceMs >= rules.hysteresisExitMs) {
                hs.stableState = raw.rawState;
                return new ClassificationResult(raw.rawState, raw.rawState, raw.matchedSignals, raw.activeItemSignature, raw.reason);
            }
            // Stay in FEED during exit hysteresis (~2s) on transient UNKNOWN
            return new ClassificationResult(SurfaceState.FEED, raw.rawState, raw.matchedSignals, raw.activeItemSignature, "hysteresis_exit_hold");
        }

        hs.stableState = raw.rawState;
        return new ClassificationResult(raw.rawState, raw.rawState, raw.matchedSignals, raw.activeItemSignature, raw.reason);
    }

    /**
     * Stateless single-frame classification with ordered fallback signals and >=2-signal requirement.
     */
    public ClassificationResult classifyRaw(
            String packageName,
            String activityClass,
            NodeSnapshot root,
            boolean imeOpen
    ) {
        if (imeOpen) {
            return new ClassificationResult(SurfaceState.NOT_FEED, SurfaceState.NOT_FEED, Collections.singletonList("ime_open"), "", "ime_open");
        }
        if (root == null) {
            return new ClassificationResult(SurfaceState.UNKNOWN, SurfaceState.UNKNOWN, Collections.emptyList(), "", "null_root");
        }

        RuleSet rules = ruleStore.getActiveRuleSet();
        RuleSet.AppRule appRule = rules.getRuleForPackage(packageName);
        if (appRule == null) {
            return new ClassificationResult(SurfaceState.UNKNOWN, SurfaceState.UNKNOWN, Collections.emptyList(), "", "no_app_rule");
        }

        String lowerActivity = activityClass == null ? "" : activityClass.toLowerCase(Locale.US);
        if (matchesAnySubstring(lowerActivity, appRule.notFeedActivityClasses)) {
            return new ClassificationResult(SurfaceState.NOT_FEED, SurfaceState.NOT_FEED, Collections.singletonList("not_feed_activity"), "", "not_feed_activity");
        }

        List<NodeSnapshot> nodes = root.flatten(MAX_SCAN_NODES);
        int rootHeight = root.height();
        int rootWidth = root.width();

        // Pass 1: Negative (NOT_FEED) signals (only visible nodes)
        for (NodeSnapshot n : nodes) {
            if (!n.visibleToUser || n.width() <= 0 || n.height() <= 0) continue;
            if (!n.viewId.isEmpty() && matchesAnySubstring(n.viewId, appRule.notFeedResourceIds)) {
                return new ClassificationResult(SurfaceState.NOT_FEED, SurfaceState.NOT_FEED, Collections.singletonList("not_feed_id:" + n.viewId), "", "not_feed_resource_id");
            }
            if (n.editable) {
                if (matchesAnySubstring(n.hintText, appRule.notFeedTextHints)
                        || matchesAnySubstring(n.text, appRule.notFeedTextHints)
                        || matchesAnySubstring(n.contentDescription, appRule.notFeedTextHints)) {
                    return new ClassificationResult(SurfaceState.NOT_FEED, SurfaceState.NOT_FEED, Collections.singletonList("not_feed_composer"), "", "not_feed_composer");
                }
            }
            if (n.selected || n.checked) {
                String tabCombined = (n.contentDescription + " " + n.text + " " + n.viewId).trim();
                if (matchesWordOrToken(tabCombined, appRule.notFeedSelectedTabLabels)) {
                    return new ClassificationResult(SurfaceState.NOT_FEED, SurfaceState.NOT_FEED, Collections.singletonList("not_feed_tab:" + tabCombined), "", "not_feed_selected_tab");
                }
            }
        }

        // Pass 2: Ordered positive (FEED) signals:
        // 1. resourceId -> 2. contentDescription/text -> 3. activityClass -> 4. structure
        List<String> matchedSignals = new ArrayList<>(4);

        // Signal 1: Resource ID
        for (NodeSnapshot n : nodes) {
            if (!n.viewId.isEmpty() && matchesAnySubstring(n.viewId, appRule.feedResourceIds)) {
                matchedSignals.add("resource_id");
                break;
            }
        }

        // Signal 2: Selected tab or >=2 viewer chrome labels
        boolean tabOrLabelMatched = false;
        Set<String> matchedChrome = new HashSet<>();
        for (NodeSnapshot n : nodes) {
            if (n.selected || n.checked) {
                String tabCombined = (n.contentDescription + " " + n.text + " " + n.viewId).trim();
                if (matchesWordOrToken(tabCombined, appRule.feedSelectedTabLabels)) {
                    tabOrLabelMatched = true;
                    break;
                }
            }
            if (!n.editable && !appRule.feedChromeLabels.isEmpty()) {
                String label = (n.contentDescription + " " + n.text).trim();
                if (!label.isEmpty()) {
                    for (String chrome : appRule.feedChromeLabels) {
                        if (containsWordOrToken(label, chrome)) {
                            matchedChrome.add(chrome);
                        }
                    }
                }
            }
        }
        if (tabOrLabelMatched || matchedChrome.size() >= 2) {
            matchedSignals.add("label_or_tab");
        }

        // Signal 3: Activity / class name
        if (!lowerActivity.isEmpty() && matchesAnySubstring(lowerActivity, appRule.feedActivityClasses)) {
            matchedSignals.add("activity_class");
        }

        // Signal 4: Structure (full-screen vertical pager with 1 primary video/media item)
        String activeItemSignature = "";
        StructureCheckResult structure = inspectVerticalPagerStructure(nodes, rootWidth, rootHeight, appRule.pagerClassHints);
        if (structure.isFullScreenVerticalPager) {
            matchedSignals.add("structure");
            activeItemSignature = structure.activeItemSignature;
        }

        if (matchedSignals.size() >= rules.minFeedSignals) {
            return new ClassificationResult(SurfaceState.FEED, SurfaceState.FEED, matchedSignals, activeItemSignature, "feed_signals_agreed");
        }

        return new ClassificationResult(SurfaceState.UNKNOWN, SurfaceState.UNKNOWN, matchedSignals, "", "insufficient_signals");
    }

    private static final class StructureCheckResult {
        final boolean isFullScreenVerticalPager;
        final String activeItemSignature;

        StructureCheckResult(boolean isFullScreenVerticalPager, String activeItemSignature) {
            this.isFullScreenVerticalPager = isFullScreenVerticalPager;
            this.activeItemSignature = activeItemSignature;
        }
    }

    private static StructureCheckResult inspectVerticalPagerStructure(
            List<NodeSnapshot> nodes,
            int rootWidth,
            int rootHeight,
            List<String> pagerClassHints
    ) {
        if (rootWidth <= 0 || rootHeight <= 0) {
            return new StructureCheckResult(false, "");
        }
        for (NodeSnapshot n : nodes) {
            if (!n.visibleToUser) continue;
            if (!n.scrollable) continue;
            boolean classLooksLikePager = matchesAnySubstring(n.className, pagerClassHints)
                    || n.className.contains("viewpager")
                    || n.className.contains("recyclerview");
            if (!classLooksLikePager) continue;

            int h = n.height();
            int w = n.width();
            boolean fullScreenEnough = h >= (rootHeight * 0.65) && w >= (rootWidth * 0.75);
            if (!fullScreenEnough) continue;

            // Unwrap ViewPager2 -> inner RecyclerView if needed
            NodeSnapshot pagerNode = n;
            if (n.children.size() == 1 && n.children.get(0).className.contains("recyclerview")) {
                pagerNode = n.children.get(0);
            }

            // Find visible full-page items (handles preloaded offscreen pages in ViewPager2/RecyclerView)
            int visibleLargeChildren = 0;
            int smallChildren = 0;
            NodeSnapshot primaryChild = null;
            int bestVisibleHeight = 0;
            for (NodeSnapshot child : pagerNode.children) {
                int visTop = Math.max(child.top, pagerNode.top);
                int visBottom = Math.min(child.bottom, pagerNode.bottom);
                int visH = Math.max(0, visBottom - visTop);
                if (child.height() >= h * 0.60 && visH >= h * 0.40) {
                    visibleLargeChildren++;
                    if (visH > bestVisibleHeight) {
                        bestVisibleHeight = visH;
                        primaryChild = child;
                    }
                } else if (child.visibleToUser && child.height() > 0 && child.height() < h * 0.45) {
                    smallChildren++;
                }
            }

            // A short-video pager has 1 primary visible full-screen item (not a multi-card feed list)
            if (visibleLargeChildren >= 1 && visibleLargeChildren <= 2 && smallChildren <= 1 && primaryChild != null) {
                String sig = buildItemSignature(primaryChild);
                return new StructureCheckResult(true, sig);
            }
        }
        return new StructureCheckResult(false, "");
    }

    private static String buildItemSignature(NodeSnapshot item) {
        StringBuilder sb = new StringBuilder();
        if (!item.viewId.isEmpty()) {
            sb.append(item.viewId);
        }
        if (!item.contentDescription.isEmpty()) {
            sb.append('|').append(item.contentDescription);
        } else if (!item.text.isEmpty()) {
            sb.append('|').append(item.text);
        }
        int collected = 0;
        for (NodeSnapshot node : item.flatten(80)) {
            if (node == item || !node.visibleToUser) continue;
            String candidate = !node.text.isEmpty() ? node.text : node.contentDescription;
            if (candidate.isEmpty() || isStaticChromeLabel(candidate)) continue;
            sb.append('|').append(candidate);
            collected++;
            if (collected >= 5) break;
        }
        String res = sb.toString();
        return res.isEmpty() ? (item.className + "@" + item.top + ":" + item.bottom) : res;
    }

    private static boolean isStaticChromeLabel(String s) {
        return s.equals("like") || s.equals("comment") || s.equals("comments")
                || s.equals("share") || s.equals("remix") || s.equals("more")
                || s.equals("save") || s.equals("follow") || s.equals("following")
                || s.equals("mute") || s.equals("unmute") || s.equals("dislike");
    }

    private static boolean matchesAnySubstring(String value, List<String> keywords) {
        if (value == null || value.isEmpty() || keywords == null || keywords.isEmpty()) return false;
        for (String kw : keywords) {
            if (value.contains(kw)) return true;
        }
        return false;
    }

    private static boolean matchesWordOrToken(String haystack, List<String> labels) {
        if (haystack == null || haystack.isEmpty() || labels == null || labels.isEmpty()) return false;
        for (String label : labels) {
            if (containsWordOrToken(haystack, label)) return true;
        }
        return false;
    }

    private static boolean containsWordOrToken(String haystack, String needle) {
        if (needle == null || needle.isEmpty()) return false;
        int idx = haystack.indexOf(needle);
        while (idx >= 0) {
            boolean startOk = idx == 0 || !Character.isLetterOrDigit(haystack.charAt(idx - 1));
            int end = idx + needle.length();
            boolean endOk = end == haystack.length() || !Character.isLetterOrDigit(haystack.charAt(end));
            if (startOk && endOk) {
                return true;
            }
            idx = haystack.indexOf(needle, idx + 1);
        }
        return false;
    }
}
