package com.ataturkcech.xvoid.detection;

import java.util.HashMap;
import java.util.Map;

/**
 * Layer 5: Threshold Engine.
 * - Reads live thresholds from Settings (swipe count and/or feed time in ms).
 * - Lowering a threshold applies immediately.
 * - Raising a threshold applies only on next session (or if PIN/cooldown verified).
 * - Triggers intervention once per threshold hit, then enforces a grace window before re-triggering.
 * - Prevents double overlays and re-trigger loops; dismissing never resets counters.
 */
public final class ThresholdEngine {

    public static final long DEFAULT_GRACE_WINDOW_MS = 60_000L;

    public static final class LiveSettings {
        public final boolean enabled;
        public final int maxSwipeCount;      // <= 0 means disabled
        public final long maxFeedTimeMs;     // <= 0 means disabled
        public final boolean pinOrCooldownVerified;

        public LiveSettings(boolean enabled, int maxSwipeCount, long maxFeedTimeMs, boolean pinOrCooldownVerified) {
            this.enabled = enabled;
            this.maxSwipeCount = maxSwipeCount;
            this.maxFeedTimeMs = maxFeedTimeMs;
            this.pinOrCooldownVerified = pinOrCooldownVerified;
        }
    }

    public static final class TriggerDecision {
        public final boolean shouldTrigger;
        public final String reason; // "swipe_threshold", "time_threshold", "unknown_fallback"
        public final int swipeCount;
        public final long feedTimeMs;

        public TriggerDecision(boolean shouldTrigger, String reason, int swipeCount, long feedTimeMs) {
            this.shouldTrigger = shouldTrigger;
            this.reason = reason == null ? "" : reason;
            this.swipeCount = swipeCount;
            this.feedTimeMs = feedTimeMs;
        }
    }

    private static final class PackageThresholdState {
        int activeMaxSwipes = -1;
        long activeMaxTimeMs = -1L;
        int pendingNextSessionSwipes = -1;
        long pendingNextSessionTimeMs = -1L;

        boolean overlayVisible = false;
        long graceUntilElapsedMs = 0L;
        int lastTriggeredSwipeCount = -1;
        long lastTriggeredTimeMs = -1L;
    }

    private final Map<String, PackageThresholdState> stateByPkg = new HashMap<>();

    private PackageThresholdState getOrCreate(String pkg) {
        return stateByPkg.computeIfAbsent(pkg == null ? "" : pkg, k -> new PackageThresholdState());
    }

    public synchronized void startNewSession(String pkg, LiveSettings settings) {
        if (pkg == null || pkg.isEmpty() || settings == null) return;
        PackageThresholdState st = getOrCreate(pkg);
        st.activeMaxSwipes = settings.maxSwipeCount;
        st.activeMaxTimeMs = settings.maxFeedTimeMs;
        st.pendingNextSessionSwipes = -1;
        st.pendingNextSessionTimeMs = -1L;
        st.overlayVisible = false;
        st.graceUntilElapsedMs = 0L;
        st.lastTriggeredSwipeCount = -1;
        st.lastTriggeredTimeMs = -1L;
    }

    public synchronized void syncLiveSettings(String pkg, LiveSettings settings) {
        if (pkg == null || pkg.isEmpty() || settings == null) return;
        PackageThresholdState st = getOrCreate(pkg);

        // Initialize if first time
        if (st.activeMaxSwipes < 0 && st.activeMaxTimeMs < 0) {
            st.activeMaxSwipes = settings.maxSwipeCount;
            st.activeMaxTimeMs = settings.maxFeedTimeMs;
            return;
        }

        // Swipe threshold: lowering applies immediately; raising applies next session unless PIN/cooldown verified
        if (settings.maxSwipeCount > 0) {
            if (st.activeMaxSwipes <= 0 || settings.maxSwipeCount < st.activeMaxSwipes || settings.pinOrCooldownVerified) {
                st.activeMaxSwipes = settings.maxSwipeCount;
                st.pendingNextSessionSwipes = -1;
            } else if (settings.maxSwipeCount > st.activeMaxSwipes) {
                st.pendingNextSessionSwipes = settings.maxSwipeCount;
            }
        } else {
            st.activeMaxSwipes = settings.maxSwipeCount;
        }

        // Time threshold: lowering applies immediately; raising applies next session unless PIN/cooldown verified
        if (settings.maxFeedTimeMs > 0) {
            if (st.activeMaxTimeMs <= 0 || settings.maxFeedTimeMs < st.activeMaxTimeMs || settings.pinOrCooldownVerified) {
                st.activeMaxTimeMs = settings.maxFeedTimeMs;
                st.pendingNextSessionTimeMs = -1L;
            } else if (settings.maxFeedTimeMs > st.activeMaxTimeMs) {
                st.pendingNextSessionTimeMs = settings.maxFeedTimeMs;
            }
        } else {
            st.activeMaxTimeMs = settings.maxFeedTimeMs;
        }
    }

    public synchronized int getEffectiveMaxSwipes(String pkg) {
        PackageThresholdState st = stateByPkg.get(pkg);
        return st == null ? 0 : st.activeMaxSwipes;
    }

    public synchronized long getEffectiveMaxTimeMs(String pkg) {
        PackageThresholdState st = stateByPkg.get(pkg);
        return st == null ? 0L : st.activeMaxTimeMs;
    }

    public synchronized TriggerDecision evaluate(
            String pkg,
            LiveSettings liveSettings,
            FeedSessionCounter.PackageCounterState counter,
            boolean isFeedOrFallbackActive,
            boolean unknownFallbackHit,
            long nowElapsedMs
    ) {
        if (pkg == null || pkg.isEmpty() || liveSettings == null || !liveSettings.enabled || counter == null) {
            return new TriggerDecision(false, "", 0, 0L);
        }

        syncLiveSettings(pkg, liveSettings);
        PackageThresholdState st = getOrCreate(pkg);

        if (!isFeedOrFallbackActive) {
            return new TriggerDecision(false, "", counter.sessionSwipes, counter.sessionFeedTimeMs);
        }

        if (st.overlayVisible) {
            return new TriggerDecision(false, "overlay_already_visible", counter.sessionSwipes, counter.sessionFeedTimeMs);
        }

        if (nowElapsedMs < st.graceUntilElapsedMs) {
            return new TriggerDecision(false, "in_grace_window", counter.sessionSwipes, counter.sessionFeedTimeMs);
        }

        boolean swipeHit = st.activeMaxSwipes > 0 && counter.sessionSwipes >= st.activeMaxSwipes;
        boolean timeHit = st.activeMaxTimeMs > 0 && counter.sessionFeedTimeMs >= st.activeMaxTimeMs;

        if (!swipeHit && !timeHit && !unknownFallbackHit) {
            return new TriggerDecision(false, "", counter.sessionSwipes, counter.sessionFeedTimeMs);
        }

        // Prevent re-trigger loop on exact same count/time before grace window was applied
        if (swipeHit && counter.sessionSwipes == st.lastTriggeredSwipeCount && !unknownFallbackHit
                && (st.graceUntilElapsedMs == 0L)) {
            return new TriggerDecision(false, "deduped", counter.sessionSwipes, counter.sessionFeedTimeMs);
        }

        st.overlayVisible = true;
        st.lastTriggeredSwipeCount = counter.sessionSwipes;
        st.lastTriggeredTimeMs = counter.sessionFeedTimeMs;

        String reason = swipeHit ? "swipe_threshold" : (timeHit ? "time_threshold" : "unknown_fallback");
        return new TriggerDecision(true, reason, counter.sessionSwipes, counter.sessionFeedTimeMs);
    }

    /**
     * Called when the user dismisses or chooses "more time" on the overlay.
     * Does NOT reset counters; starts a grace window before re-triggering.
     */
    public synchronized void markInterventionDismissed(String pkg, long graceWindowMs, long nowElapsedMs) {
        if (pkg == null || pkg.isEmpty()) return;
        PackageThresholdState st = getOrCreate(pkg);
        st.overlayVisible = false;
        long grace = graceWindowMs > 0 ? graceWindowMs : DEFAULT_GRACE_WINDOW_MS;
        st.graceUntilElapsedMs = nowElapsedMs + grace;
    }

    public synchronized void markOverlayClosedWithoutGrace(String pkg) {
        if (pkg == null || pkg.isEmpty()) return;
        PackageThresholdState st = getOrCreate(pkg);
        st.overlayVisible = false;
    }
}
