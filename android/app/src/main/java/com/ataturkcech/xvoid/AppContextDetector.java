package com.ataturkcech.xvoid;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Rect;
import android.os.Build;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Classifies the active screen context within a protected app so that:
 * - Anti-scroll is active only in feed, homepage, reels/shorts, and explore views.
 * - Anti-scroll and time-limit pass expiry never interrupt the user while texting in DMs/Messages.
 */
public final class AppContextDetector {

    public enum ScreenContext {
        FEED,
        MESSAGING,
        UNKNOWN
    }

    private static final int MAX_INSPECT_NODES = 120;
    private static final int MIN_SCROLL_DELTA_PX = 20;
    private static final int MIN_FEED_CONTAINER_HEIGHT_PX = 280;

    private static final Set<String> MESSAGING_ONLY_PACKAGES = new HashSet<>(Arrays.asList(
            "com.whatsapp",
            "com.whatsapp.w4b",
            "org.telegram.messenger",
            "org.telegram.plus",
            "com.facebook.orca",
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.viber.voip",
            "jp.naver.line.android",
            "org.thoughtcrime.securesms",
            "com.discord",
            "com.Slack"
    ));

    private static final String[] MESSAGING_ACTIVITY_KEYWORDS = {
            "directinbox", "directthread", "chatactivity", "conversationactivity",
            "messageactivity", "messagingactivity", "dmactivity", "directactivity",
            "threadactivity", "inboxactivity", "direct_inbox", "direct_thread"
    };

    private static final String[] FEED_ACTIVITY_KEYWORDS = {
            "reelsactivity", "shortsactivity", "feedactivity", "exploreactivity",
            "homeactivity", "timelineactivity"
    };

    private static final String[] MESSAGING_VIEW_ID_KEYWORDS = {
            "row_thread_composer", "direct_inbox", "direct_thread", "direct_recycler",
            "row_inbox_container", "dm_inbox", "dm_conversation", "dm_message",
            "message_composer", "message_input", "chat_input", "msg_input",
            "input_message", "edit_message", "chat_edit", "message_edit",
            "message_list", "chat_recycler", "conversation_list", "thread_list",
            "inbox_list", "composer_edit", "send_button", "btn_send"
    };

    private static final String[] MESSAGING_COMPOSER_HINTS = {
            "message...", "message", "send a message", "type a message",
            "write a message", "reply...", "send a chat", "chat...",
            "start a new message", "write a comment", "add a comment"
    };

    private static final String[] FEED_VIEW_ID_KEYWORDS = {
            "clips_viewer", "reels_viewer", "main_feed", "home_feed",
            "feed_recycler", "for_you", "shorts_player", "video_pager",
            "tab_home", "home_tab", "tab_feed", "feed_tab",
            "tab_reels", "reels_tab", "clips_tab", "shorts_tab",
            "explore_tab", "tab_explore"
    };

    private static final String[] FEED_CLICK_LABELS = {
            "home", "feed", "for you", "following", "reels", "reel",
            "shorts", "explore", "discover", "watch", "subscriptions",
            "trending", "timeline", "search and explore"
    };

    private static final String[] MESSAGING_CLICK_LABELS = {
            "messages", "message", "direct", "dm", "dms", "inbox",
            "chat", "chats", "send a message", "write a message",
            "type a message", "new message", "primary", "general", "requests"
    };

    private static final String[] NON_FEED_SCROLL_ID_KEYWORDS = {
            "chat", "message", "msg_", "dm_", "inbox", "conversation",
            "thread", "composer", "keyboard", "emoji", "sticker", "gif",
            "comment"
    };

    private AppContextDetector() {
    }

    public static boolean isMessagingOnlyPackage(String packageName) {
        return packageName != null && MESSAGING_ONLY_PACKAGES.contains(packageName);
    }

    public static ScreenContext classifyWindowClassName(CharSequence classNameChar) {
        if (classNameChar == null) return ScreenContext.UNKNOWN;
        String lower = classNameChar.toString().toLowerCase(Locale.US);
        for (String kw : MESSAGING_ACTIVITY_KEYWORDS) {
            if (lower.contains(kw)) return ScreenContext.MESSAGING;
        }
        for (String kw : FEED_ACTIVITY_KEYWORDS) {
            if (lower.contains(kw)) return ScreenContext.FEED;
        }
        return ScreenContext.UNKNOWN;
    }

    public static ScreenContext classifyClickEvent(AccessibilityEvent event) {
        if (event == null) return ScreenContext.UNKNOWN;
        StringBuilder sb = new StringBuilder();
        appendEventTexts(event, sb);

        AccessibilityNodeInfo source = null;
        try {
            source = event.getSource();
            if (source != null) {
                if (source.isEditable()) {
                    String id = safeLower(source.getViewIdResourceName());
                    if (!id.contains("search")) {
                        return ScreenContext.MESSAGING;
                    }
                }
                collectNodeLabels(source, sb, 0);
            }
        } catch (Throwable ignored) {
        } finally {
            safeRecycle(source);
        }

        String combined = sb.toString().toLowerCase(Locale.US);
        if (combined.isEmpty()) return ScreenContext.UNKNOWN;

        // Ignore navigation-up/back buttons so they don't misclassify
        if (combined.contains("navigate up") || combined.contains("back_button")) {
            return ScreenContext.UNKNOWN;
        }

        for (String kw : MESSAGING_VIEW_ID_KEYWORDS) {
            if (combined.contains(kw)) return ScreenContext.MESSAGING;
        }
        for (String label : MESSAGING_CLICK_LABELS) {
            if (containsWordOrToken(combined, label)) {
                return ScreenContext.MESSAGING;
            }
        }
        for (String kw : FEED_VIEW_ID_KEYWORDS) {
            if (combined.contains(kw)) return ScreenContext.FEED;
        }
        for (String label : FEED_CLICK_LABELS) {
            if (containsWordOrToken(combined, label)) {
                return ScreenContext.FEED;
            }
        }
        return ScreenContext.UNKNOWN;
    }

    public static boolean isInputMethodWindowOpen(AccessibilityService service) {
        if (service == null) return false;
        try {
            List<AccessibilityWindowInfo> windows = service.getWindows();
            if (windows == null) return false;
            for (AccessibilityWindowInfo window : windows) {
                if (window != null && window.getType() == AccessibilityWindowInfo.TYPE_INPUT_METHOD) {
                    return true;
                }
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    public static boolean isEditableTypingEvent(AccessibilityEvent event) {
        if (event == null) return false;
        AccessibilityNodeInfo source = null;
        try {
            source = event.getSource();
            if (source != null && source.isEditable()) {
                return true;
            }
            CharSequence cls = event.getClassName();
            if (cls != null && cls.toString().toLowerCase(Locale.US).contains("edittext")) {
                return true;
            }
        } catch (Throwable ignored) {
        } finally {
            safeRecycle(source);
        }
        return false;
    }

    /**
     * Inspects the active window hierarchy to determine whether the user is currently
     * in a messaging/DM screen or on a feed/homepage/reels screen.
     */
    public static ScreenContext inspectActiveWindow(AccessibilityService service, String expectedPackage) {
        if (service == null) return ScreenContext.UNKNOWN;
        if (isMessagingOnlyPackage(expectedPackage)) {
            return ScreenContext.MESSAGING;
        }
        if (isInputMethodWindowOpen(service)) {
            return ScreenContext.MESSAGING;
        }

        AccessibilityNodeInfo root = null;
        try {
            root = service.getRootInActiveWindow();
            if (root == null) {
                return ScreenContext.UNKNOWN;
            }
            CharSequence rootPkg = root.getPackageName();
            if (expectedPackage != null && rootPkg != null && !expectedPackage.equals(rootPkg.toString())) {
                return ScreenContext.UNKNOWN;
            }
            return classifyNodeTree(root);
        } catch (Throwable ignored) {
            return ScreenContext.UNKNOWN;
        } finally {
            safeRecycle(root);
        }
    }

    private static ScreenContext classifyNodeTree(AccessibilityNodeInfo root) {
        ArrayDeque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
        queue.add(root);

        int visited = 0;
        boolean hasMessagingComposer = false;
        boolean hasMessagingViewId = false;
        boolean hasSelectedMessagingTab = false;
        boolean hasSelectedFeedTab = false;
        boolean hasFeedViewId = false;
        boolean hasScrollableContainer = false;

        while (!queue.isEmpty() && visited < MAX_INSPECT_NODES) {
            AccessibilityNodeInfo node = queue.poll();
            if (node == null) continue;
            visited++;

            try {
                String viewId = safeLower(node.getViewIdResourceName());
                String desc = safeLower(node.getContentDescription());
                String text = safeLower(node.getText());
                String hint = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? safeLower(node.getHintText())
                        : "";

                if (node.isEditable()) {
                    if (matchesAny(viewId, MESSAGING_VIEW_ID_KEYWORDS)
                            || matchesAny(hint, MESSAGING_COMPOSER_HINTS)
                            || matchesAny(desc, MESSAGING_COMPOSER_HINTS)
                            || matchesAny(text, MESSAGING_COMPOSER_HINTS)) {
                        hasMessagingComposer = true;
                    }
                }

                if (!viewId.isEmpty()) {
                    if (matchesAny(viewId, MESSAGING_VIEW_ID_KEYWORDS)) {
                        hasMessagingViewId = true;
                    } else if (matchesAny(viewId, FEED_VIEW_ID_KEYWORDS)) {
                        hasFeedViewId = true;
                    }
                }

                if (node.isSelected() || node.isChecked()) {
                    String tabLabel = (desc + " " + text + " " + viewId).trim();
                    if (matchesLabel(tabLabel, MESSAGING_CLICK_LABELS)) {
                        hasSelectedMessagingTab = true;
                    } else if (matchesLabel(tabLabel, FEED_CLICK_LABELS)) {
                        hasSelectedFeedTab = true;
                    }
                }

                if (node.isScrollable()) {
                    hasScrollableContainer = true;
                }

                // Short-circuit immediately on unmistakable messaging composer/view ID
                if (hasMessagingComposer || hasMessagingViewId) {
                    break;
                }

                int childCount = Math.min(node.getChildCount(), 20);
                for (int i = 0; i < childCount; i++) {
                    AccessibilityNodeInfo child = node.getChild(i);
                    if (child != null) {
                        queue.add(child);
                    }
                }
            } finally {
                if (node != root) {
                    safeRecycle(node);
                }
            }
        }

        // Clean up any remaining queued nodes
        while (!queue.isEmpty()) {
            AccessibilityNodeInfo leftover = queue.poll();
            if (leftover != null && leftover != root) {
                safeRecycle(leftover);
            }
        }

        if (hasMessagingComposer || hasMessagingViewId || hasSelectedMessagingTab) {
            return ScreenContext.MESSAGING;
        }
        if (hasSelectedFeedTab || hasFeedViewId) {
            return ScreenContext.FEED;
        }
        if (hasScrollableContainer) {
            return ScreenContext.FEED;
        }
        return ScreenContext.UNKNOWN;
    }

    /**
     * Filters out non-feed scroll events: chat/comment lists, tiny layout adjustments,
     * zero-delta events, and small horizontal carousels/story bars.
     */
    public static boolean isFeedScrollCandidate(AccessibilityEvent event) {
        if (event == null) return false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            int dx = event.getScrollDeltaX();
            int dy = event.getScrollDeltaY();
            int fromIdx = event.getFromIndex();
            int toIdx = event.getToIndex();

            // Zero-delta layout refresh with no item index change
            if (dx == 0 && dy == 0 && fromIdx == -1 && toIdx == -1) {
                return false;
            }
            // Horizontal-only swipe (e.g., story bar or photo carousel)
            if (Math.abs(dx) > Math.abs(dy) * 2 && Math.abs(dy) < 15) {
                return false;
            }
            // Tiny sub-pixel adjustment
            if (dy != 0 && Math.abs(dy) < MIN_SCROLL_DELTA_PX && dx == 0 && fromIdx == -1) {
                return false;
            }
        }

        AccessibilityNodeInfo source = null;
        try {
            source = event.getSource();
            if (source != null) {
                if (source.isEditable()) {
                    return false;
                }
                String viewId = safeLower(source.getViewIdResourceName());
                if (!viewId.isEmpty() && matchesAny(viewId, NON_FEED_SCROLL_ID_KEYWORDS)) {
                    return false;
                }
                Rect bounds = new Rect();
                source.getBoundsInScreen(bounds);
                if (bounds.height() > 0 && bounds.height() < MIN_FEED_CONTAINER_HEIGHT_PX) {
                    return false;
                }
            }
        } catch (Throwable ignored) {
        } finally {
            safeRecycle(source);
        }

        return true;
    }

    private static void appendEventTexts(AccessibilityEvent event, StringBuilder sb) {
        if (event.getContentDescription() != null) {
            sb.append(' ').append(event.getContentDescription());
        }
        List<CharSequence> texts = event.getText();
        if (texts != null) {
            for (CharSequence t : texts) {
                if (t != null) sb.append(' ').append(t);
            }
        }
    }

    private static void collectNodeLabels(AccessibilityNodeInfo node, StringBuilder sb, int depth) {
        if (node == null || depth > 2) return;
        if (node.getViewIdResourceName() != null) sb.append(' ').append(node.getViewIdResourceName());
        if (node.getContentDescription() != null) sb.append(' ').append(node.getContentDescription());
        if (node.getText() != null) sb.append(' ').append(node.getText());
        if (depth < 2) {
            int count = Math.min(node.getChildCount(), 6);
            for (int i = 0; i < count; i++) {
                AccessibilityNodeInfo child = node.getChild(i);
                if (child != null) {
                    try {
                        collectNodeLabels(child, sb, depth + 1);
                    } finally {
                        safeRecycle(child);
                    }
                }
            }
        }
    }

    private static boolean matchesAny(String value, String[] keywords) {
        if (value == null || value.isEmpty()) return false;
        for (String kw : keywords) {
            if (value.contains(kw)) return true;
        }
        return false;
    }

    private static boolean matchesLabel(String value, String[] labels) {
        if (value == null || value.isEmpty()) return false;
        for (String label : labels) {
            if (containsWordOrToken(value, label)) return true;
        }
        return false;
    }

    private static boolean containsWordOrToken(String haystack, String needle) {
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

    private static String safeLower(CharSequence cs) {
        return cs == null ? "" : cs.toString().toLowerCase(Locale.US).trim();
    }

    private static void safeRecycle(AccessibilityNodeInfo node) {
        if (node != null) {
            try {
                node.recycle();
            } catch (Throwable ignored) {
            }
        }
    }
}
