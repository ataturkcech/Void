package com.ataturkcech.xvoid.detection;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Immutable, versioned rule set parsed from JSON data.
 */
public final class RuleSet {

    public static final class AppRule {
        public final String appKey;
        public final List<String> packages;
        public final List<String> notFeedResourceIds;
        public final List<String> notFeedSelectedTabLabels;
        public final List<String> notFeedActivityClasses;
        public final List<String> notFeedTextHints;

        public final List<String> feedResourceIds;
        public final List<String> feedSelectedTabLabels;
        public final List<String> feedChromeLabels;
        public final List<String> feedActivityClasses;
        public final boolean requireVerticalPager;
        public final List<String> pagerClassHints;

        public AppRule(
                String appKey,
                List<String> packages,
                List<String> notFeedResourceIds,
                List<String> notFeedSelectedTabLabels,
                List<String> notFeedActivityClasses,
                List<String> notFeedTextHints,
                List<String> feedResourceIds,
                List<String> feedSelectedTabLabels,
                List<String> feedChromeLabels,
                List<String> feedActivityClasses,
                boolean requireVerticalPager,
                List<String> pagerClassHints
        ) {
            this.appKey = appKey;
            this.packages = packages;
            this.notFeedResourceIds = notFeedResourceIds;
            this.notFeedSelectedTabLabels = notFeedSelectedTabLabels;
            this.notFeedActivityClasses = notFeedActivityClasses;
            this.notFeedTextHints = notFeedTextHints;
            this.feedResourceIds = feedResourceIds;
            this.feedSelectedTabLabels = feedSelectedTabLabels;
            this.feedChromeLabels = feedChromeLabels;
            this.feedActivityClasses = feedActivityClasses;
            this.requireVerticalPager = requireVerticalPager;
            this.pagerClassHints = pagerClassHints;
        }
    }

    public final int version;
    public final int minFeedSignals;
    public final long hysteresisEnterMs;
    public final long hysteresisExitMs;
    public final long contentDebounceMs;
    public final Map<String, AppRule> rulesByPackage;

    private RuleSet(
            int version,
            int minFeedSignals,
            long hysteresisEnterMs,
            long hysteresisExitMs,
            long contentDebounceMs,
            Map<String, AppRule> rulesByPackage
    ) {
        this.version = version;
        this.minFeedSignals = minFeedSignals;
        this.hysteresisEnterMs = hysteresisEnterMs;
        this.hysteresisExitMs = hysteresisExitMs;
        this.contentDebounceMs = contentDebounceMs;
        this.rulesByPackage = Collections.unmodifiableMap(rulesByPackage);
    }

    public AppRule getRuleForPackage(String packageName) {
        if (packageName == null) return null;
        return rulesByPackage.get(packageName);
    }

    public static RuleSet fromJson(String json) throws JSONException {
        if (json == null || json.trim().isEmpty()) {
            throw new JSONException("Empty rules JSON");
        }
        JSONObject root = new JSONObject(json);
        int version = root.getInt("version");
        if (version <= 0) {
            throw new JSONException("RuleSet version must be > 0");
        }
        int minFeedSignals = root.optInt("minFeedSignals", 2);
        if (minFeedSignals < 2) {
            throw new JSONException("minFeedSignals must be >= 2");
        }
        long enterMs = root.optLong("hysteresisEnterMs", 1000L);
        long exitMs = root.optLong("hysteresisExitMs", 2000L);
        long debounceMs = root.optLong("contentDebounceMs", 300L);
        if (enterMs < 0 || exitMs < 0 || debounceMs < 0) {
            throw new JSONException("Negative timing parameter");
        }

        JSONObject appsObj = root.getJSONObject("apps");
        if (appsObj.length() == 0) {
            throw new JSONException("No apps defined in RuleSet");
        }

        Map<String, AppRule> byPkg = new HashMap<>();
        JSONArray names = appsObj.names();
        if (names != null) {
            for (int i = 0; i < names.length(); i++) {
                String appKey = names.getString(i);
                JSONObject appObj = appsObj.getJSONObject(appKey);
                List<String> packages = toLowerList(appObj.getJSONArray("packages"));
                if (packages.isEmpty()) {
                    throw new JSONException("App " + appKey + " has no packages");
                }

                JSONObject notFeed = appObj.getJSONObject("notFeed");
                JSONObject feed = appObj.getJSONObject("feed");

                AppRule rule = new AppRule(
                        appKey,
                        packages,
                        toLowerList(notFeed.optJSONArray("resourceIds")),
                        toLowerList(notFeed.optJSONArray("selectedTabLabels")),
                        toLowerList(notFeed.optJSONArray("activityClasses")),
                        toLowerList(notFeed.optJSONArray("textHints")),
                        toLowerList(feed.optJSONArray("resourceIds")),
                        toLowerList(feed.optJSONArray("selectedTabLabels")),
                        toLowerList(feed.optJSONArray("chromeLabels")),
                        toLowerList(feed.optJSONArray("activityClasses")),
                        feed.optBoolean("requireVerticalPager", true),
                        toLowerList(feed.optJSONArray("pagerClassHints"))
                );

                for (String pkg : packages) {
                    byPkg.put(pkg, rule);
                }
            }
        }

        return new RuleSet(version, minFeedSignals, enterMs, exitMs, debounceMs, byPkg);
    }

    private static List<String> toLowerList(JSONArray arr) {
        if (arr == null) return Collections.emptyList();
        List<String> list = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            String v = arr.optString(i, "").toLowerCase(Locale.US).trim();
            if (!v.isEmpty()) {
                list.add(v);
            }
        }
        return Collections.unmodifiableList(list);
    }
}
