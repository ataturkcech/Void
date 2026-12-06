package com.ataturkcech.xvoid.detection;

import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Canonical mapping for protected apps, their Lite/regional variants, and known browsers.
 */
public final class AppPackageRegistry {

    public static final String APP_INSTAGRAM = "instagram";
    public static final String APP_YOUTUBE = "youtube";
    public static final String APP_TIKTOK = "tiktok";
    public static final String APP_FACEBOOK = "facebook";
    public static final String APP_REDDIT = "reddit";
    public static final String APP_X = "x";
    public static final String APP_SNAPCHAT = "snapchat";
    public static final String APP_THREADS = "threads";
    public static final String APP_PINTEREST = "pinterest";

    private static final Map<String, String> PACKAGE_TO_FAMILY;
    private static final Map<String, Set<String>> FAMILY_TO_PACKAGES;
    private static final Set<String> BROWSER_PACKAGES;

    static {
        Map<String, String> p2f = new HashMap<>();
        // Instagram + Lite
        p2f.put("com.instagram.android", APP_INSTAGRAM);
        p2f.put("com.instagram.lite", APP_INSTAGRAM);
        // YouTube + Go
        p2f.put("com.google.android.youtube", APP_YOUTUBE);
        p2f.put("com.google.android.apps.youtube.mango", APP_YOUTUBE);
        // TikTok + regional + Lite
        p2f.put("com.zhiliaoapp.musically", APP_TIKTOK);
        p2f.put("com.ss.android.ugc.trill", APP_TIKTOK);
        p2f.put("com.zhiliaoapp.musically.go", APP_TIKTOK);
        p2f.put("com.ss.android.ugc.trill.go", APP_TIKTOK);
        p2f.put("com.ss.android.ugc.aweme", APP_TIKTOK);
        // Facebook + Lite
        p2f.put("com.facebook.katana", APP_FACEBOOK);
        p2f.put("com.facebook.lite", APP_FACEBOOK);
        // Other protected apps
        p2f.put("com.reddit.frontpage", APP_REDDIT);
        p2f.put("com.twitter.android", APP_X);
        p2f.put("com.snapchat.android", APP_SNAPCHAT);
        p2f.put("com.instagram.barcelona", APP_THREADS);
        p2f.put("com.pinterest", APP_PINTEREST);
        PACKAGE_TO_FAMILY = Collections.unmodifiableMap(p2f);

        Map<String, Set<String>> f2p = new HashMap<>();
        for (Map.Entry<String, String> entry : p2f.entrySet()) {
            f2p.computeIfAbsent(entry.getValue(), k -> new HashSet<>()).add(entry.getKey());
        }
        for (Map.Entry<String, Set<String>> entry : f2p.entrySet()) {
            entry.setValue(Collections.unmodifiableSet(entry.getValue()));
        }
        FAMILY_TO_PACKAGES = Collections.unmodifiableMap(f2p);

        Set<String> browsers = new HashSet<>();
        browsers.add("com.android.chrome");
        browsers.add("com.chrome.beta");
        browsers.add("com.chrome.dev");
        browsers.add("com.sec.android.app.sbrowser");
        browsers.add("org.mozilla.firefox");
        browsers.add("com.opera.browser");
        browsers.add("com.opera.mini.native");
        browsers.add("com.brave.browser");
        browsers.add("com.microsoft.emmx");
        browsers.add("com.duckduckgo.mobile.android");
        BROWSER_PACKAGES = Collections.unmodifiableSet(browsers);
    }

    private AppPackageRegistry() {}

    public static String getFamily(String packageName) {
        if (packageName == null) return null;
        return PACKAGE_TO_FAMILY.get(packageName);
    }

    public static boolean isBrowserPackage(String packageName) {
        return packageName != null && BROWSER_PACKAGES.contains(packageName);
    }

    /**
     * Expands a set of user-selected protected packages to include their Lite / regional variants
     * so protecting Instagram also covers Instagram Lite, TikTok covers TikTok Lite/Trill, etc.
     */
    public static Set<String> expandProtectedPackages(Set<String> selectedPackages) {
        if (selectedPackages == null || selectedPackages.isEmpty()) {
            return Collections.emptySet();
        }
        Set<String> expanded = new HashSet<>(selectedPackages);
        for (String pkg : selectedPackages) {
            String family = PACKAGE_TO_FAMILY.get(pkg);
            if (family != null) {
                Set<String> siblings = FAMILY_TO_PACKAGES.get(family);
                if (siblings != null) {
                    expanded.addAll(siblings);
                }
            }
        }
        return Collections.unmodifiableSet(expanded);
    }

    /**
     * Maps a Lite/regional package back to the canonical package key used in Settings/Store if needed.
     */
    public static String resolveSettingsPackage(String packageName, Set<String> selectedPackages) {
        if (packageName == null) return "";
        if (selectedPackages != null && selectedPackages.contains(packageName)) {
            return packageName;
        }
        String family = PACKAGE_TO_FAMILY.get(packageName);
        if (family != null && selectedPackages != null) {
            Set<String> siblings = FAMILY_TO_PACKAGES.get(family);
            if (siblings != null) {
                for (String s : siblings) {
                    if (selectedPackages.contains(s)) {
                        return s;
                    }
                }
            }
        }
        return packageName;
    }
}
