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
import android.os.SystemClock;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;

import com.ataturkcech.xvoid.detection.AppPackageRegistry;
import com.ataturkcech.xvoid.detection.DetectionPipeline;
import com.ataturkcech.xvoid.detection.DiagnosticsLogger;
import com.ataturkcech.xvoid.detection.FeedSessionCounter;
import com.ataturkcech.xvoid.detection.ForegroundGate;
import com.ataturkcech.xvoid.detection.NodeSnapshot;
import com.ataturkcech.xvoid.detection.OriginTracker;
import com.ataturkcech.xvoid.detection.RuleStore;
import com.ataturkcech.xvoid.detection.SurfaceClassifier;
import com.ataturkcech.xvoid.detection.ThresholdEngine;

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
    private long lastDetoxLaunchTime = 0L;
    private String lastDetoxLaunchPkg = "";
    private long lastInterventionLaunchTime = 0L;

    private final Map<String, Long> lastTypingTimeByPkg = new HashMap<>();
    private final Map<String, Integer> lastPagerIndexByPkg = new HashMap<>();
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
        } catch (Exception ignored) {
        }
    }

    public static void onPassGranted(String packageName, long bypassExpiryMs) {
        VoidAccessibilityService service = instance;
        if (service == null || packageName == null) return;
        service.mainHandler.post(() -> {
            service.resetSessionForPackage(packageName);
            service.deferredPassExpiryPackages.remove(packageName);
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
                        if (feedCounter != null && !currentForegroundPackage.isEmpty()) {
                            feedCounter.pausePackage(currentForegroundPackage);
                        }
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
            if (feedCounter != null && !currentForegroundPackage.isEmpty()) {
                feedCounter.pausePackage(currentForegroundPackage);
            }
            currentForegroundPackage = myPackage;
            cancelPassExpiryTimer();
            return;
        }

        if (isLauncherPackage(launchedPackage)) {
            if (feedCounter != null && !currentForegroundPackage.isEmpty()) {
                feedCounter.pausePackage(currentForegroundPackage);
            }
            currentForegroundPackage = launchedPackage;
            cancelPassExpiryTimer();
            return;
        }

        boolean isRealAppOpen = !launchedPackage.equals(currentForegroundPackage);

        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        boolean detoxEnabled = protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true);
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        Set<String> expandedProtected = AppPackageRegistry.expandProtectedPackages(selectedApps);
        boolean isProtected = detoxEnabled && expandedProtected.contains(launchedPackage);

        if (!isRealAppOpen) {
            scheduleDebouncedTreeEval(SCROLL_SETTLE_DEBOUNCE_MS);
            checkPassExpiryOnIntraAppWindow(launchedPackage, isProtected, nowWall);
            return;
        }

        // Real transition into a different app
        cancelPassExpiryTimer();
        boolean fromNotification = (nowElapsed - lastSystemUiElapsedMs) < 2000L;
        pipeline.onAppTransition(currentForegroundPackage, launchedPackage, fromNotification);

        currentForegroundPackage = launchedPackage;
        deferredPassExpiryPackages.remove(launchedPackage);
        lastTypingTimeByPkg.remove(launchedPackage);

        if (!isProtected) {
            return;
        }

        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(launchedPackage, selectedApps);
        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L);

        boolean sessionDurationEnabled = protectedPrefs.getBoolean("session_duration_enabled", true);
        if (!sessionDurationEnabled || nowWall < bypassUntil) {
            if (sessionDurationEnabled && nowWall < bypassUntil) {
                schedulePassExpiryTimer(settingsPkg, bypassUntil);
            }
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

        incrementMetricsData(settingsPkg);
        launchInterventionScreen("detox", settingsPkg, false, false, 0);
    }

    private void checkPassExpiryOnIntraAppWindow(String launchedPackage, boolean isProtected, long nowWall) {
        if (!isProtected || (nowWall - lastInterventionLaunchTime < TRANSIENT_INTERVENTION_GUARD_MS)) {
            return;
        }
        SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
        if (!protectedPrefs.getBoolean("session_duration_enabled", true)) {
            return;
        }
        Set<String> selectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
        String settingsPkg = AppPackageRegistry.resolveSettingsPackage(launchedPackage, selectedApps);

        SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong("bypass_until_" + settingsPkg, 0L);
        if (bypassUntil > 0L) {
            if (nowWall >= bypassUntil) {
                if (isMessagingOrTypingActive(launchedPackage, nowWall)) {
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
            long nowWall = System.currentTimeMillis();
            if (nowWall - lastInterventionLaunchTime >= TRANSIENT_INTERVENTION_GUARD_MS) {
                lastInterventionLaunchTime = nowWall;
                cancelPassExpiryTimer();
                launchInterventionScreen("anti-scroll", settingsPkg, false, true, out.triggerDecision.swipeCount);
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
        boolean enabled = prefs.getBoolean("anti_scroll_enabled", true);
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
                    if (pipeline != null && !currentForegroundPackage.isEmpty()
                            && !currentForegroundPackage.equals(getPackageName())) {
                        SharedPreferences prefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
                        Set<String> selectedApps = prefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());
                        if (selectedApps != null && !selectedApps.isEmpty()) {
                            String fallbackPkg = findVisibleProtectedWindowPackage(selectedApps);
                            String settingsPkg = AppPackageRegistry.resolveSettingsPackage(currentForegroundPackage, selectedApps);
                            ThresholdEngine.LiveSettings liveSettings = readLiveSettings(settingsPkg);
                            ThresholdEngine.TriggerDecision decision = pipeline.tickOnly(
                                    selectedApps,
                                    fallbackPkg,
                                    liveSettings,
                                    SystemClock.elapsedRealtime(),
                                    FeedSessionCounter.getCurrentDayOrdinal()
                            );
                            if (decision.shouldTrigger) {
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
        deferredPassExpiryPackages.remove(pkg);
        if (bypassUntil > 0L && nowWall >= bypassUntil) {
            triggerPassExpired(pkg, bypassPrefs);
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
                    if (!protectedPrefs.getBoolean("session_duration_enabled", true)) return;

                    SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
                    long currentBypassUntil = bypassPrefs.getLong("bypass_until_" + packageName, 0L);
                    long currentTime = System.currentTimeMillis();
                    if (currentBypassUntil <= 0L) return;
                    if (currentTime < currentBypassUntil) {
                        schedulePassExpiryTimer(packageName, currentBypassUntil);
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

        if (isPassExpired) uriBuilder.append("&isPassExpired=true");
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
