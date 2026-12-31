package com.voiddetox.app.detection;

import android.app.AppOpsManager;
import android.app.KeyguardManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.telephony.TelephonyManager;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Layer 1: Gate.
 * Usage Stats foreground package + screen-on + unlocked + non-call state gates all UI tree scanning.
 */
public final class ForegroundGate {

    public static final class GateResult {
        public final boolean allowed;
        public final String foregroundPackage;
        public final boolean usageStatsGranted;
        public final boolean screenInteractive;
        public final boolean unlocked;
        public final boolean inCall;
        public final String blockReason;

        public GateResult(
                boolean allowed,
                String foregroundPackage,
                boolean usageStatsGranted,
                boolean screenInteractive,
                boolean unlocked,
                boolean inCall,
                String blockReason
        ) {
            this.allowed = allowed;
            this.foregroundPackage = foregroundPackage == null ? "" : foregroundPackage;
            this.usageStatsGranted = usageStatsGranted;
            this.screenInteractive = screenInteractive;
            this.unlocked = unlocked;
            this.inCall = inCall;
            this.blockReason = blockReason == null ? "" : blockReason;
        }
    }

    public interface SystemProbe {
        boolean hasUsageStatsPermission();
        boolean isScreenInteractive();
        boolean isDeviceUnlocked();
        boolean isInPhoneCall();
        String queryForegroundPackage(long nowMs);
    }

    private static final long QUERY_SHORT_WINDOW_MS = 15_000L;
    private static final long QUERY_MEDIUM_WINDOW_MS = 10 * 60_000L;

    private final SystemProbe probe;
    private String lastKnownForegroundPkg = "";
    private long lastQueryElapsedMs = 0L;
    private String cachedUsageForegroundPkg = "";
    private static final long USAGE_QUERY_CACHE_MS = 250L;

    public ForegroundGate(final Context context) {
        this(new AndroidSystemProbe(context.getApplicationContext()));
    }

    public ForegroundGate(SystemProbe probe) {
        this.probe = probe;
    }

    /**
     * Evaluates whether UI tree scanning and feed counting are permitted right now.
     */
    public GateResult evaluate(Set<String> protectedPackages, long nowElapsedMs, String fallbackWindowPkg) {
        boolean screenOn = probe.isScreenInteractive();
        if (!screenOn) {
            lastKnownForegroundPkg = "";
            return new GateResult(false, "", true, false, false, false, "screen_off");
        }

        boolean unlocked = probe.isDeviceUnlocked();
        if (!unlocked) {
            lastKnownForegroundPkg = "";
            return new GateResult(false, "", true, true, false, false, "device_locked");
        }

        boolean inCall = probe.isInPhoneCall();
        if (inCall) {
            return new GateResult(false, lastKnownForegroundPkg, true, true, true, true, "active_call");
        }

        boolean hasUsage = probe.hasUsageStatsPermission();
        if (!hasUsage) {
            return new GateResult(false, "", false, true, true, false, "usage_stats_revoked");
        }

        String fgPkg = cachedUsageForegroundPkg;
        if (nowElapsedMs - lastQueryElapsedMs >= USAGE_QUERY_CACHE_MS || fgPkg.isEmpty()) {
            long wallNow = System.currentTimeMillis();
            String queried = probe.queryForegroundPackage(wallNow);
            lastQueryElapsedMs = nowElapsedMs;
            if (queried != null && !queried.isEmpty()) {
                cachedUsageForegroundPkg = queried;
                fgPkg = queried;
            }
        }

        if (fgPkg.isEmpty() && fallbackWindowPkg != null && !fallbackWindowPkg.isEmpty()) {
            fgPkg = fallbackWindowPkg;
        }

        if (!fgPkg.isEmpty()) {
            lastKnownForegroundPkg = fgPkg;
        }

        Set<String> expanded = AppPackageRegistry.expandProtectedPackages(protectedPackages);
        boolean isProtected = !fgPkg.isEmpty() && expanded.contains(fgPkg);

        if (!isProtected) {
            return new GateResult(false, fgPkg, true, true, true, false, "non_protected_foreground");
        }

        return new GateResult(true, fgPkg, true, true, true, false, "");
    }

    public void resetCache() {
        lastKnownForegroundPkg = "";
        cachedUsageForegroundPkg = "";
        lastQueryElapsedMs = 0L;
    }

    public static boolean hasUsageStatsPermission(Context context) {
        if (context == null) return false;
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            } else {
                mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Throwable t) {
            return false;
        }
    }

    /**
     * Queries UsageEvents for resumed/foreground packages in [startMs, endMs].
     * Returns an empty list if permission is not granted or on any error.
     */
    public static List<String> queryResumedPackagesBetween(Context context, long startMs, long endMs) {
        List<String> result = new ArrayList<>();
        if (context == null || endMs <= startMs || !hasUsageStatsPermission(context)) {
            return result;
        }
        try {
            UsageStatsManager usm = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return result;
            long clampedStart = Math.max(startMs, endMs - 10_000L);
            UsageEvents events = usm.queryEvents(clampedStart, endMs);
            if (events == null) return result;
            UsageEvents.Event event = new UsageEvents.Event();
            while (events.hasNextEvent()) {
                events.getNextEvent(event);
                int type = event.getEventType();
                boolean isResumed = type == UsageEvents.Event.MOVE_TO_FOREGROUND
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED);
                if (isResumed && event.getPackageName() != null) {
                    result.add(event.getPackageName());
                }
            }
        } catch (Throwable ignored) {
        }
        return result;
    }

    private static final class AndroidSystemProbe implements SystemProbe {
        private final Context context;

        AndroidSystemProbe(Context context) {
            this.context = context;
        }

        @Override
        public boolean hasUsageStatsPermission() {
            return ForegroundGate.hasUsageStatsPermission(context);
        }

        @Override
        public boolean isScreenInteractive() {
            try {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                return pm == null || pm.isInteractive();
            } catch (Throwable t) {
                return true;
            }
        }

        @Override
        public boolean isDeviceUnlocked() {
            try {
                KeyguardManager km = (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE);
                if (km == null) return true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                    return !km.isKeyguardLocked();
                }
                return !km.inKeyguardRestrictedInputMode();
            } catch (Throwable t) {
                return true;
            }
        }

        @Override
        public boolean isInPhoneCall() {
            try {
                TelephonyManager tm = (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
                if (tm == null) return false;
                int state = tm.getCallState();
                return state == TelephonyManager.CALL_STATE_OFFHOOK || state == TelephonyManager.CALL_STATE_RINGING;
            } catch (Throwable t) {
                // READ_PHONE_STATE is not requested; fail open on SecurityException
                return false;
            }
        }

        @Override
        public String queryForegroundPackage(long nowMs) {
            try {
                UsageStatsManager usm = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
                if (usm == null) return "";

                String fromEvents = queryLatestResumedFromEvents(usm, nowMs - QUERY_SHORT_WINDOW_MS, nowMs);
                if (!fromEvents.isEmpty()) {
                    return fromEvents;
                }
                fromEvents = queryLatestResumedFromEvents(usm, nowMs - QUERY_MEDIUM_WINDOW_MS, nowMs);
                if (!fromEvents.isEmpty()) {
                    return fromEvents;
                }

                List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, nowMs - 3600_000L, nowMs);
                if (stats != null && !stats.isEmpty()) {
                    UsageStats latest = null;
                    for (UsageStats s : stats) {
                        if (s != null && (latest == null || s.getLastTimeUsed() > latest.getLastTimeUsed())) {
                            latest = s;
                        }
                    }
                    if (latest != null && latest.getPackageName() != null) {
                        return latest.getPackageName();
                    }
                }
            } catch (Throwable ignored) {
            }
            return "";
        }

        private static String queryLatestResumedFromEvents(UsageStatsManager usm, long startMs, long endMs) {
            UsageEvents events = usm.queryEvents(startMs, endMs);
            if (events == null) return "";
            UsageEvents.Event event = new UsageEvents.Event();
            String latestPkg = "";
            long latestTs = -1L;
            while (events.hasNextEvent()) {
                events.getNextEvent(event);
                int type = event.getEventType();
                boolean isResumed = type == UsageEvents.Event.MOVE_TO_FOREGROUND
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED);
                if (isResumed && event.getTimeStamp() >= latestTs && event.getPackageName() != null) {
                    latestTs = event.getTimeStamp();
                    latestPkg = event.getPackageName();
                }
            }
            return latestPkg;
        }
    }
}
