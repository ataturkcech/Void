package com.ataturkcech.xvoid;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class VoidAccessibilityService extends AccessibilityService {

    public static final String PREFS_PROTECTED_APPS = "VoidProtectedApps";
    public static final String KEY_PROTECTED_PACKAGES = "protected_packages";
    public static final String KEY_DETOX_ENABLED = "detox_enabled";
    public static final String KEY_STRICT_MODE = "strict_mode";
    public static final String PREFS_BYPASS = "VoidBypassPrefs";
    public static final String KEY_BYPASS_UNTIL = "bypass_until_time";
    public static final String PREFS_STATS = "VoidStatsPrefs";
    public static final Object STATS_LOCK = new Object();
    private static final String KEY_TIMESTAMPS_SUFFIX = "_timestamps";
    private static final long STATS_RETENTION_MS = 30L * 24L * 60L * 60L * 1000L;
    private static final int MAX_TIMESTAMPS_PER_APP = 2000;

    private static final long DETOX_DEBOUNCE_MS = 1000L;
    private static final long SCROLL_STREAM_GAP_MS = 350L;
    private static final long SCROLL_GESTURE_COOLDOWN_MS = 850L;
    private static final long SCROLL_IDLE_RESET_MS = 60_000L;
    private static final long TRANSIENT_INTERVENTION_GUARD_MS = 1500L;
    private static final long TYPING_GRACE_MS = 4000L;
    private static final long CONTENT_EVAL_THROTTLE_MS = 350L;

    private static volatile VoidAccessibilityService instance;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingPassExpiryRunnable = null;
    private String scheduledPassPkg = null;

    // Tracks the real non-transient app currently in the foreground
    private String currentForegroundPackage = "";
    private long lastDetoxLaunchTime = 0L;
    private String lastDetoxLaunchPkg = "";
    private long lastInterventionLaunchTime = 0L;

    // Per-app anti-scroll & context state
    private final Map<String, Integer> scrollCounts = new HashMap<>();
    private final Map<String, Long> lastRawScrollTimeByPkg = new HashMap<>();
    private final Map<String, Long> lastCountedScrollTimeByPkg = new HashMap<>();
    private final Map<String, Long> antiScrollSnoozeUntil = new HashMap<>();
    private final Map<String, AppContextDetector.ScreenContext> contextByPkg = new HashMap<>();
    private final Map<String, Long> lastContextEvalTimeByPkg = new HashMap<>();
    private final Map<String, Long> lastTypingTimeByPkg = new HashMap<>();
    private final Set<String> deferredPassExpiryPackages = new HashSet<>();

    // Cached launcher & IME packages
    private final Set<String> launcherPackages = new HashSet<>();
    private final Set<String> imePackages = new HashSet<>();
    private long lastPackageCacheRefresh = 0L;

    private BroadcastReceiver screenOffReceiver;

    public static VoidAccessibilityService getInstance() {
        return instance;
    }

    public static void setProtectedApps(Context context, Set<String> packages) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            prefs.edit().putStringSet(KEY_PROTECTED_PACKAGES, new HashSet<>(packages)).commit();
        } catch (Exception e) {
        }
    }

    public static void onPassGranted(String packageName, long bypassExpiryMs) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            service.resetScrollTracking(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
            service.schedulePassExpiryTimer(packageName, bypassExpiryMs);
        });
    }

    public static void onPassCleared(String packageName) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            if (packageName.equals(service.scheduledPassPkg)) {
                service.cancelPassExpiryTimer();
            }
            service.resetScrollTracking(packageName);
            service.antiScrollSnoozeUntil.remove(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
        });
    }

    public static void onClearPassExpired(String packageName) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            if (packageName.equals(service.scheduledPassPkg)) {
                service.cancelPassExpiryTimer();
            }
            service.deferredPassExpiryPackages.remove(packageName);
        });
    }

    public static void onEnableAntiScroll(String packageName) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> service.resetScrollTracking(packageName));
    }

    public static void onResetScrollCount(String packageName) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> service.resetScrollTracking(packageName));
    }

    public static void onSetAntiScrollTimer(String packageName, long snoozeUntilMs, long updatedBypassExpiryMs) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            service.antiScrollSnoozeUntil.put(packageName, snoozeUntilMs);
            service.resetScrollTracking(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
            if (updatedBypassExpiryMs > System.currentTimeMillis()) {
                service.schedulePassExpiryTimer(packageName, updatedBypassExpiryMs);
            }
        });
    }

    private void resetScrollTracking(String packageName) {
        scrollCounts.put(packageName, 0);
        lastRawScrollTimeByPkg.remove(packageName);
        lastCountedScrollTimeByPkg.remove(packageName);
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        refreshSystemPackageCaches();
        registerScreenReceiver();
    }

    @Override
    public void onDestroy() {
        cancelPassExpiryTimer();
        unregisterScreenReceiver();
        if (instance == this) {
            instance = null;
        }
        super.onDestroy();
    }

    private void registerScreenReceiver() {
        try {
            if (screenOffReceiver != null) return;
            screenOffReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent != null && Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                        cancelPassExpiryTimer();
                        currentForegroundPackage = "";
                    }
                }
            };
            IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenOffReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(screenOffReceiver, filter);
            }
        } catch (Throwable ignored) {
        }
    }

    private void unregisterScreenReceiver() {
        try {
            if (screenOffReceiver != null) {
                unregisterReceiver(screenOffReceiver);
                screenOffReceiver = null;
            }
        } catch (Throwable ignored) {
        }
    }

    private void refreshSystemPackageCaches() {
        long now = System.currentTimeMillis();
        if (now - lastPackageCacheRefresh < 60_000L && !launcherPackages.isEmpty()) {
            return;
        }
        lastPackageCacheRefresh = now;
        try {
            PackageManager pm = getPackageManager();
            Intent homeIntent = new Intent(Intent.ACTION_MAIN);
            homeIntent.addCategory(Intent.CATEGORY_HOME);
            List<ResolveInfo> homeApps = pm.queryIntentActivities(homeIntent, 0);
            if (homeApps != null) {
                launcherPackages.clear();
                for (ResolveInfo info : homeApps) {
                    if (info.activityInfo != null && info.activityInfo.packageName != null) {
                        launcherPackages.add(info.activityInfo.packageName);
                    }
                }
            }
        } catch (Throwable ignored) {
        }

        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) {
                List<InputMethodInfo> imes = imm.getEnabledInputMethodList();
                if (imes != null) {
                    imePackages.clear();
                    for (InputMethodInfo info : imes) {
                        if (info.getPackageName() != null) {
                            imePackages.add(info.getPackageName());
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private boolean isTransientSystemPackage(String pkg) {
        if (pkg.equals("com.android.systemui")
                || pkg.equals("android")
                || pkg.equals("com.android.permissioncontroller")
                || pkg.equals("com.google.android.permissioncontroller")
                || pkg.equals("com.google.android.gms")
                || pkg.equals("com.android.intentresolver")) {
            return true;
        }
        if (imePackages.contains(pkg)) {
            return true;
        }
        String lower = pkg.toLowerCase();
        return lower.contains("inputmethod")
                || lower.contains("keyboard")
                || lower.contains("gboard")
                || lower.contains("swiftkey")
                || lower.contains("honeyboard");
    }

    private boolean isLauncherPackage(String pkg) {
        if (launcherPackages.contains(pkg)) {
            return true;
        }
        String lower = pkg.toLowerCase();
        return lower.contains("launcher") || lower.contains("trebuchet");
    }

    private boolean isScreenInteractive() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm == null || pm.isInteractive();
        } catch (Throwable t) {
            return true;
        }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        try {
            if (event == null) return;
            int eventType = event.getEventType();

            if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
                handleWindowStateChanged(event);
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
                handleViewClicked(event);
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_FOCUSED
                    || eventType == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED) {
                handleTypingOrFocus(event);
            } else if (eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
                handleWindowsChanged();
            } else if (eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
                handleWindowContentChanged(event);
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) {
                handleViewScrolled(event);
            }
        } catch (Throwable t) {
            // Never crash accessibility service
        }
    }

    private void handleWindowStateChanged(AccessibilityEvent event) {
        CharSequence packageNameChar = event.getPackageName();
        if (packageNameChar == null) return;

        String launchedPackage = packageNameChar.toString();
        if (launchedPackage.isEmpty()) return;

        refreshSystemPackageCaches();

        // Ignore transient overlays (keyboards, notification shade, share sheets, permission dialogs)
        // so they never break the active app session or cause a false "new open" when dismissed.
        if (isTransientSystemPackage(launchedPackage)) {
            return;
        }

        String myPackage = getPackageName();
        long now = System.currentTimeMillis();

        // User switched to Void itself
        if (launchedPackage.equals(myPackage)) {
            currentForegroundPackage = myPackage;
            cancelPassExpiryTimer();
            return;
        }

        // User went to Home / Launcher
        if (isLauncherPackage(launchedPackage)) {
            currentForegroundPackage = launchedPackage;
            cancelPassExpiryTimer();
            return;
        }

        // Check if this is a real app transition vs an intra-app window change (comments, dialogs, sheets)
        boolean isRealAppOpen = !launchedPackage.equals(currentForegroundPackage);

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        boolean detoxEnabled = protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true);
        Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        boolean isProtected = detoxEnabled && protectedApps != null && protectedApps.contains(launchedPackage);

        if (!isRealAppOpen) {
            // User is ALREADY inside this app (e.g. opened DMs, comments, profile, or dismissed a dialog).
            // Update screen context from window class and active hierarchy.
            AppContextDetector.ScreenContext classCtx = AppContextDetector.classifyWindowClassName(event.getClassName());
            if (classCtx != AppContextDetector.ScreenContext.UNKNOWN) {
                updatePackageContext(launchedPackage, classCtx, now);
            } else {
                refreshPackageContext(launchedPackage, now, true);
            }

            // NEVER show the detox screen here. Only check if an active pass has expired while outside messaging.
            if (isProtected && (now - lastInterventionLaunchTime >= TRANSIENT_INTERVENTION_GUARD_MS)) {
                SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                long bypassUntil = bypassPrefs.getLong("bypass_until_" + launchedPackage, 0L);
                if (bypassUntil > 0L) {
                    if (now >= bypassUntil) {
                        if (isMessagingContextActive(launchedPackage, now)) {
                            deferredPassExpiryPackages.add(launchedPackage);
                        } else {
                            deferredPassExpiryPackages.remove(launchedPackage);
                            triggerPassExpired(launchedPackage, bypassPrefs);
                        }
                    } else if (!launchedPackage.equals(scheduledPassPkg)) {
                        schedulePassExpiryTimer(launchedPackage, bypassUntil);
                    }
                }
            }
            return;
        }

        // Real transition into a different app
        cancelPassExpiryTimer();
        currentForegroundPackage = launchedPackage;
        deferredPassExpiryPackages.remove(launchedPackage);
        lastTypingTimeByPkg.remove(launchedPackage);

        AppContextDetector.ScreenContext initialCtx = AppContextDetector.classifyWindowClassName(event.getClassName());
        if (initialCtx == AppContextDetector.ScreenContext.UNKNOWN) {
            initialCtx = AppContextDetector.inspectActiveWindow(this, launchedPackage);
        }
        if (initialCtx != AppContextDetector.ScreenContext.UNKNOWN) {
            contextByPkg.put(launchedPackage, initialCtx);
            lastContextEvalTimeByPkg.put(launchedPackage, now);
        } else {
            contextByPkg.put(launchedPackage, AppContextDetector.isMessagingOnlyPackage(launchedPackage)
                    ? AppContextDetector.ScreenContext.MESSAGING
                    : AppContextDetector.ScreenContext.FEED);
        }

        if (!isProtected) {
            return;
        }

        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + launchedPackage, 0L);

        if (now < bypassUntil) {
            // Active valid pass exists: allow app and ensure expiration timer is scheduled
            schedulePassExpiryTimer(launchedPackage, bypassUntil);
            return;
        }

        // No active pass on a real app open -> show Detox screen
        if (launchedPackage.equals(lastDetoxLaunchPkg) && (now - lastDetoxLaunchTime < DETOX_DEBOUNCE_MS)) {
            return;
        }
        lastDetoxLaunchPkg = launchedPackage;
        lastDetoxLaunchTime = now;
        lastInterventionLaunchTime = now;

        incrementMetricsData(launchedPackage);
        launchInterventionScreen("detox", launchedPackage, false, false, 0);
    }

    private void handleViewClicked(AccessibilityEvent event) {
        String pkg = resolveActiveAppPackage(event);
        if (pkg == null) return;

        long now = System.currentTimeMillis();
        AppContextDetector.ScreenContext clickCtx = AppContextDetector.classifyClickEvent(event);
        if (clickCtx == AppContextDetector.ScreenContext.FEED) {
            // User explicitly clicked Feed / Home / Reels / Explore -> turn anti-scroll ON & check deferred pass
            lastTypingTimeByPkg.remove(pkg);
            updatePackageContext(pkg, AppContextDetector.ScreenContext.FEED, now);
            checkDeferredPassExpiry(pkg, now);
        } else if (clickCtx == AppContextDetector.ScreenContext.MESSAGING) {
            updatePackageContext(pkg, AppContextDetector.ScreenContext.MESSAGING, now);
        } else {
            // Re-evaluate window slightly after click in case navigation changed
            refreshPackageContext(pkg, now, false);
        }
    }

    private void handleTypingOrFocus(AccessibilityEvent event) {
        String pkg = resolveActiveAppPackage(event);
        if (pkg == null) return;

        if (AppContextDetector.isEditableTypingEvent(event)) {
            long now = System.currentTimeMillis();
            lastTypingTimeByPkg.put(pkg, now);
            updatePackageContext(pkg, AppContextDetector.ScreenContext.MESSAGING, now);
        }
    }

    private void handleWindowsChanged() {
        String pkg = currentForegroundPackage;
        if (!isTrackableAppPackage(pkg)) return;

        long now = System.currentTimeMillis();
        if (AppContextDetector.isInputMethodWindowOpen(this)) {
            lastTypingTimeByPkg.put(pkg, now);
            updatePackageContext(pkg, AppContextDetector.ScreenContext.MESSAGING, now);
        } else {
            refreshPackageContext(pkg, now, true);
        }
    }

    private void handleWindowContentChanged(AccessibilityEvent event) {
        String pkg = resolveActiveAppPackage(event);
        if (pkg == null) return;

        long now = System.currentTimeMillis();
        Long lastEval = lastContextEvalTimeByPkg.get(pkg);
        if (lastEval != null && (now - lastEval < CONTENT_EVAL_THROTTLE_MS)) {
            return;
        }
        refreshPackageContext(pkg, now, true);
    }

    private String resolveActiveAppPackage(AccessibilityEvent event) {
        if (event == null) return null;
        CharSequence pkgChar = event.getPackageName();
        if (pkgChar == null) return null;
        String pkg = pkgChar.toString();
        if (pkg.isEmpty() || !pkg.equals(currentForegroundPackage)) {
            return null;
        }
        return isTrackableAppPackage(pkg) ? pkg : null;
    }

    private boolean isTrackableAppPackage(String pkg) {
        if (pkg == null || pkg.isEmpty()) return false;
        if (pkg.equals(getPackageName()) || isLauncherPackage(pkg) || isTransientSystemPackage(pkg)) {
            return false;
        }
        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        return protectedApps != null && protectedApps.contains(pkg);
    }

    private void refreshPackageContext(String pkg, long now, boolean checkDeferred) {
        lastContextEvalTimeByPkg.put(pkg, now);
        AppContextDetector.ScreenContext detected = AppContextDetector.inspectActiveWindow(this, pkg);
        if (detected != AppContextDetector.ScreenContext.UNKNOWN) {
            updatePackageContext(pkg, detected, now);
            if (checkDeferred && detected == AppContextDetector.ScreenContext.FEED) {
                checkDeferredPassExpiry(pkg, now);
            }
        }
    }

    private void updatePackageContext(String pkg, AppContextDetector.ScreenContext newCtx, long now) {
        AppContextDetector.ScreenContext prev = contextByPkg.get(pkg);
        contextByPkg.put(pkg, newCtx);
        lastContextEvalTimeByPkg.put(pkg, now);
        if (prev == AppContextDetector.ScreenContext.MESSAGING && newCtx == AppContextDetector.ScreenContext.FEED) {
            // Returning from messages to feed: clear stale gesture timestamps so next swipe starts cleanly
            lastRawScrollTimeByPkg.remove(pkg);
        }
    }

    private boolean isMessagingContextActive(String pkg, long now) {
        if (AppContextDetector.isMessagingOnlyPackage(pkg)) {
            return true;
        }
        if (AppContextDetector.isInputMethodWindowOpen(this)) {
            return true;
        }
        Long lastTyping = lastTypingTimeByPkg.get(pkg);
        if (lastTyping != null && (now - lastTyping < TYPING_GRACE_MS)) {
            return true;
        }
        AppContextDetector.ScreenContext ctx = contextByPkg.get(pkg);
        return ctx == AppContextDetector.ScreenContext.MESSAGING;
    }

    private void checkDeferredPassExpiry(String pkg, long now) {
        if (!deferredPassExpiryPackages.contains(pkg)) {
            return;
        }
        if (isMessagingContextActive(pkg, now)) {
            return;
        }
        if (now - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS) {
            return;
        }
        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        if (!protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true)) {
            deferredPassExpiryPackages.remove(pkg);
            return;
        }
        Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        if (protectedApps == null || !protectedApps.contains(pkg)) {
            deferredPassExpiryPackages.remove(pkg);
            return;
        }
        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + pkg, 0L);
        deferredPassExpiryPackages.remove(pkg);
        if (bypassUntil > 0L && now >= bypassUntil) {
            triggerPassExpired(pkg, bypassPrefs);
        }
    }

    private void handleViewScrolled(AccessibilityEvent event) {
        CharSequence packageNameChar = event.getPackageName();
        if (packageNameChar == null) return;

        String pkg = packageNameChar.toString();
        if (pkg.isEmpty() || !pkg.equals(currentForegroundPackage)) {
            return;
        }

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        boolean antiScrollEnabled = protectedPrefs.getBoolean("anti_scroll_enabled", true);
        if (!antiScrollEnabled) {
            return;
        }

        Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        if (protectedApps == null || !protectedApps.contains(pkg)) {
            return;
        }

        long now = System.currentTimeMillis();
        if (now - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS) {
            return;
        }

        // Refresh context if stale (> 350ms) before deciding whether to count this scroll
        Long lastEval = lastContextEvalTimeByPkg.get(pkg);
        if (lastEval == null || (now - lastEval >= CONTENT_EVAL_THROTTLE_MS)) {
            refreshPackageContext(pkg, now, true);
            // Re-check foreground in case deferred pass-expiry just launched Void
            if (!pkg.equals(currentForegroundPackage) || (now - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS)) {
                return;
            }
        }

        // Anti-scroll is OFF while texting / inside Messages or DMs
        if (isMessagingContextActive(pkg, now)) {
            return;
        }

        // Filter out non-feed scrolls (chat lists, tiny layout shifts, horizontal carousels)
        if (!AppContextDetector.isFeedScrollCandidate(event)) {
            return;
        }

        // Check anti-scroll snooze
        Long snoozeUntilObj = antiScrollSnoozeUntil.get(pkg);
        if (snoozeUntilObj != null) {
            if (now < snoozeUntilObj) {
                return;
            }
            // Snooze expired: clear it and start fresh count from 0 -> 1 (no immediate block)
            antiScrollSnoozeUntil.remove(pkg);
        }

        Long lastRawObj = lastRawScrollTimeByPkg.get(pkg);
        long lastRaw = (lastRawObj != null) ? lastRawObj : 0L;

        Long lastCountedObj = lastCountedScrollTimeByPkg.get(pkg);
        long lastCounted = (lastCountedObj != null) ? lastCountedObj : 0L;

        // Idle session timeout: reset stale scroll count after 60s of inactivity
        if (lastCounted > 0L && (now - lastCounted > SCROLL_IDLE_RESET_MS)) {
            scrollCounts.put(pkg, 0);
        }

        // Always update raw scroll timestamp so continuous fling deceleration counts as 1 gesture
        lastRawScrollTimeByPkg.put(pkg, now);

        // Suppress continuous stream events from the same drag or fling deceleration
        if (lastRaw > 0L && (now - lastRaw < SCROLL_STREAM_GAP_MS)) {
            return;
        }

        // Minimum cooldown between two distinct counted scroll gestures
        if (lastCounted > 0L && (now - lastCounted < SCROLL_GESTURE_COOLDOWN_MS)) {
            return;
        }

        lastCountedScrollTimeByPkg.put(pkg, now);
        Integer prevCountObj = scrollCounts.get(pkg);
        int count = ((prevCountObj != null) ? prevCountObj : 0) + 1;
        scrollCounts.put(pkg, count);

        int maxScrollCount = Math.max(1, protectedPrefs.getInt("anti_scroll_max_count", 10));
        if (count >= maxScrollCount) {
            resetScrollTracking(pkg);
            lastInterventionLaunchTime = now;
            cancelPassExpiryTimer();
            launchInterventionScreen("anti-scroll", pkg, false, true, count);
        }
    }

    private void schedulePassExpiryTimer(String packageName, long bypassUntilMs) {
        cancelPassExpiryTimer();
        long now = System.currentTimeMillis();
        long delayMs = bypassUntilMs - now;
        if (delayMs <= 0L) {
            return;
        }

        scheduledPassPkg = packageName;
        pendingPassExpiryRunnable = new Runnable() {
            @Override
            public void run() {
                try {
                    pendingPassExpiryRunnable = null;
                    scheduledPassPkg = null;

                    if (!isScreenInteractive()) {
                        return;
                    }
                    if (!packageName.equals(currentForegroundPackage)) {
                        return;
                    }

                    SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
                    if (!protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true)) {
                        return;
                    }
                    Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
                    if (protectedApps == null || !protectedApps.contains(packageName)) {
                        return;
                    }

                    SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                    long currentBypassUntil = bypassPrefs.getLong("bypass_until_" + packageName, 0L);
                    long currentTime = System.currentTimeMillis();
                    if (currentBypassUntil <= 0L) {
                        return;
                    }
                    if (currentTime < currentBypassUntil) {
                        // Bypass was extended; reschedule for remaining time
                        schedulePassExpiryTimer(packageName, currentBypassUntil);
                        return;
                    }

                    // Do NOT interrupt the user while texting in Messages/DMs; defer until they leave messaging
                    if (isMessagingContextActive(packageName, currentTime)) {
                        deferredPassExpiryPackages.add(packageName);
                        return;
                    }

                    deferredPassExpiryPackages.remove(packageName);
                    triggerPassExpired(packageName, bypassPrefs);
                } catch (Throwable ignored) {
                }
            }
        };
        mainHandler.postDelayed(pendingPassExpiryRunnable, delayMs);
    }

    private void cancelPassExpiryTimer() {
        if (pendingPassExpiryRunnable != null) {
            mainHandler.removeCallbacks(pendingPassExpiryRunnable);
            pendingPassExpiryRunnable = null;
        }
        scheduledPassPkg = null;
    }

    private void triggerPassExpired(String packageName, SharedPreferences bypassPrefs) {
        long now = System.currentTimeMillis();
        lastInterventionLaunchTime = now;
        cancelPassExpiryTimer();
        bypassPrefs.edit().remove("bypass_until_" + packageName).commit();
        launchInterventionScreen("pass-expired", packageName, true, false, 0);
    }

    private void launchInterventionScreen(
            String path,
            String targetPackageName,
            boolean isPassExpired,
            boolean isAntiScroll,
            int scrollCount
    ) {
        long now = System.currentTimeMillis();
        String appName = getAppName(targetPackageName);
        StringBuilder uriBuilder = new StringBuilder("void://")
                .append(path)
                .append("?targetPackageName=").append(Uri.encode(targetPackageName))
                .append("&targetAppName=").append(Uri.encode(appName))
                .append("&ts=").append(now);

        if (isPassExpired) {
            uriBuilder.append("&isPassExpired=true");
        }
        if (isAntiScroll) {
            uriBuilder.append("&isAntiScroll=true");
            if (scrollCount > 0) {
                uriBuilder.append("&scrollCount=").append(scrollCount);
            }
        }

        Intent intent = new Intent(this, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse(uriBuilder.toString()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        intent.putExtra("INTERCEPTED_PACKAGE_NAME", targetPackageName);
        intent.putExtra("INTERCEPTED_APP_NAME", appName);
        if (isPassExpired) {
            intent.putExtra("IS_PASS_EXPIRED", true);
        }
        if (isAntiScroll) {
            intent.putExtra("IS_ANTI_SCROLL", true);
            intent.putExtra("SCROLL_COUNT", scrollCount);
        }
        startActivity(intent);
    }

    private String getAppName(String packageName) {
        try {
            PackageManager pm = getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return packageName;
        }
    }

    private void incrementMetricsData(String packageName) {
        if (packageName == null || packageName.isEmpty()) return;
        long now = System.currentTimeMillis();
        synchronized (STATS_LOCK) {
            try {
                SharedPreferences statsPrefs = getSharedPreferences(PREFS_STATS, MODE_PRIVATE);
                int currentOpens = statsPrefs.getInt(packageName + "_opens", 0);
                int totalBlocked = statsPrefs.getInt("total_prevented_sessions", 0);

                String rawTimestamps = statsPrefs.getString(packageName + KEY_TIMESTAMPS_SUFFIX, "");
                long cutoff = now - STATS_RETENTION_MS;
                List<Long> kept = parseAndPruneTimestamps(rawTimestamps, cutoff);
                kept.add(now);
                if (kept.size() > MAX_TIMESTAMPS_PER_APP) {
                    kept = kept.subList(kept.size() - MAX_TIMESTAMPS_PER_APP, kept.size());
                }

                statsPrefs.edit()
                        .putInt(packageName + "_opens", currentOpens + 1)
                        .putInt("total_prevented_sessions", totalBlocked + 1)
                        .putString(packageName + KEY_TIMESTAMPS_SUFFIX, joinTimestamps(kept))
                        .apply();
            } catch (Exception e) {
            }
        }
    }

    private static List<Long> parseAndPruneTimestamps(String raw, long minTimestampInclusive) {
        List<Long> result = new ArrayList<>();
        if (raw == null || raw.isEmpty()) return result;
        String[] parts = raw.split(",");
        for (String part : parts) {
            if (part == null || part.isEmpty()) continue;
            try {
                long ts = Long.parseLong(part.trim());
                if (ts >= minTimestampInclusive) {
                    result.add(ts);
                }
            } catch (NumberFormatException ignored) {
            }
        }
        return result;
    }

    private static String joinTimestamps(List<Long> timestamps) {
        if (timestamps == null || timestamps.isEmpty()) return "";
        StringBuilder sb = new StringBuilder(timestamps.size() * 14);
        for (int i = 0; i < timestamps.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(timestamps.get(i));
        }
        return sb.toString();
    }

    public static long getStartOfTodayMillis() {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    public static int getAttemptCountSince(Context context, String packageName, long sinceMs) {
        if (context == null || packageName == null || packageName.isEmpty()) return 0;
        synchronized (STATS_LOCK) {
            try {
                SharedPreferences statsPrefs = context.getSharedPreferences(PREFS_STATS, MODE_PRIVATE);
                String raw = statsPrefs.getString(packageName + KEY_TIMESTAMPS_SUFFIX, "");
                return parseAndPruneTimestamps(raw, sinceMs).size();
            } catch (Exception e) {
                return 0;
            }
        }
    }

    public static int getTotalAttemptCountSince(Context context, long sinceMs) {
        if (context == null) return 0;
        synchronized (STATS_LOCK) {
            try {
                SharedPreferences statsPrefs = context.getSharedPreferences(PREFS_STATS, MODE_PRIVATE);
                Map<String, ?> all = statsPrefs.getAll();
                if (all == null) return 0;
                int total = 0;
                for (Map.Entry<String, ?> entry : all.entrySet()) {
                    String key = entry.getKey();
                    if (key != null && key.endsWith(KEY_TIMESTAMPS_SUFFIX) && entry.getValue() instanceof String) {
                        total += parseAndPruneTimestamps((String) entry.getValue(), sinceMs).size();
                    }
                }
                return total;
            } catch (Exception e) {
                return 0;
            }
        }
    }

    public static boolean purgeAttemptLogsOlderThan(Context context, long beforeMs) {
        if (context == null) return false;
        synchronized (STATS_LOCK) {
            try {
                SharedPreferences statsPrefs = context.getSharedPreferences(PREFS_STATS, MODE_PRIVATE);
                Map<String, ?> all = statsPrefs.getAll();
                if (all == null) return true;
                SharedPreferences.Editor editor = statsPrefs.edit();
                boolean changed = false;
                for (Map.Entry<String, ?> entry : all.entrySet()) {
                    String key = entry.getKey();
                    if (key != null && key.endsWith(KEY_TIMESTAMPS_SUFFIX) && entry.getValue() instanceof String) {
                        List<Long> kept = parseAndPruneTimestamps((String) entry.getValue(), beforeMs);
                        editor.putString(key, joinTimestamps(kept));
                        changed = true;
                    }
                }
                if (changed) {
                    editor.apply();
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    @Override
    public void onInterrupt() {
    }
}
