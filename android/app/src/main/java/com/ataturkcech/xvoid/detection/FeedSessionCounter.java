package com.ataturkcech.xvoid.detection;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;

/**
 * Layer 4: Feed Session Counter.
 * - Counts swipes ONLY when the active video item identity changes in FEED.
 * - Counts feed time using monotonic elapsed time while FEED + foregrounded.
 * - Tracks unknown-state foreground time for plain time-in-app fallback.
 * - Persists daily & session counters in private storage, resilient to process death,
 *   device reboot, and backward device clock tampering.
 */
public final class FeedSessionCounter {

    public static final long UNKNOWN_FALLBACK_THRESHOLD_MS = 5 * 60_000L; // 5 minutes
    private static final long MAX_TICK_DELTA_MS = 5_000L;

    public interface CounterStorage {
        int getInt(String key, int defValue);
        long getLong(String key, long defValue);
        String getString(String key, String defValue);
        void putInt(String key, int value);
        void putLong(String key, long value);
        void putString(String key, String value);
        void commit();
    }

    public static final class SharedPrefsCounterStorage implements CounterStorage {
        private final SharedPreferences prefs;
        private SharedPreferences.Editor pending;

        public SharedPrefsCounterStorage(Context context) {
            this.prefs = context.getSharedPreferences("VoidFeedCounterPrefs", Context.MODE_PRIVATE);
        }

        private SharedPreferences.Editor editor() {
            if (pending == null) pending = prefs.edit();
            return pending;
        }

        @Override public int getInt(String key, int defValue) { return prefs.getInt(key, defValue); }
        @Override public long getLong(String key, long defValue) { return prefs.getLong(key, defValue); }
        @Override public String getString(String key, String defValue) { return prefs.getString(key, defValue); }
        @Override public void putInt(String key, int value) { editor().putInt(key, value); }
        @Override public void putLong(String key, long value) { editor().putLong(key, value); }
        @Override public void putString(String key, String value) { editor().putString(key, value); }

        @Override
        public void commit() {
            if (pending != null) {
                pending.commit();
                pending = null;
            }
        }
    }

    public static final class PackageCounterState {
        public int sessionSwipes;
        public long sessionFeedTimeMs;
        public int todaySwipes;
        public long todayFeedTimeMs;
        public long unknownForegroundTimeMs;
        public String lastItemSignature = "";
        public long lastTickElapsedMs = -1L;
        public long highestDayOrdinal = 0L;
    }

    private final CounterStorage storage;
    private final Map<String, PackageCounterState> stateByPkg = new HashMap<>();

    public FeedSessionCounter(CounterStorage storage) {
        this.storage = storage;
    }

    public synchronized PackageCounterState getState(String pkg, int currentDayOrdinal) {
        PackageCounterState st = stateByPkg.get(pkg);
        if (st == null) {
            st = loadPackageState(pkg, currentDayOrdinal);
            stateByPkg.put(pkg, st);
        } else {
            rollDayIfNeeded(pkg, st, currentDayOrdinal);
        }
        return st;
    }

    /**
     * Advances monotonic timers for feed time or unknown-state fallback time.
     * Pauses immediately when not foregrounded/allowed or when in a one-item pass.
     */
    public synchronized void tick(
            String pkg,
            boolean foregroundAllowed,
            SurfaceClassifier.SurfaceState stableState,
            boolean inOneItemPass,
            long nowElapsedMs,
            int currentDayOrdinal
    ) {
        if (pkg == null || pkg.isEmpty()) return;
        PackageCounterState st = getState(pkg, currentDayOrdinal);

        if (!foregroundAllowed) {
            st.lastTickElapsedMs = -1L;
            return;
        }

        if (st.lastTickElapsedMs < 0L || nowElapsedMs < st.lastTickElapsedMs) {
            // First tick or reboot reset monotonic clock
            st.lastTickElapsedMs = nowElapsedMs;
            return;
        }

        long delta = Math.min(MAX_TICK_DELTA_MS, nowElapsedMs - st.lastTickElapsedMs);
        st.lastTickElapsedMs = nowElapsedMs;

        if (delta <= 0L) return;

        if (stableState == SurfaceClassifier.SurfaceState.FEED && !inOneItemPass) {
            st.sessionFeedTimeMs += delta;
            st.todayFeedTimeMs += delta;
            st.unknownForegroundTimeMs = 0L;
            persistPackageState(pkg, st);
        } else if (stableState == SurfaceClassifier.SurfaceState.UNKNOWN) {
            st.unknownForegroundTimeMs += delta;
        } else {
            st.unknownForegroundTimeMs = 0L;
        }
    }

    /**
     * Records a swipe ONLY if:
     * - foregroundAllowed is true
     * - stableState == FEED AND rawState == FEED (not comments/sheets)
     * - not in a one-item pass
     * - itemSignature is non-empty and changed from lastItemSignature
     *
     * Returns true if a new swipe was counted.
     */
    public synchronized void recordBaselineItem(String pkg, String itemSignature, int currentDayOrdinal) {
        if (pkg == null || pkg.isEmpty() || itemSignature == null || itemSignature.isEmpty()) return;
        PackageCounterState st = getState(pkg, currentDayOrdinal);
        if (st.lastItemSignature.isEmpty()) {
            st.lastItemSignature = itemSignature;
            persistPackageState(pkg, st);
        }
    }

    public synchronized boolean onItemObserved(
            String pkg,
            boolean foregroundAllowed,
            SurfaceClassifier.ClassificationResult classification,
            boolean inOneItemPass,
            int currentDayOrdinal
    ) {
        if (pkg == null || pkg.isEmpty() || !foregroundAllowed || classification == null) {
            return false;
        }
        if (classification.state != SurfaceClassifier.SurfaceState.FEED
                || classification.rawState != SurfaceClassifier.SurfaceState.FEED
                || inOneItemPass) {
            return false;
        }

        String sig = classification.activeItemSignature;
        if (sig == null || sig.isEmpty()) {
            return false;
        }

        PackageCounterState st = getState(pkg, currentDayOrdinal);
        if (st.lastItemSignature.isEmpty()) {
            st.lastItemSignature = sig;
            persistPackageState(pkg, st);
            return false;
        }

        if (!sig.equals(st.lastItemSignature)) {
            st.lastItemSignature = sig;
            st.sessionSwipes += 1;
            st.todaySwipes += 1;
            persistPackageState(pkg, st);
            return true;
        }
        return false;
    }

    public synchronized void pausePackage(String pkg) {
        PackageCounterState st = stateByPkg.get(pkg);
        if (st != null) {
            st.lastTickElapsedMs = -1L;
            persistPackageState(pkg, st);
        }
    }

    public synchronized void resetSession(String pkg, int currentDayOrdinal) {
        if (pkg == null || pkg.isEmpty()) return;
        PackageCounterState st = getState(pkg, currentDayOrdinal);
        st.sessionSwipes = 0;
        st.sessionFeedTimeMs = 0L;
        st.unknownForegroundTimeMs = 0L;
        st.lastItemSignature = "";
        st.lastTickElapsedMs = -1L;
        persistPackageState(pkg, st);
    }

    public synchronized boolean isUnknownFallbackTriggered(String pkg, int currentDayOrdinal) {
        PackageCounterState st = getState(pkg, currentDayOrdinal);
        return st.unknownForegroundTimeMs >= UNKNOWN_FALLBACK_THRESHOLD_MS;
    }

    private void rollDayIfNeeded(String pkg, PackageCounterState st, int currentDayOrdinal) {
        // Ignore backward device clock changes: only reset daily counts when day advances forward
        if (currentDayOrdinal > st.highestDayOrdinal) {
            st.highestDayOrdinal = currentDayOrdinal;
            st.todaySwipes = 0;
            st.todayFeedTimeMs = 0L;
            persistPackageState(pkg, st);
        }
    }

    private PackageCounterState loadPackageState(String pkg, int currentDayOrdinal) {
        PackageCounterState st = new PackageCounterState();
        String p = "c_" + pkg + "_";
        st.highestDayOrdinal = storage.getLong(p + "day", currentDayOrdinal);
        st.sessionSwipes = storage.getInt(p + "sess_swipes", 0);
        st.sessionFeedTimeMs = storage.getLong(p + "sess_time", 0L);
        st.todaySwipes = storage.getInt(p + "today_swipes", 0);
        st.todayFeedTimeMs = storage.getLong(p + "today_time", 0L);
        st.lastItemSignature = storage.getString(p + "last_sig", "");
        rollDayIfNeeded(pkg, st, currentDayOrdinal);
        return st;
    }

    private void persistPackageState(String pkg, PackageCounterState st) {
        if (storage == null) return;
        String p = "c_" + pkg + "_";
        storage.putLong(p + "day", st.highestDayOrdinal);
        storage.putInt(p + "sess_swipes", st.sessionSwipes);
        storage.putLong(p + "sess_time", st.sessionFeedTimeMs);
        storage.putInt(p + "today_swipes", st.todaySwipes);
        storage.putLong(p + "today_time", st.todayFeedTimeMs);
        storage.putString(p + "last_sig", st.lastItemSignature);
        storage.commit();
    }

    public static int getCurrentDayOrdinal() {
        Calendar cal = Calendar.getInstance();
        return cal.get(Calendar.YEAR) * 1000 + cal.get(Calendar.DAY_OF_YEAR);
    }
}
