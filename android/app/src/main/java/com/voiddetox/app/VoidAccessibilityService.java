package com.voiddetox.app;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.view.animation.DecelerateInterpolator;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.voiddetox.app.detection.AppPackageRegistry;
import com.voiddetox.app.detection.DetectionPipeline;
import com.voiddetox.app.detection.DiagnosticsLogger;
import com.voiddetox.app.detection.FeedSessionCounter;
import com.voiddetox.app.detection.ForegroundGate;
import com.voiddetox.app.detection.NodeSnapshot;
import com.voiddetox.app.detection.OriginTracker;
import com.voiddetox.app.detection.RuleStore;
import com.voiddetox.app.detection.SurfaceClassifier;
import com.voiddetox.app.detection.ThresholdEngine;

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
    private static final long TRANSIENT_INTERVENTION_GUARD_MS = 1500L;
    private static final long TYPING_GRACE_MS = 4000L;
    private static final long CONTENT_DEBOUNCE_MS = 300L;
    private static final long SCROLL_SETTLE_DEBOUNCE_MS = 150L;
    private static final long TICK_INTERVAL_MS = 1000L;

    private static volatile VoidAccessibilityService instance;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingPassExpiryRunnable = null;
    private String scheduledPassPkg = null;

    // Layered detection pipeline (Layers 1-5 + Diagnostics)
    private ForegroundGate foregroundGate;
    private RuleStore ruleStore;
    private SurfaceClassifier surfaceClassifier;
    private OriginTracker originTracker;
    private FeedSessionCounter feedCounter;
    private ThresholdEngine thresholdEngine;
    private DiagnosticsLogger diagnosticsLogger;
    private DetectionPipeline pipeline;

    // Debounced tree evaluation & periodic time tick
    private Runnable pendingTreeEvalRunnable = null;
    private Runnable periodicTickRunnable = null;
    private String lastObservedActivityClass = "";
    private long lastSystemUiElapsedMs = 0L;

    // Tracks the real non-transient app currently in the foreground
    private String currentForegroundPackage = "";
    private long lastForegroundEventWallMs = 0L;
    private long lastDetoxLaunchTime = 0L;
    private String lastDetoxLaunchPkg = "";
    private long lastInterventionLaunchTime = 0L;

    private static final long REOPEN_GRACE_MS = 5000L;
    private static final long NON_BLOCKING_REOPEN_GRACE_MS = 120_000L;
    private static final long HOVER_RESPONSE_TIMEOUT_MS = 25_000L;

    private final Map<String, Long> lastTypingTimeByPkg = new HashMap<>();
    private final Map<String, Integer> lastPagerIndexByPkg = new HashMap<>();
    private final Map<String, Long> closedAtByPkg = new HashMap<>();
    private final Map<String, Long> savedBypassUntilByPkg = new HashMap<>();
    private final Map<String, Long> suppressOpenCountUntilByPkg = new HashMap<>();
    private final Map<String, Long> antiScrollTimerExpiryByPkg = new HashMap<>();
    private final Set<String> deferredPassExpiryPackages = new HashSet<>();
    private final Map<String, Long> dismissedHoverExpiryByPkg = new HashMap<>();
    private final Map<String, Boolean> savedNonBlockingByPkg = new HashMap<>();
    private final Map<String, Long> savedExtendMsByPkg = new HashMap<>();

    // Non-blocking top hover warning overlay
    private View activeHoverWarningView = null;
    private String activeHoverWarningPkg = null;
    private long lastHoverWarningExpiryMs = 0L;
    private Runnable hoverResponseTimeoutRunnable = null;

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
        } catch (Exception ignored) {
        }
    }

    public static void onPassGranted(String packageName, long bypassExpiryMs) {
        onPassGranted(packageName, bypassExpiryMs, false);
    }

    public static void onPassGranted(String packageName, long bypassExpiryMs, boolean suppressAntiScroll) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            service.suppressOpenCountUntilByPkg.put(packageName, System.currentTimeMillis() + 8000L);
            service.resetSessionForPackage(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
            service.dismissedHoverExpiryByPkg.remove(packageName);
            service.dismissHoverWarningOverlay();
            if (suppressAntiScroll && service.thresholdEngine != null) {
                long graceMs = Math.max(
                        ThresholdEngine.DEFAULT_GRACE_WINDOW_MS,
                        bypassExpiryMs - System.currentTimeMillis()
                );
                service.thresholdEngine.markInterventionDismissed(
                        packageName,
                        graceMs,
                        SystemClock.elapsedRealtime()
                );
            }
            if (bypassExpiryMs > System.currentTimeMillis()) {
                service.schedulePassExpiryTimer(packageName, bypassExpiryMs);
            }
        });
    }

    public static void onPassCleared(String packageName) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            if (packageName.equals(service.scheduledPassPkg)) {
                service.cancelPassExpiryTimer();
            }
            service.resetSessionForPackage(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
            service.antiScrollTimerExpiryByPkg.remove(packageName);
            service.dismissedHoverExpiryByPkg.remove(packageName);
            service.dismissHoverWarningOverlay();
            if (packageName.equals(service.lastDetoxLaunchPkg)) {
                service.lastDetoxLaunchPkg = "";
                service.lastDetoxLaunchTime = 0L;
            }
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
        service.mainHandler.post(() -> {
            if (service.thresholdEngine != null) {
                service.thresholdEngine.markOverlayClosedWithoutGrace(packageName);
            }
        });
    }

    public static void onResetScrollCount(String packageName) {
        // Intentionally does NOT reset counters when overlay is dismissed repeatedly.
        // Only marks overlay closed so double overlays are prevented.
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            if (service.thresholdEngine != null) {
                service.thresholdEngine.markOverlayClosedWithoutGrace(packageName);
            }
        });
    }

    public static void onSetAntiScrollTimer(String packageName, long snoozeUntilMs, long updatedBypassExpiryMs) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            service.suppressOpenCountUntilByPkg.put(packageName, System.currentTimeMillis() + 8000L);
            service.antiScrollTimerExpiryByPkg.put(packageName, snoozeUntilMs);
            long graceMs = Math.max(ThresholdEngine.DEFAULT_GRACE_WINDOW_MS, snoozeUntilMs - System.currentTimeMillis());
            if (service.thresholdEngine != null) {
                service.thresholdEngine.markInterventionDismissed(packageName, graceMs, SystemClock.elapsedRealtime());
            }
            service.deferredPassExpiryPackages.remove(packageName);
            if (updatedBypassExpiryMs > System.currentTimeMillis()) {
                service.schedulePassExpiryTimer(packageName, updatedBypassExpiryMs);
            }
        });
    }

    public static void setDiagnosticsEnabled(boolean enabled) {
        VoidAccessibilityService service = instance;
        if (service != null && service.diagnosticsLogger != null) {
            service.diagnosticsLogger.setEnabled(enabled);
        }
    }

    public static String getDiagnosticsJson() {
        VoidAccessibilityService service = instance;
        if (service != null && service.diagnosticsLogger != null) {
            return service.diagnosticsLogger.exportJson();
        }
        return "[]";
    }

    public static boolean updateSurfaceRulesJson(String json) {
        VoidAccessibilityService service = instance;
        if (service != null && service.ruleStore != null) {
            return service.ruleStore.updateRules(json).success;
        }
        return false;
    }

    private void resetSessionForPackage(String packageName) {
        if (feedCounter != null) {
            feedCounter.resetSession(packageName, FeedSessionCounter.getCurrentDayOrdinal());
        }
        if (thresholdEngine != null) {
            thresholdEngine.startNewSession(packageName, readLiveSettings(packageName));
        }
        if (originTracker != null) {
            originTracker.resetPackage(packageName);
        }
    }

    /**
     * Registers that a protected app was closed or left (home, recents, app switch, screen off).
     * Clears any active pass and resets session counters so the next open is a fresh open showing Detox.
     * Never launches Detox itself.
     */
    private void onProtectedAppClosed(String closedPackage, boolean clearDetoxDebounce) {
        if (closedPackage == null || closedPackage.isEmpty()) return;
        String myPackage = getPackageName();
        if (closedPackage.equals(myPackage) || isLauncherPackage(closedPackage) || isTransientSystemPackage(closedPackage)) {
            return;
        }

        if (feedCounter != null) {
            feedCounter.pausePackage(closedPackage);
        }

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        Set<String> expandedProtected = AppPackageRegistry.expandProtectedPackages(selectedApps);
        if (!expandedProtected.contains(closedPackage)) {
            return;
        }

        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(closedPackage, selectedApps);
        long nowWall = System.currentTimeMillis();

        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long currentBypassUntil = Math.max(
                bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L),
                bypassPrefs.getLong("bypass_until_" + closedPackage, 0L)
        );
        closedAtByPkg.put(settingsPkg, nowWall);
        boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + settingsPkg, false)
                || bypassPrefs.getBoolean("bypass_non_blocking_" + closedPackage, false);
        long extendMs = Math.max(
                bypassPrefs.getLong("bypass_extend_ms_" + settingsPkg, 0L),
                bypassPrefs.getLong("bypass_extend_ms_" + closedPackage, 0L)
        );
        if (isNonBlocking || currentBypassUntil > nowWall) {
            savedBypassUntilByPkg.put(settingsPkg, currentBypassUntil);
            savedNonBlockingByPkg.put(settingsPkg, isNonBlocking);
            if (extendMs > 0L) {
                savedExtendMsByPkg.put(settingsPkg, extendMs);
            }
        } else {
            savedBypassUntilByPkg.remove(settingsPkg);
            savedNonBlockingByPkg.remove(settingsPkg);
            savedExtendMsByPkg.remove(settingsPkg);
            resetSessionForPackage(closedPackage);
            if (!settingsPkg.equals(closedPackage)) {
                resetSessionForPackage(settingsPkg);
            }
        }

        bypassPrefs.edit()
                .remove("bypass_until_" + settingsPkg)
                .remove("bypass_until_" + closedPackage)
                .remove("bypass_non_blocking_" + settingsPkg)
                .remove("bypass_non_blocking_" + closedPackage)
                .remove("bypass_extend_ms_" + settingsPkg)
                .remove("bypass_extend_ms_" + closedPackage)
                .remove(KEY_BYPASS_UNTIL)
                .commit();

        dismissHoverWarningOverlay();
        cancelPassExpiryTimer();
        deferredPassExpiryPackages.remove(settingsPkg);
        deferredPassExpiryPackages.remove(closedPackage);
        lastTypingTimeByPkg.remove(closedPackage);

        if (clearDetoxDebounce && (closedPackage.equals(lastDetoxLaunchPkg) || settingsPkg.equals(lastDetoxLaunchPkg))) {
            lastDetoxLaunchPkg = "";
            lastDetoxLaunchTime = 0L;
        }
    }

    private boolean isPackageVisibleInWindows(String targetPkg) {
        if (targetPkg == null || targetPkg.isEmpty()) return false;
        try {
            List<AccessibilityWindowInfo> windows = getWindows();
            if (windows != null) {
                for (AccessibilityWindowInfo win : windows) {
                    if (win == null || win.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                    AccessibilityNodeInfo root = win.getRoot();
                    if (root != null) {
                        try {
                            CharSequence pkg = root.getPackageName();
                            if (pkg != null && targetPkg.equals(pkg.toString())) {
                                return true;
                            }
                        } finally {
                            try { root.recycle(); } catch (Throwable ignored) {}
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    private String findTopNonTransientApplicationWindowPackage() {
        try {
            List<AccessibilityWindowInfo> windows = getWindows();
            if (windows != null) {
                for (AccessibilityWindowInfo win : windows) {
                    if (win == null || win.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                    AccessibilityNodeInfo root = win.getRoot();
                    if (root != null) {
                        try {
                            CharSequence pkgChar = root.getPackageName();
                            if (pkgChar != null) {
                                String pkg = pkgChar.toString();
                                if (!pkg.isEmpty() && !isTransientSystemPackage(pkg)) {
                                    return pkg;
                                }
                            }
                        } finally {
                            try { root.recycle(); } catch (Throwable ignored) {}
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return "";
    }

    /**
     * Fallback check for gesture navigation / recents swipe-away / missed TYPE_WINDOW_STATE_CHANGED.
     * Never marks an app closed while its TYPE_APPLICATION window is still visible on screen.
     */
    private void reconcileClosedForegroundAppIfNeeded() {
        if (currentForegroundPackage.isEmpty()
                || currentForegroundPackage.equals(getPackageName())
                || isLauncherPackage(currentForegroundPackage)) {
            return;
        }

        if (!isScreenInteractive()) {
            onProtectedAppClosed(currentForegroundPackage, true);
            currentForegroundPackage = "";
            lastForegroundEventWallMs = 0L;
            return;
        }

        // If getWindows() is unavailable/empty, never assume the foreground app closed.
        try {
            List<AccessibilityWindowInfo> windows = getWindows();
            if (windows == null || windows.isEmpty()) {
                return;
            }
        } catch (Throwable ignored) {
            return;
        }

        if (isPackageVisibleInWindows(currentForegroundPackage)) {
            return;
        }

        String fallbackWindowPkg = findTopNonTransientApplicationWindowPackage();
        String myPackage = getPackageName();
        if (foregroundGate != null) {
            SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
            Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
            foregroundGate.resetCache();
            ForegroundGate.GateResult gate = foregroundGate.evaluate(
                    selectedApps,
                    SystemClock.elapsedRealtime(),
                    fallbackWindowPkg
            );
            if (!gate.screenInteractive || !gate.unlocked) {
                onProtectedAppClosed(currentForegroundPackage, true);
                currentForegroundPackage = "";
                lastForegroundEventWallMs = 0L;
                return;
            }
            String observedFg = gate.usageStatsGranted ? gate.foregroundPackage : fallbackWindowPkg;
            // Ignore Void's own package when reported by UsageStats/overlay while a hover pill is active
            // unless Void's MainActivity is actually the top TYPE_APPLICATION window.
            if (observedFg.equals(myPackage) && !myPackage.equals(fallbackWindowPkg)) {
                return;
            }
            if (!observedFg.isEmpty()
                    && !observedFg.equals(currentForegroundPackage)
                    && !isTransientSystemPackage(observedFg)) {
                onProtectedAppClosed(currentForegroundPackage, true);
                currentForegroundPackage = observedFg;
                lastForegroundEventWallMs = System.currentTimeMillis();
                cancelPassExpiryTimer();
            }
        } else if (!fallbackWindowPkg.isEmpty()
                && !fallbackWindowPkg.equals(currentForegroundPackage)
                && !isTransientSystemPackage(fallbackWindowPkg)) {
            onProtectedAppClosed(currentForegroundPackage, true);
            currentForegroundPackage = fallbackWindowPkg;
            lastForegroundEventWallMs = System.currentTimeMillis();
            cancelPassExpiryTimer();
        }
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        initPipeline();
        refreshSystemPackageCaches();
        registerScreenReceiver();
        startPeriodicTick();
    }

    private void initPipeline() {
        foregroundGate = new ForegroundGate(this);
        ruleStore = new RuleStore(this);
        surfaceClassifier = new SurfaceClassifier(ruleStore);
        originTracker = new OriginTracker();
        feedCounter = new FeedSessionCounter(new FeedSessionCounter.SharedPrefsCounterStorage(this));
        thresholdEngine = new ThresholdEngine();
        diagnosticsLogger = new DiagnosticsLogger(this);
        SharedPreferences prefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        diagnosticsLogger.setEnabled(prefs.getBoolean("diagnostics_enabled", false));
        pipeline = new DetectionPipeline(foregroundGate, surfaceClassifier, originTracker, feedCounter, thresholdEngine, diagnosticsLogger);
    }

    @Override
    public void onDestroy() {
        dismissHoverWarningOverlay();
        cancelPassExpiryTimer();
        stopPeriodicTick();
        cancelPendingTreeEval();
        unregisterScreenReceiver();
        if (diagnosticsLogger != null) {
            diagnosticsLogger.logWatchdogEvent("accessibility_service_destroyed", "onDestroy", SystemClock.elapsedRealtime());
        }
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
                        cancelPendingTreeEval();
                        onProtectedAppClosed(currentForegroundPackage, true);
                        lastDetoxLaunchPkg = "";
                        lastDetoxLaunchTime = 0L;
                        lastForegroundEventWallMs = 0L;
                        if (foregroundGate != null) {
                            foregroundGate.resetCache();
                        }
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
            if (event == null || pipeline == null) return;
            int eventType = event.getEventType();

            if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
                handleWindowStateChanged(event);
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_CLICKED) {
                scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_FOCUSED
                    || eventType == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED) {
                handleTypingOrFocus(event);
            } else if (eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
                reconcileClosedForegroundAppIfNeeded();
                scheduleDebouncedTreeEval(CONTENT_DEBOUNCE_MS);
            } else if (eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
                scheduleDebouncedTreeEval(getContentDebounceMs());
            } else if (eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED) {
                recordPagerScrollIndex(event);
                // Never run a full tree scan on every scroll event; debounce until scroll settles
                scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            }
        } catch (Throwable t) {
            // Never crash accessibility service
        }
    }

    private long getContentDebounceMs() {
        if (ruleStore != null && ruleStore.getActiveRuleSet() != null) {
            return Math.max(100L, ruleStore.getActiveRuleSet().contentDebounceMs);
        }
        return CONTENT_DEBOUNCE_MS;
    }

    private void handleWindowStateChanged(AccessibilityEvent event) {
        CharSequence packageNameChar = event.getPackageName();
        if (packageNameChar == null) return;

        String launchedPackage = packageNameChar.toString();
        if (launchedPackage.isEmpty()) return;

        refreshSystemPackageCaches();

        if ("com.android.systemui".equals(launchedPackage)) {
            lastSystemUiElapsedMs = SystemClock.elapsedRealtime();
            return;
        }

        if (isTransientSystemPackage(launchedPackage)) {
            return;
        }

        if (event.getClassName() != null) {
            lastObservedActivityClass = event.getClassName().toString();
        }

        String myPackage = getPackageName();
        long nowWall = System.currentTimeMillis();
        long nowElapsed = SystemClock.elapsedRealtime();

        if (launchedPackage.equals(myPackage)) {
            String cls = event.getClassName() != null ? event.getClassName().toString() : "";
            boolean isVoidOverlayWindow = cls.endsWith("LinearLayout")
                    || cls.endsWith("FrameLayout")
                    || cls.endsWith("TextView")
                    || cls.endsWith("View")
                    || cls.endsWith("PopupWindow");
            // Never treat our own hover pill overlay window event as leaving the guarded app.
            if (isVoidOverlayWindow || (activeHoverWarningView != null && !cls.contains("MainActivity"))) {
                return;
            }
            onProtectedAppClosed(currentForegroundPackage, false);
            currentForegroundPackage = myPackage;
            lastForegroundEventWallMs = nowWall;
            cancelPassExpiryTimer();
            return;
        }

        if (isLauncherPackage(launchedPackage)) {
            onProtectedAppClosed(currentForegroundPackage, true);
            lastDetoxLaunchPkg = "";
            lastDetoxLaunchTime = 0L;
            currentForegroundPackage = launchedPackage;
            lastForegroundEventWallMs = nowWall;
            cancelPassExpiryTimer();
            return;
        }

        boolean isRealAppOpen = !launchedPackage.equals(currentForegroundPackage);

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        boolean detoxEnabled = protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true);
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        Set<String> expandedProtected = AppPackageRegistry.expandProtectedPackages(selectedApps);
        boolean isProtected = detoxEnabled && expandedProtected.contains(launchedPackage);

        // Catch ultra-fast close & reopen where Launcher TYPE_WINDOW_STATE_CHANGED was missed
        if (!isRealAppOpen && isProtected && lastForegroundEventWallMs > 0L && nowWall > lastForegroundEventWallMs) {
            List<String> resumedBetween = ForegroundGate.queryResumedPackagesBetween(
                    this,
                    lastForegroundEventWallMs + 1L,
                    nowWall
            );
            for (String resumedPkg : resumedBetween) {
                if (!resumedPkg.equals(launchedPackage)
                        && !resumedPkg.equals(myPackage)
                        && !isTransientSystemPackage(resumedPkg)) {
                    onProtectedAppClosed(launchedPackage, true);
                    isRealAppOpen = true;
                    break;
                }
            }
        }

        lastForegroundEventWallMs = nowWall;

        if (!isRealAppOpen) {
            scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            checkPassExpiryOnIntraAppWindow(launchedPackage, isProtected, nowWall);
            return;
        }

        // Real transition into a different app
        String previousPackage = currentForegroundPackage;
        onProtectedAppClosed(previousPackage, !previousPackage.equals(myPackage));
        if (!previousPackage.equals(myPackage)) {
            lastDetoxLaunchPkg = "";
            lastDetoxLaunchTime = 0L;
        }
        cancelPassExpiryTimer();
        boolean fromNotification = (nowElapsed - lastSystemUiElapsedMs) < 2000L;
        pipeline.onAppTransition(previousPackage, launchedPackage, fromNotification);

        currentForegroundPackage = launchedPackage;
        deferredPassExpiryPackages.remove(launchedPackage);
        lastTypingTimeByPkg.remove(launchedPackage);

        if (!isProtected) {
            return;
        }

        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(launchedPackage, selectedApps);
        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L);

        Long closedAt = closedAtByPkg.remove(settingsPkg);
        Long savedBypassUntil = savedBypassUntilByPkg.remove(settingsPkg);
        Boolean savedNonBlocking = savedNonBlockingByPkg.remove(settingsPkg);
        Long savedExtendMs = savedExtendMsByPkg.remove(settingsPkg);
        long graceMs = Boolean.TRUE.equals(savedNonBlocking) ? NON_BLOCKING_REOPEN_GRACE_MS : REOPEN_GRACE_MS;
        if (closedAt != null && (nowWall - closedAt) < graceMs) {
            if (Boolean.TRUE.equals(savedNonBlocking) || (savedBypassUntil != null && nowWall < savedBypassUntil)) {
                long restoredUntil = savedBypassUntil != null ? savedBypassUntil : 0L;
                bypassUntil = restoredUntil;
                SharedPreferences.Editor restoreEditor = bypassPrefs.edit()
                        .putLong("bypass_until_" + settingsPkg, restoredUntil);
                if (Boolean.TRUE.equals(savedNonBlocking)) {
                    restoreEditor.putBoolean("bypass_non_blocking_" + settingsPkg, true);
                    if (savedExtendMs != null && savedExtendMs > 0L) {
                        restoreEditor.putLong("bypass_extend_ms_" + settingsPkg, savedExtendMs);
                    }
                }
                restoreEditor.commit();
            }
        } else if (closedAt != null) {
            resetSessionForPackage(launchedPackage);
            if (!settingsPkg.equals(launchedPackage)) {
                resetSessionForPackage(settingsPkg);
            }
        }

        boolean sessionDurationEnabled = protectedPrefs.getBoolean("session_duration_enabled", false);
        boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + settingsPkg, false);
        if (isNonBlocking) {
            if (nowWall < bypassUntil) {
                schedulePassExpiryTimer(settingsPkg, bypassUntil);
            } else if (bypassUntil > 0L) {
                showNonBlockingHoverWarning(settingsPkg, bypassPrefs, bypassUntil);
            }
            return;
        }
        if (!sessionDurationEnabled) {
            scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            return;
        }
        if (nowWall < bypassUntil) {
            schedulePassExpiryTimer(settingsPkg, bypassUntil);
            scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            return;
        }

        // No active pass on a real app open -> show Detox screen
        if (launchedPackage.equals(lastDetoxLaunchPkg) && (nowWall - lastDetoxLaunchTime < DETOX_DEBOUNCE_MS)) {
            return;
        }
        lastDetoxLaunchPkg = launchedPackage;
        lastDetoxLaunchTime = nowWall;
        lastInterventionLaunchTime = nowWall;

        Long suppressedUntilSettings = suppressOpenCountUntilByPkg.remove(settingsPkg);
        Long suppressedUntilLaunched = settingsPkg.equals(launchedPackage)
                ? null
                : suppressOpenCountUntilByPkg.remove(launchedPackage);
        boolean isOpenSuppressed =
                (suppressedUntilSettings != null && nowWall < suppressedUntilSettings) ||
                (suppressedUntilLaunched != null && nowWall < suppressedUntilLaunched);
        if (!isOpenSuppressed) {
            incrementMetricsData(settingsPkg);
        }
        launchInterventionScreen("detox", settingsPkg, false, false, 0);
    }

    private void checkPassExpiryOnIntraAppWindow(String launchedPackage, boolean isProtected, long nowWall) {
        if (!isProtected || (nowWall - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS)) {
            return;
        }
        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(launchedPackage, selectedApps);
        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + settingsPkg, false);
        boolean hasAntiScrollTimer = antiScrollTimerExpiryByPkg.containsKey(settingsPkg);
        if (!protectedPrefs.getBoolean("session_duration_enabled", false) && !hasAntiScrollTimer && !isNonBlocking) {
            return;
        }

        long bypassUntil = bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L);
        if (bypassUntil > 0L) {
            if (nowWall >= bypassUntil) {
                if (isNonBlocking) {
                    deferredPassExpiryPackages.remove(settingsPkg);
                    showNonBlockingHoverWarning(settingsPkg, bypassPrefs, bypassUntil);
                } else if (isMessagingOrTypingActive(launchedPackage, nowWall)) {
                    deferredPassExpiryPackages.add(settingsPkg);
                } else {
                    deferredPassExpiryPackages.remove(settingsPkg);
                    triggerPassExpired(settingsPkg, bypassPrefs);
                }
            } else if (!settingsPkg.equals(scheduledPassPkg)) {
                schedulePassExpiryTimer(settingsPkg, bypassUntil);
            }
        }
    }

    private void handleTypingOrFocus(AccessibilityEvent event) {
        if (event.getPackageName() == null) return;
        String pkg = event.getPackageName().toString();
        if (!pkg.equals(currentForegroundPackage)) return;

        if (AppContextDetector.isEditableTypingEvent(event)) {
            lastTypingTimeByPkg.put(pkg, System.currentTimeMillis());
        }
    }

    private void scheduleDebouncedTreeEval(long delayMs) {
        if (pendingTreeEvalRunnable != null) {
            return;
        }
        pendingTreeEvalRunnable = () -> {
            pendingTreeEvalRunnable = null;
            evaluateActiveWindowWithGate();
        };
        mainHandler.postDelayed(pendingTreeEvalRunnable, delayMs);
    }

    private void cancelPendingTreeEval() {
        if (pendingTreeEvalRunnable != null) {
            mainHandler.removeCallbacks(pendingTreeEvalRunnable);
            pendingTreeEvalRunnable = null;
        }
    }

    private void evaluateActiveWindowWithGate() {
        if (pipeline == null) return;
        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        if (selectedApps == null || selectedApps.isEmpty()) return;

        String fallbackWindowPkg = findVisibleProtectedWindowPackage(selectedApps);
        long nowElapsed = SystemClock.elapsedRealtime();

        // Layer 1 Gate BEFORE scanning UI tree
        ForegroundGate.GateResult gateOnly = foregroundGate.evaluate(selectedApps, nowElapsed, fallbackWindowPkg);
        if (!gateOnly.allowed) {
            Log.d("VoidDetection", "Gate blocked: " + gateOnly.blockReason + " fg=" + gateOnly.foregroundPackage);
            if (!gateOnly.foregroundPackage.isEmpty()) {
                feedCounter.pausePackage(gateOnly.foregroundPackage);
            }
            return;
        }

        String fgPkg = gateOnly.foregroundPackage;
        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(fgPkg, selectedApps);
        AccessibilityNodeInfo root = null;
        NodeSnapshot snapshot = null;
        try {
            root = getRootInActiveWindow();
            if (root != null) {
                CharSequence rootPkg = root.getPackageName();
                if (rootPkg == null || fgPkg.equals(rootPkg.toString())) {
                    snapshot = NodeSnapshot.fromAccessibilityNode(root, 400);
                }
            }
        } catch (Throwable ignored) {
        } finally {
            if (root != null) {
                try { root.recycle(); } catch (Throwable ignored) {}
            }
        }

        boolean imeOpen = AppContextDetector.isInputMethodWindowOpen(this);
        ThresholdEngine.LiveSettings liveSettings = readLiveSettings(settingsPkg);
        int maxPassesPerHour = protectedPrefs.getInt("dm_passes_per_hour", OriginTracker.DEFAULT_MAX_PASSES_PER_HOUR);
        Integer pagerIdxObj = lastPagerIndexByPkg.get(fgPkg);
        int pagerIndex = pagerIdxObj != null ? pagerIdxObj : -1;

        DetectionPipeline.PipelineOutput out = pipeline.processTree(
                selectedApps,
                fallbackWindowPkg,
                lastObservedActivityClass,
                snapshot,
                imeOpen,
                liveSettings,
                maxPassesPerHour,
                nowElapsed,
                FeedSessionCounter.getCurrentDayOrdinal(),
                pagerIndex
        );

        Log.d("VoidDetection", "Eval pkg=" + fgPkg + " state=" + out.classification.state
                + " raw=" + out.classification.rawState
                + " signals=" + out.classification.matchedSignals
                + " swipes=" + pipeline.getCounter().getState(fgPkg, FeedSessionCounter.getCurrentDayOrdinal()).sessionSwipes
                + "/" + liveSettings.maxSwipeCount
                + " trigger=" + out.triggerDecision.shouldTrigger);

        if (out.classification.state == SurfaceClassifier.SurfaceState.FEED) {
            checkDeferredPassExpiry(settingsPkg, System.currentTimeMillis());
        }

        if (out.triggerDecision.shouldTrigger) {
            SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
            if (!bypassPrefs.getBoolean("bypass_non_blocking_" + settingsPkg, false)) {
                long nowWall = System.currentTimeMillis();
                if (nowWall - lastInterventionLaunchTime >= TRANSIENT_INTERVENTION_GUARD_MS) {
                    lastInterventionLaunchTime = nowWall;
                    cancelPassExpiryTimer();
                    launchInterventionScreen("anti-scroll", settingsPkg, false, true, out.triggerDecision.swipeCount);
                }
            }
        }
    }

    private void recordPagerScrollIndex(AccessibilityEvent event) {
        if (event == null || event.getPackageName() == null) return;
        int fromIdx = event.getFromIndex();
        if (fromIdx < 0) return;
        String pkg = event.getPackageName().toString();
        AccessibilityNodeInfo src = null;
        try {
            src = event.getSource();
            if (src == null || src.isEditable()) return;
            String viewId = src.getViewIdResourceName() != null ? src.getViewIdResourceName().toLowerCase() : "";
            if (viewId.contains("comment") || viewId.contains("chat") || viewId.contains("direct") || viewId.contains("message")) {
                return;
            }
            android.graphics.Rect bounds = new android.graphics.Rect();
            src.getBoundsInScreen(bounds);
            if (bounds.height() >= 800) {
                lastPagerIndexByPkg.put(pkg, fromIdx);
            }
        } catch (Throwable ignored) {
        } finally {
            if (src != null) {
                try { src.recycle(); } catch (Throwable ignored) {}
            }
        }
    }

    /**
     * Supports split-screen and Picture-in-Picture by scanning interactive windows for protected packages.
     */
    private String findVisibleProtectedWindowPackage(Set<String> selectedApps) {
        try {
            Set<String> expanded = AppPackageRegistry.expandProtectedPackages(selectedApps);
            List<AccessibilityWindowInfo> windows = getWindows();
            if (windows != null) {
                for (AccessibilityWindowInfo win : windows) {
                    if (win == null || win.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                    AccessibilityNodeInfo root = win.getRoot();
                    if (root != null) {
                        try {
                            CharSequence pkg = root.getPackageName();
                            if (pkg != null && expanded.contains(pkg.toString())) {
                                return pkg.toString();
                            }
                        } finally {
                            try { root.recycle(); } catch (Throwable ignored) {}
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return currentForegroundPackage;
    }

    private ThresholdEngine.LiveSettings readLiveSettings(String settingsPkg) {
        SharedPreferences prefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        boolean enabled = prefs.getBoolean("anti_scroll_enabled", false);
        int globalMax = prefs.getInt("anti_scroll_max_count", 10);
        int perAppMax = prefs.getInt("anti_scroll_per_app_" + settingsPkg, globalMax);
        long maxTimeMs = prefs.getLong("anti_scroll_max_time_ms_" + settingsPkg, 0L);
        boolean strictMode = prefs.getBoolean(KEY_STRICT_MODE, false);
        return new ThresholdEngine.LiveSettings(enabled, Math.max(1, perAppMax), maxTimeMs, !strictMode);
    }

    private void startPeriodicTick() {
        stopPeriodicTick();
        periodicTickRunnable = new Runnable() {
            @Override
            public void run() {
                try {
                    reconcileClosedForegroundAppIfNeeded();
                    if (pipeline != null && !currentForegroundPackage.isEmpty()
                            && !currentForegroundPackage.equals(getPackageName())) {
                        SharedPreferences prefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
                        Set<String> selectedApps = prefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
                        if (selectedApps != null && !selectedApps.isEmpty()) {
                            String fallbackPkg = findVisibleProtectedWindowPackage(selectedApps);
                            String settingsPkg = AppPackageRegistry.resolveSettingsPackage(currentForegroundPackage, selectedApps);
                            SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                            boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + settingsPkg, false);
                            if (isNonBlocking) {
                                long bypassUntil = bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L);
                                long nowWall = System.currentTimeMillis();
                                if (bypassUntil > 0L && nowWall >= bypassUntil) {
                                    showNonBlockingHoverWarning(settingsPkg, bypassPrefs, bypassUntil);
                                }
                            }
                            ThresholdEngine.LiveSettings liveSettings = readLiveSettings(settingsPkg);
                            ThresholdEngine.TriggerDecision decision = pipeline.tickOnly(
                                    selectedApps,
                                    fallbackPkg,
                                    liveSettings,
                                    SystemClock.elapsedRealtime(),
                                    FeedSessionCounter.getCurrentDayOrdinal()
                            );
                            if (decision.shouldTrigger && !isNonBlocking) {
                                long nowWall = System.currentTimeMillis();
                                if (nowWall - lastInterventionLaunchTime >= TRANSIENT_INTERVENTION_GUARD_MS) {
                                    lastInterventionLaunchTime = nowWall;
                                    cancelPassExpiryTimer();
                                    launchInterventionScreen("anti-scroll", settingsPkg, false, true, decision.swipeCount);
                                }
                            }
                        }
                    }
                } catch (Throwable ignored) {
                }
                mainHandler.postDelayed(this, TICK_INTERVAL_MS);
            }
        };
        mainHandler.postDelayed(periodicTickRunnable, TICK_INTERVAL_MS);
    }

    private void stopPeriodicTick() {
        if (periodicTickRunnable != null) {
            mainHandler.removeCallbacks(periodicTickRunnable);
            periodicTickRunnable = null;
        }
    }

    private boolean isMessagingOrTypingActive(String pkg, long nowWall) {
        if (AppContextDetector.isMessagingOnlyPackage(pkg)) {
            return true;
        }
        if (AppContextDetector.isInputMethodWindowOpen(this)) {
            return true;
        }
        Long lastTyping = lastTypingTimeByPkg.get(pkg);
        if (lastTyping != null && (nowWall - lastTyping < TYPING_GRACE_MS)) {
            return true;
        }
        return originTracker != null && originTracker.getCurrentOrigin(pkg) == OriginTracker.Origin.DM;
    }

    private void checkDeferredPassExpiry(String pkg, long nowWall) {
        if (!deferredPassExpiryPackages.contains(pkg)) return;
        if (isMessagingOrTypingActive(pkg, nowWall)) return;
        if (nowWall - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS) return;

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        if (!protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true)) {
            deferredPassExpiryPackages.remove(pkg);
            return;
        }
        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + pkg, 0L);
        boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + pkg, false);
        deferredPassExpiryPackages.remove(pkg);
        if (bypassUntil > 0L && nowWall >= bypassUntil) {
            if (isNonBlocking) {
                showNonBlockingHoverWarning(pkg, bypassPrefs, bypassUntil);
            } else {
                triggerPassExpired(pkg, bypassPrefs);
            }
        }
    }

    private void schedulePassExpiryTimer(String packageName, long bypassUntilMs) {
        cancelPassExpiryTimer();
        long now = System.currentTimeMillis();
        long delayMs = bypassUntilMs - now;
        if (delayMs <= 0L) return;

        scheduledPassPkg = packageName;
        pendingPassExpiryRunnable = new Runnable() {
            @Override
            public void run() {
                try {
                    pendingPassExpiryRunnable = null;
                    scheduledPassPkg = null;
                    if (!isScreenInteractive()) return;

                    SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
                    if (!protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true)) return;
                    SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                    boolean isNonBlocking = bypassPrefs.getBoolean("bypass_non_blocking_" + packageName, false);
                    boolean hasAntiScrollTimer = antiScrollTimerExpiryByPkg.containsKey(packageName);
                    if (!protectedPrefs.getBoolean("session_duration_enabled", false) && !hasAntiScrollTimer && !isNonBlocking) return;

                    long currentBypassUntil = bypassPrefs.getLong("bypass_until_" + packageName, 0L);
                    long currentTime = System.currentTimeMillis();
                    if (currentBypassUntil <= 0L) return;
                    if (currentTime < currentBypassUntil) {
                        schedulePassExpiryTimer(packageName, currentBypassUntil);
                        return;
                    }

                    if (isNonBlocking) {
                        deferredPassExpiryPackages.remove(packageName);
                        showNonBlockingHoverWarning(packageName, bypassPrefs, currentBypassUntil);
                        return;
                    }

                    if (isMessagingOrTypingActive(currentForegroundPackage, currentTime)) {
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
        if (bypassPrefs != null && bypassPrefs.getBoolean("bypass_non_blocking_" + packageName, false)) {
            long exp = bypassPrefs.getLong("bypass_until_" + packageName, System.currentTimeMillis());
            showNonBlockingHoverWarning(packageName, bypassPrefs, exp);
            return;
        }
        long now = System.currentTimeMillis();
        lastInterventionLaunchTime = now;
        cancelPassExpiryTimer();
        antiScrollTimerExpiryByPkg.remove(packageName);
        bypassPrefs.edit().remove("bypass_until_" + packageName).commit();
        launchInterventionScreen("pass-expired", packageName, true, false, 0);
    }

    private int dpToPx(int dp) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                dp,
                getResources().getDisplayMetrics()
        ));
    }

    private int getStatusBarHeightPx() {
        int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
        if (resId > 0) {
            return getResources().getDimensionPixelSize(resId);
        }
        return dpToPx(28);
    }

    private void scheduleHoverResponseTimeout(String packageName, long expiredAtMs) {
        cancelHoverResponseTimeout();
        hoverResponseTimeoutRunnable = () -> {
            hoverResponseTimeoutRunnable = null;
            try {
                if (activeHoverWarningView == null || !packageName.equals(activeHoverWarningPkg)) {
                    return;
                }
                dismissHoverWarningOverlayImmediate();
                dismissedHoverExpiryByPkg.remove(packageName);
                SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                bypassPrefs.edit()
                        .remove("bypass_non_blocking_" + packageName)
                        .remove("bypass_extend_ms_" + packageName)
                        .remove("bypass_until_" + packageName)
                        .commit();
                cancelPassExpiryTimer();
                antiScrollTimerExpiryByPkg.remove(packageName);
                lastInterventionLaunchTime = System.currentTimeMillis();
                launchInterventionScreen("pass-expired", packageName, true, false, 0, "select-duration");
            } catch (Throwable ignored) {
            }
        };
        mainHandler.postDelayed(hoverResponseTimeoutRunnable, HOVER_RESPONSE_TIMEOUT_MS);
    }

    private void cancelHoverResponseTimeout() {
        if (hoverResponseTimeoutRunnable != null) {
            mainHandler.removeCallbacks(hoverResponseTimeoutRunnable);
            hoverResponseTimeoutRunnable = null;
        }
    }

    private void showNonBlockingHoverWarning(String packageName, SharedPreferences bypassPrefs, long expiredAtMs) {
        mainHandler.post(() -> {
            try {
                if (packageName == null || packageName.isEmpty()) return;
                Long dismissedAt = dismissedHoverExpiryByPkg.get(packageName);
                if (dismissedAt != null && dismissedAt == expiredAtMs) {
                    return;
                }
                if (activeHoverWarningView != null
                        && packageName.equals(activeHoverWarningPkg)
                        && lastHoverWarningExpiryMs == expiredAtMs) {
                    return;
                }

                dismissHoverWarningOverlayImmediate();

                WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
                if (wm == null) return;

                long extendMs = bypassPrefs.getLong("bypass_extend_ms_" + packageName, 5 * 60 * 1000L);
                if (extendMs <= 0L) extendMs = 5 * 60 * 1000L;
                final int initialMinutes = Math.max(1, Math.round(extendMs / 60000f));
                final int minMinutes = Math.min(5, initialMinutes);
                final int maxMinutes = 120;
                final int[] selectedMinutes = { initialMinutes };

                LinearLayout pill = new LinearLayout(this);
                pill.setOrientation(LinearLayout.HORIZONTAL);
                pill.setGravity(Gravity.CENTER_VERTICAL);
                pill.setPadding(dpToPx(12), dpToPx(7), dpToPx(8), dpToPx(7));

                GradientDrawable pillBg = new GradientDrawable();
                pillBg.setColor(Color.parseColor("#A60A0A0D"));
                pillBg.setCornerRadius(dpToPx(24));
                pillBg.setStroke(dpToPx(1), Color.parseColor("#70FCFBFD"));
                pill.setBackground(pillBg);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    pill.setElevation(dpToPx(10));
                }

                View dot = new View(this);
                GradientDrawable dotBg = new GradientDrawable();
                dotBg.setShape(GradientDrawable.OVAL);
                dotBg.setColor(Color.parseColor("#FCFBFD"));
                dot.setBackground(dotBg);
                LinearLayout.LayoutParams dotParams = new LinearLayout.LayoutParams(dpToPx(6), dpToPx(6));
                dotParams.setMarginEnd(dpToPx(7));
                pill.addView(dot, dotParams);

                TextView label = new TextView(this);
                label.setText("Time expired");
                label.setTextColor(Color.parseColor("#FCFBFD"));
                label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
                label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
                LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                );
                labelParams.setMarginEnd(dpToPx(8));
                pill.addView(label, labelParams);

                TextView minusBtn = new TextView(this);
                minusBtn.setText("−");
                minusBtn.setGravity(Gravity.CENTER);
                minusBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                minusBtn.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
                GradientDrawable minusBg = new GradientDrawable();
                minusBg.setColor(Color.parseColor("#1FFCFBFD"));
                minusBg.setCornerRadius(dpToPx(13));
                minusBtn.setBackground(minusBg);
                LinearLayout.LayoutParams minusParams = new LinearLayout.LayoutParams(dpToPx(26), dpToPx(26));
                minusParams.setMarginEnd(dpToPx(4));
                pill.addView(minusBtn, minusParams);

                TextView addBtn = new TextView(this);
                addBtn.setText("+" + selectedMinutes[0] + "m");
                addBtn.setTextColor(Color.parseColor("#080707"));
                addBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                addBtn.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
                addBtn.setGravity(Gravity.CENTER);
                addBtn.setPadding(dpToPx(10), dpToPx(4), dpToPx(10), dpToPx(4));
                GradientDrawable addBg = new GradientDrawable();
                addBg.setColor(Color.parseColor("#FCFBFD"));
                addBg.setCornerRadius(dpToPx(15));
                addBtn.setBackground(addBg);
                LinearLayout.LayoutParams addParams = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        dpToPx(26)
                );
                addParams.setMarginEnd(dpToPx(4));
                pill.addView(addBtn, addParams);

                TextView plusBtn = new TextView(this);
                plusBtn.setText("+");
                plusBtn.setGravity(Gravity.CENTER);
                plusBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                plusBtn.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
                GradientDrawable plusBg = new GradientDrawable();
                plusBg.setColor(Color.parseColor("#1FFCFBFD"));
                plusBg.setCornerRadius(dpToPx(13));
                plusBtn.setBackground(plusBg);
                LinearLayout.LayoutParams plusParams = new LinearLayout.LayoutParams(dpToPx(26), dpToPx(26));
                plusParams.setMarginEnd(dpToPx(6));
                pill.addView(plusBtn, plusParams);

                Runnable syncStepperUi = () -> {
                    addBtn.setText("+" + selectedMinutes[0] + "m");
                    minusBtn.setTextColor(Color.parseColor(selectedMinutes[0] <= minMinutes ? "#55FCFBFD" : "#FCFBFD"));
                    plusBtn.setTextColor(Color.parseColor(selectedMinutes[0] >= maxMinutes ? "#55FCFBFD" : "#FCFBFD"));
                };
                syncStepperUi.run();

                minusBtn.setOnClickListener(v -> {
                    if (selectedMinutes[0] <= minMinutes) return;
                    selectedMinutes[0] = Math.max(minMinutes, selectedMinutes[0] - 5);
                    syncStepperUi.run();
                });

                plusBtn.setOnClickListener(v -> {
                    if (selectedMinutes[0] >= maxMinutes) return;
                    if (selectedMinutes[0] < 5) {
                        selectedMinutes[0] = 5;
                    } else {
                        selectedMinutes[0] = Math.min(maxMinutes, selectedMinutes[0] + 5);
                    }
                    syncStepperUi.run();
                });

                addBtn.setOnClickListener(v -> {
                    cancelHoverResponseTimeout();
                    long chosenMs = selectedMinutes[0] * 60_000L;
                    long nextExpiry = System.currentTimeMillis() + chosenMs;
                    bypassPrefs.edit()
                            .putLong("bypass_until_" + packageName, nextExpiry)
                            .commit();
                    dismissedHoverExpiryByPkg.remove(packageName);
                    schedulePassExpiryTimer(packageName, nextExpiry);
                    dismissHoverWarningOverlay();
                });

                TextView closeBtn = new TextView(this);
                closeBtn.setText("×");
                closeBtn.setTextColor(Color.parseColor("#A6A1A1"));
                closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
                closeBtn.setPadding(dpToPx(6), dpToPx(2), dpToPx(6), dpToPx(2));
                closeBtn.setOnClickListener(v -> {
                    cancelHoverResponseTimeout();
                    dismissedHoverExpiryByPkg.put(packageName, expiredAtMs);
                    dismissHoverWarningOverlay();
                });
                pill.addView(closeBtn);

                int primaryType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                        : WindowManager.LayoutParams.TYPE_PHONE;
                WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        primaryType,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT
                );
                params.setTitle("VoidHoverWarning");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    params.layoutInDisplayCutoutMode =
                            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                }
                params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                params.y = getStatusBarHeightPx() + dpToPx(8);

                pill.setVisibility(View.VISIBLE);
                pill.setAlpha(1f);
                pill.setTranslationY(0f);
                try {
                    wm.addView(pill, params);
                } catch (Throwable primaryErr) {
                    boolean canDrawOverlays = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && canDrawOverlays) {
                        params.type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
                        wm.addView(pill, params);
                    } else {
                        throw primaryErr;
                    }
                }

                activeHoverWarningView = pill;
                activeHoverWarningPkg = packageName;
                lastHoverWarningExpiryMs = expiredAtMs;
                scheduleHoverResponseTimeout(packageName, expiredAtMs);
            } catch (Throwable t) {
                Log.e("VoidHoverPill", "Failed to show hover warning pill", t);
            }
        });
    }

    private void dismissHoverWarningOverlay() {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            dismissHoverWarningOverlayImmediate();
        } else {
            mainHandler.post(this::dismissHoverWarningOverlayImmediate);
        }
    }

    private void dismissHoverWarningOverlayImmediate() {
        cancelHoverResponseTimeout();
        View view = activeHoverWarningView;
        if (view == null) return;
        activeHoverWarningView = null;
        activeHoverWarningPkg = null;
        lastHoverWarningExpiryMs = 0L;
        try {
            view.animate().cancel();
            WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
            if (wm != null && view.isAttachedToWindow()) {
                wm.removeViewImmediate(view);
            }
        } catch (Throwable ignored) {
        }
    }

    private void launchInterventionScreen(
            String path,
            String targetPackageName,
            boolean isPassExpired,
            boolean isAntiScroll,
            int scrollCount
    ) {
        launchInterventionScreen(path, targetPackageName, isPassExpired, isAntiScroll, scrollCount, null);
    }

    private void launchInterventionScreen(
            String path,
            String targetPackageName,
            boolean isPassExpired,
            boolean isAntiScroll,
            int scrollCount,
            String initialStep
    ) {
        if ("pass-expired".equals(path) || "anti-scroll".equals(path)) {
            SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
            if (bypassPrefs.getBoolean("bypass_non_blocking_" + targetPackageName, false)) {
                return;
            }
        }
        long now = System.currentTimeMillis();
        String appName = getAppName(targetPackageName);
        StringBuilder uriBuilder = new StringBuilder("void://")
                .append(path)
                .append("?targetPackageName=").append(Uri.encode(targetPackageName))
                .append("&targetAppName=").append(Uri.encode(appName))
                .append("&ts=").append(now);

        if (isPassExpired) uriBuilder.append("&isPassExpired=true");
        if (initialStep != null && !initialStep.isEmpty()) {
            uriBuilder.append("&initialStep=").append(Uri.encode(initialStep));
        }
        if (isAntiScroll) {
            uriBuilder.append("&isAntiScroll=true");
            if (scrollCount > 0) uriBuilder.append("&scrollCount=").append(scrollCount);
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
        if (isPassExpired) intent.putExtra("IS_PASS_EXPIRED", true);
        if (initialStep != null && !initialStep.isEmpty()) {
            intent.putExtra("INITIAL_STEP", initialStep);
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
            } catch (Exception ignored) {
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
                if (ts >= minTimestampInclusive) result.add(ts);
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
                if (changed) editor.apply();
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
