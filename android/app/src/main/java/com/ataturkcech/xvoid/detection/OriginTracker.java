package com.ataturkcech.xvoid.detection;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;

/**
 * Layer 3: Origin Tracker.
 * Records where a short-video viewer was opened from and manages one-item passes for
 * DM, EXTERNAL_LINK, and NOTIFICATION origins with a per-hour rate limit.
 */
public final class OriginTracker {

    public enum Origin {
        HOME_FEED,
        EXPLORE,
        PROFILE,
        SEARCH,
        DM,
        EXTERNAL_LINK,
        NOTIFICATION,
        UNKNOWN
    }

    public static final int DEFAULT_MAX_PASSES_PER_HOUR = 6;
    private static final long ONE_HOUR_MS = 3_600_000L;

    private static final class PackageOriginState {
        Origin currentOrigin = Origin.UNKNOWN;
        boolean inOneItemPass = false;
        String passItemSignature = "";
        final ArrayDeque<Long> passTimestampsElapsedMs = new ArrayDeque<>();
    }

    private final Map<String, PackageOriginState> stateByPkg = new HashMap<>();

    private PackageOriginState getOrCreate(String pkg) {
        return stateByPkg.computeIfAbsent(pkg == null ? "" : pkg, k -> new PackageOriginState());
    }

    public synchronized void onAppTransition(String fromPkg, String toPkg, boolean fromNotificationShade) {
        if (toPkg == null || toPkg.isEmpty()) return;
        PackageOriginState st = getOrCreate(toPkg);
        st.inOneItemPass = false;
        st.passItemSignature = "";

        if (fromNotificationShade) {
            st.currentOrigin = Origin.NOTIFICATION;
        } else if (fromPkg != null && !fromPkg.isEmpty() && !fromPkg.equals(toPkg)) {
            if (AppPackageRegistry.isBrowserPackage(fromPkg) || !isLauncherLike(fromPkg)) {
                st.currentOrigin = Origin.EXTERNAL_LINK;
            }
        }
    }

    public synchronized void onNonFeedSurface(String pkg, Origin surfaceOrigin) {
        if (pkg == null || pkg.isEmpty()) return;
        PackageOriginState st = getOrCreate(pkg);
        // Leaving the viewer back to DM/Home/Profile resets any active one-item pass
        st.inOneItemPass = false;
        st.passItemSignature = "";
        if (surfaceOrigin != null && surfaceOrigin != Origin.UNKNOWN) {
            st.currentOrigin = surfaceOrigin;
        }
    }

    /**
     * Called when the surface transitions into FEED.
     * Grants a one-item pass if origin is DM / EXTERNAL_LINK / NOTIFICATION and hourly quota allows.
     */
    public synchronized boolean onEnterFeed(String pkg, String initialItemSignature, int maxPassesPerHour, long nowElapsedMs) {
        if (pkg == null || pkg.isEmpty()) return false;
        PackageOriginState st = getOrCreate(pkg);
        pruneOldPasses(st, nowElapsedMs);

        int limit = maxPassesPerHour > 0 ? maxPassesPerHour : DEFAULT_MAX_PASSES_PER_HOUR;
        boolean eligibleOrigin = st.currentOrigin == Origin.DM
                || st.currentOrigin == Origin.EXTERNAL_LINK
                || st.currentOrigin == Origin.NOTIFICATION;

        if (eligibleOrigin && st.passTimestampsElapsedMs.size() < limit) {
            st.inOneItemPass = true;
            st.passItemSignature = initialItemSignature == null ? "" : initialItemSignature;
            st.passTimestampsElapsedMs.addLast(nowElapsedMs);
            return true;
        }

        st.inOneItemPass = false;
        st.passItemSignature = "";
        return false;
    }

    /**
     * Called when the active video item signature updates while in FEED.
     * If a one-item pass was active and the item changed, ends the pass.
     * Returns true if the pass just ended (so the viewer is now normal FEED).
     */
    public synchronized boolean onFeedItemChanged(String pkg, String newItemSignature) {
        if (pkg == null || pkg.isEmpty()) return false;
        PackageOriginState st = getOrCreate(pkg);
        if (!st.inOneItemPass) {
            return false;
        }
        String sig = newItemSignature == null ? "" : newItemSignature;
        if (st.passItemSignature.isEmpty()) {
            if (!sig.isEmpty()) {
                st.passItemSignature = sig;
            }
            return false;
        }
        if (!sig.isEmpty() && !sig.equals(st.passItemSignature)) {
            st.inOneItemPass = false;
            st.passItemSignature = "";
            return true;
        }
        return false;
    }

    public synchronized boolean isOneItemPassActive(String pkg) {
        PackageOriginState st = stateByPkg.get(pkg);
        return st != null && st.inOneItemPass;
    }

    public synchronized Origin getCurrentOrigin(String pkg) {
        PackageOriginState st = stateByPkg.get(pkg);
        return st == null ? Origin.UNKNOWN : st.currentOrigin;
    }

    public synchronized int getPassesUsedLastHour(String pkg, long nowElapsedMs) {
        PackageOriginState st = stateByPkg.get(pkg);
        if (st == null) return 0;
        pruneOldPasses(st, nowElapsedMs);
        return st.passTimestampsElapsedMs.size();
    }

    public synchronized void resetPackage(String pkg) {
        if (pkg != null) {
            stateByPkg.remove(pkg);
        }
    }

    private static void pruneOldPasses(PackageOriginState st, long nowElapsedMs) {
        long cutoff = nowElapsedMs - ONE_HOUR_MS;
        while (!st.passTimestampsElapsedMs.isEmpty() && st.passTimestampsElapsedMs.peekFirst() < cutoff) {
            st.passTimestampsElapsedMs.pollFirst();
        }
    }

    private static boolean isLauncherLike(String pkg) {
        String lower = pkg.toLowerCase();
        return lower.contains("launcher") || lower.contains("trebuchet");
    }

    /**
     * Infers navigation origin from a non-feed UI snapshot (e.g. DM, Explore, Profile, Search, Home).
     */
    public static Origin inferOriginFromSurface(NodeSnapshot root, String activityClass) {
        String lowerAct = activityClass == null ? "" : activityClass.toLowerCase();
        if (lowerAct.contains("direct") || lowerAct.contains("chat") || lowerAct.contains("message") || lowerAct.contains("dm")) {
            return Origin.DM;
        }
        if (lowerAct.contains("profile")) return Origin.PROFILE;
        if (lowerAct.contains("search")) return Origin.SEARCH;
        if (lowerAct.contains("explore")) return Origin.EXPLORE;

        if (root == null) return Origin.UNKNOWN;
        for (NodeSnapshot n : root.flatten(80)) {
            String id = n.viewId;
            if (id.contains("direct_") || id.contains("row_thread") || id.contains("dm_") || id.contains("chat_input") || id.contains("message_composer")) {
                return Origin.DM;
            }
            if (id.contains("profile_header")) return Origin.PROFILE;
            if (id.contains("search_edit") || id.contains("search_et") || id.contains("search_box")) return Origin.SEARCH;
            if (n.selected || n.checked) {
                String label = (n.contentDescription + " " + n.text + " " + id).trim();
                if (label.contains("messages") || label.contains("direct") || label.contains("inbox") || label.contains("chat")) {
                    return Origin.DM;
                }
                if (label.contains("explore") || label.contains("discover")) return Origin.EXPLORE;
                if (label.contains("profile") || label.contains("you")) return Origin.PROFILE;
                if (label.contains("search")) return Origin.SEARCH;
                if (label.contains("home") || label.contains("following") || label.contains("subscriptions")) return Origin.HOME_FEED;
            }
        }
        return Origin.UNKNOWN;
    }
}
