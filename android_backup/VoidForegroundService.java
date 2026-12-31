package com.voiddetox.app;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.accessibility.AccessibilityManager;

import com.voiddetox.app.detection.DiagnosticsLogger;
import com.voiddetox.app.detection.ForegroundGate;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class VoidForegroundService extends Service {
    private static final String CHANNEL_ID = "void_foreground_service_channel";
    private static final String WATCHDOG_CHANNEL_ID = "void_watchdog_channel";
    private static final int FOREGROUND_NOTIF_ID = 1001;
    private static final int WATCHDOG_NOTIF_ID = 1002;
    private static final long WATCHDOG_INTERVAL_MS = 30_000L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private DiagnosticsLogger diagnosticsLogger;
    private ForegroundGate foregroundGate;
    private String lastWatchdogReason = "";
    private long lastFallbackLaunchElapsedMs = 0L;
    private static final long FALLBACK_LAUNCH_DEBOUNCE_MS = 5_000L;

    private final Runnable watchdogRunnable = new Runnable() {
        @Override
        public void run() {
            checkProtectionHealth();
            handler.postDelayed(this, WATCHDOG_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        diagnosticsLogger = new DiagnosticsLogger(this);
        foregroundGate = new ForegroundGate(this);
        createNotificationChannels();
        handler.postDelayed(watchdogRunnable, 5_000L);
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(watchdogRunnable);
        super.onDestroy();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);

        Notification notification = builder
                .setContentTitle("Void Active")
                .setContentText("Focus protection running")
                .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
                .build();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(FOREGROUND_NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(FOREGROUND_NOTIF_ID, notification);
        }
        checkProtectionHealth();
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void checkProtectionHealth() {
        try {
            SharedPreferences prefs = getSharedPreferences(VoidAccessibilityService.PREFS_PROTECTED_APPS, MODE_PRIVATE);
            boolean detoxEnabled = prefs.getBoolean(VoidAccessibilityService.KEY_DETOX_ENABLED, true);
            Set<String> protectedApps = prefs.getStringSet(VoidAccessibilityService.KEY_PROTECTED_PACKAGES, new HashSet<>());
            if (!detoxEnabled || protectedApps == null || protectedApps.isEmpty()) {
                clearWatchdogNotification();
                return;
            }

            boolean hasUsage = ForegroundGate.hasUsageStatsPermission(this);
            boolean hasOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this);
            boolean hasBgPopup = OemCompatibilityHelper.hasBackgroundPopupPermission(this);
            boolean a11yEnabled = isAccessibilityEnabled();
            boolean a11yRunning = VoidAccessibilityService.getInstance() != null;

            String missing = "";
            if (!a11yEnabled) {
                missing = "Accessibility permission disabled";
            } else if (!a11yRunning) {
                missing = "Void protection service stopped";
            } else if (!hasUsage) {
                missing = "Usage Access permission revoked";
            } else if (!hasOverlay) {
                missing = "Display over other apps permission revoked";
            } else if (!hasBgPopup) {
                missing = "Background pop-up permission disabled (Xiaomi)";
            }

            if (missing.isEmpty()) {
                lastWatchdogReason = "";
                clearWatchdogNotification();
            } else {
                if (!missing.equals(lastWatchdogReason)) {
                    lastWatchdogReason = missing;
                    diagnosticsLogger.logWatchdogEvent("watchdog_alert", missing, SystemClock.elapsedRealtime());
                }
                showWatchdogNotification(missing);
            }

            // Fallback: if OEM killed AccessibilityService temporarily, still intercept via UsageStats
            if (!a11yRunning && hasUsage && hasOverlay && hasBgPopup && foregroundGate != null) {
                tryFallbackInterception(protectedApps);
            }
        } catch (Throwable ignored) {
        }
    }

    private void tryFallbackInterception(Set<String> protectedApps) {
        long nowElapsed = SystemClock.elapsedRealtime();
        if (nowElapsed - lastFallbackLaunchElapsedMs < FALLBACK_LAUNCH_DEBOUNCE_MS) {
            return;
        }
        ForegroundGate.GateResult gate = foregroundGate.evaluate(protectedApps, nowElapsed, "");
        if (!gate.allowed || gate.foregroundPackage.isEmpty()) {
            return;
        }
        String fgPkg = gate.foregroundPackage;
        if (fgPkg.equals(getPackageName()) || !protectedApps.contains(fgPkg)) {
            return;
        }
        SharedPreferences bypassPrefs = getSharedPreferences(VoidAccessibilityService.PREFS_BYPASS, MODE_PRIVATE);
        long bypassUntil = bypassPrefs.getLong(VoidAccessibilityService.KEY_BYPASS_UNTIL + "_" + fgPkg, 0L);
        if (System.currentTimeMillis() < bypassUntil) {
            return;
        }
        lastFallbackLaunchElapsedMs = nowElapsed;

        String appName = fgPkg;
        try {
            PackageManager pm = getPackageManager();
            appName = pm.getApplicationLabel(pm.getApplicationInfo(fgPkg, 0)).toString();
        } catch (Throwable ignored) {
        }

        Intent detoxIntent = new Intent(this, MainActivity.class);
        detoxIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        detoxIntent.putExtra("INTERCEPTED_PACKAGE_NAME", fgPkg);
        detoxIntent.putExtra("INTERCEPTED_APP_NAME", appName);
        startActivity(detoxIntent);
    }

    private boolean isAccessibilityEnabled() {
        try {
            String pkg = getPackageName();
            AccessibilityManager am = (AccessibilityManager) getSystemService(Context.ACCESSIBILITY_SERVICE);
            if (am != null) {
                List<AccessibilityServiceInfo> list = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK);
                if (list != null) {
                    for (AccessibilityServiceInfo info : list) {
                        if (info.getId() != null && info.getId().contains(pkg)) {
                            return true;
                        }
                    }
                }
            }
            String enabled = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            return enabled != null && enabled.contains(pkg) && enabled.contains("VoidAccessibilityService");
        } catch (Throwable t) {
            return false;
        }
    }

    private void showWatchdogNotification(String reason) {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        Intent openApp = new Intent(this, MainActivity.class);
        openApp.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 1002, openApp, flags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, WATCHDOG_CHANNEL_ID)
                : new Notification.Builder(this);

        Notification notif = builder
                .setContentTitle("Void protection paused")
                .setContentText(reason + ". Tap to restore.")
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();

        manager.notify(WATCHDOG_NOTIF_ID, notif);
    }

    private void clearWatchdogNotification() {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(WATCHDOG_NOTIF_ID);
        }
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            NotificationChannel serviceChannel = new NotificationChannel(
                    CHANNEL_ID,
                    "Void Protection Service",
                    NotificationManager.IMPORTANCE_LOW
            );
            manager.createNotificationChannel(serviceChannel);

            NotificationChannel watchdogChannel = new NotificationChannel(
                    WATCHDOG_CHANNEL_ID,
                    "Void Protection Alerts",
                    NotificationManager.IMPORTANCE_LOW
            );
            manager.createNotificationChannel(watchdogChannel);
        }
    }
}
