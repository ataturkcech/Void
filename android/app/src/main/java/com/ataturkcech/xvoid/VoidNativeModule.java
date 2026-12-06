package com.ataturkcech.xvoid;

import android.app.Activity;
import android.app.AppOpsManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import android.util.Base64;
import android.view.accessibility.AccessibilityManager;
import android.accessibilityservice.AccessibilityServiceInfo;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableArray;

import java.io.ByteArrayOutputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class VoidNativeModule extends ReactContextBaseJavaModule {
    private final ReactApplicationContext reactContext;

    public static final String PREFS_PROTECTED_APPS = "VoidProtectedApps";
    public static final String KEY_PROTECTED_PACKAGES = "protected_packages";
    public static final String KEY_DETOX_ENABLED = "detox_enabled";
    public static final String KEY_STRICT_MODE = "strict_mode";
    public static final String PREFS_BYPASS = "VoidBypassPrefs";
    public static final String KEY_BYPASS_UNTIL = "bypass_until_time";
    public static final String PREFS_STATS = "VoidStatsPrefs";

    public VoidNativeModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
    }

    @Override
    public String getName() {
        return "VoidNativeModule";
    }

    /* ---------------------------------------------------------------------- */
    /* Sync Settings to Native Shared Preferences                             */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void syncProtectedApps(ReadableArray appsArray) {
        try {
            Set<String> set = new HashSet<>();
            if (appsArray != null) {
                for (int i = 0; i < appsArray.size(); i++) {
                    String pkg = appsArray.getString(i);
                    if (pkg != null && !pkg.trim().isEmpty()) {
                        set.add(pkg.trim());
                    }
                }
            }
            VoidAccessibilityService.setProtectedApps(reactContext, set);

            // Auto-initialize fallback service
            Intent serviceIntent = new Intent(reactContext, VoidForegroundService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactContext.startForegroundService(serviceIntent);
            } else {
                reactContext.startService(serviceIntent);
            }
        } catch (Exception e) {
            // Fail safely
        }
    }

    @ReactMethod
    public void syncDetoxEnabled(boolean enabled) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            prefs.edit().putBoolean(KEY_DETOX_ENABLED, enabled).apply();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void syncStrictMode(boolean enabled) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            prefs.edit().putBoolean(KEY_STRICT_MODE, enabled).apply();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void syncFocusSchedule(ReadableMap schedule) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();
            if (schedule != null) {
                editor.putBoolean("focus_schedule_enabled", schedule.hasKey("enabled") && schedule.getBoolean("enabled"));
                if (schedule.hasKey("startHour")) editor.putInt("focus_start_hour", schedule.getInt("startHour"));
                if (schedule.hasKey("startMinute")) editor.putInt("focus_start_minute", schedule.getInt("startMinute"));
                if (schedule.hasKey("endHour")) editor.putInt("focus_end_hour", schedule.getInt("endHour"));
                if (schedule.hasKey("endMinute")) editor.putInt("focus_end_minute", schedule.getInt("endMinute"));
                if (schedule.hasKey("sleepEnabled")) editor.putBoolean("sleep_schedule_enabled", schedule.getBoolean("sleepEnabled"));
                if (schedule.hasKey("sleepStartHour")) editor.putInt("sleep_start_hour", schedule.getInt("sleepStartHour"));
                if (schedule.hasKey("sleepStartMinute")) editor.putInt("sleep_start_minute", schedule.getInt("sleepStartMinute"));
                if (schedule.hasKey("sleepEndHour")) editor.putInt("sleep_end_hour", schedule.getInt("sleepEndHour"));
                if (schedule.hasKey("sleepEndMinute")) editor.putInt("sleep_end_minute", schedule.getInt("sleepEndMinute"));
            }
            editor.apply();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void syncAntiScrollSettings(ReadableMap config) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            SharedPreferences.Editor editor = prefs.edit();
            if (config != null) {
                if (config.hasKey("enabled")) editor.putBoolean("anti_scroll_enabled", config.getBoolean("enabled"));
                if (config.hasKey("maxScrollCount")) editor.putInt("anti_scroll_max_count", config.getInt("maxScrollCount"));
                if (config.hasKey("defaultIntention")) editor.putString("anti_scroll_default_intention", config.getString("defaultIntention"));
                if (config.hasKey("sessionDurationEnabled")) editor.putBoolean("session_duration_enabled", config.getBoolean("sessionDurationEnabled"));
                if (config.hasKey("dailyPassLimitEnabled")) editor.putBoolean("daily_pass_limit_enabled", config.getBoolean("dailyPassLimitEnabled"));
                if (config.hasKey("dmPassesPerHour")) editor.putInt("dm_passes_per_hour", config.getInt("dmPassesPerHour"));
                if (config.hasKey("perAppMaxScrolls")) {
                    ReadableMap perApp = config.getMap("perAppMaxScrolls");
                    if (perApp != null) {
                        com.facebook.react.bridge.ReadableMapKeySetIterator it = perApp.keySetIterator();
                        while (it.hasNextKey()) {
                            String pkg = it.nextKey();
                            if (pkg != null && !pkg.isEmpty()) {
                                editor.putInt("anti_scroll_per_app_" + pkg, perApp.getInt(pkg));
                            }
                        }
                    }
                }
            }
            editor.apply();
        } catch (Exception e) {}
    }

    /* ---------------------------------------------------------------------- */
    /* Bypass & Exit Actions                                                  */
    /* ---------------------------------------------------------------------- */

    private static String getBypassKeyForPackage(String packageName) {
        return "bypass_until_" + packageName;
    }

    private void finishAndRemoveCurrentActivity() {
        final Activity currentActivity = getCurrentActivity();
        if (currentActivity != null) {
            currentActivity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            currentActivity.finishAndRemoveTask();
                        } else {
                            currentActivity.finish();
                        }
                        currentActivity.overridePendingTransition(0, 0);
                    } catch (Exception ignored) {}
                }
            });
        }
    }

    @ReactMethod
    public void handleBypassAction(String targetPackageName, double durationMillis) {
        try {
            if (targetPackageName == null || targetPackageName.trim().isEmpty()) {
                return;
            }
            String pkg = targetPackageName.trim();
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_BYPASS, Context.MODE_PRIVATE);
            long duration = (durationMillis > 0) ? (long) durationMillis : (5 * 60 * 1000L);
            long bypassExpiry = System.currentTimeMillis() + duration;
            prefs.edit()
                .putLong(getBypassKeyForPackage(pkg), bypassExpiry)
                .remove(KEY_BYPASS_UNTIL)
                .commit();

            VoidAccessibilityService.onPassGranted(pkg, bypassExpiry);

            Intent launchIntent = reactContext.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                reactContext.startActivity(launchIntent);
            }
            finishAndRemoveCurrentActivity();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void handleBypassActionWithReason(String targetPackageName, double durationMillis, String reason) {
        try {
            if (targetPackageName == null || targetPackageName.trim().isEmpty()) {
                return;
            }
            String pkg = targetPackageName.trim();
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_BYPASS, Context.MODE_PRIVATE);
            long duration = (durationMillis > 0) ? (long) durationMillis : (5 * 60 * 1000L);
            long bypassExpiry = System.currentTimeMillis() + duration;
            prefs.edit()
                .putLong(getBypassKeyForPackage(pkg), bypassExpiry)
                .putString("bypass_reason_" + pkg, reason != null ? reason : "")
                .remove(KEY_BYPASS_UNTIL)
                .commit();

            VoidAccessibilityService.onPassGranted(pkg, bypassExpiry);

            Intent launchIntent = reactContext.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                reactContext.startActivity(launchIntent);
            }
            finishAndRemoveCurrentActivity();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void handleExitToHome() {
        try {
            Intent homeIntent = new Intent(Intent.ACTION_MAIN);
            homeIntent.addCategory(Intent.CATEGORY_HOME);
            homeIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(homeIntent);

            finishAndRemoveCurrentActivity();
        } catch (Exception e) {}
    }

    @ReactMethod
    public void handleExitToHomeWithPackage(String packageName) {
        try {
            if (packageName != null && !packageName.trim().isEmpty()) {
                String pkg = packageName.trim();
                SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_BYPASS, Context.MODE_PRIVATE);
                prefs.edit()
                    .remove(getBypassKeyForPackage(pkg))
                    .remove(KEY_BYPASS_UNTIL)
                    .commit();
                VoidAccessibilityService.onPassCleared(pkg);
            }
        } catch (Exception e) {}
        handleExitToHome();
    }

    /* ---------------------------------------------------------------------- */
    /* System Permissions Checking                                            */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void hasUsageStatsPermission(Promise promise) {
        try {
            AppOpsManager appOps = (AppOpsManager) reactContext.getSystemService(Context.APP_OPS_SERVICE);
            int mode = 0;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.getPackageName());
            } else {
                mode = appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactContext.getPackageName());
            }
            promise.resolve(mode == AppOpsManager.MODE_ALLOWED);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void hasOverlayPermission(Promise promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                promise.resolve(Settings.canDrawOverlays(reactContext));
            } else {
                promise.resolve(true);
            }
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void isAccessibilityServiceEnabled(Promise promise) {
        try {
            String packageName = reactContext.getPackageName();
            boolean isEnabled = false;

            // Method 1: Check enabled accessibility services list via AccessibilityManager
            AccessibilityManager am = (AccessibilityManager) reactContext.getSystemService(Context.ACCESSIBILITY_SERVICE);
            if (am != null) {
                List<AccessibilityServiceInfo> list = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK);
                if (list != null) {
                    for (AccessibilityServiceInfo info : list) {
                        if (info.getId() != null && info.getId().contains(packageName)) {
                            isEnabled = true;
                            break;
                        }
                    }
                }
            }

            // Method 2: Check Secure settings string
            if (!isEnabled) {
                String enabledServices = Settings.Secure.getString(
                    reactContext.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
                );
                if (enabledServices != null && (
                    enabledServices.contains(packageName + "/.VoidAccessibilityService") ||
                    enabledServices.contains(packageName + "/" + VoidAccessibilityService.class.getName()) ||
                    enabledServices.contains("VoidAccessibilityService")
                )) {
                    isEnabled = true;
                }
            }

            promise.resolve(isEnabled);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void hasAccessibilityPermission(Promise promise) {
        isAccessibilityServiceEnabled(promise);
    }

    @ReactMethod
    public void hasNotificationPermission(Promise promise) {
        try {
            NotificationManager nm = (NotificationManager) reactContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                promise.resolve(nm.areNotificationsEnabled());
            } else {
                promise.resolve(true);
            }
        } catch (Exception e) {
            promise.resolve(true);
        }
    }

    /* ---------------------------------------------------------------------- */
    /* System Settings Navigation                                             */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void openAccessibilitySettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
        } catch (Exception e) {}
    }

    @ReactMethod
    public void openUsageStatsSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
        } catch (Exception e) {}
    }

    @ReactMethod
    public void openSystemSettingsPermissions() {
        openUsageStatsSettings();
    }

    @ReactMethod
    public void openOverlaySettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + reactContext.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                reactContext.startActivity(intent);
            }
        } catch (Exception e) {
            openAppDetailsSettings();
        }
    }

    @ReactMethod
    public void openAppDetailsSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + reactContext.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            reactContext.startActivity(intent);
        } catch (Exception e) {}
    }

    /* ---------------------------------------------------------------------- */
    /* Statistics and Reporting                                               */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void getAppOpenCount(String packageName, Promise promise) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_STATS, Context.MODE_PRIVATE);
            int opens = prefs.getInt(packageName + "_opens", 0);
            promise.resolve(opens);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getStatsForApp(String packageName, Promise promise) {
        getAppOpenCount(packageName, promise);
    }

    @ReactMethod
    public void getTotalBlocked(Promise promise) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_STATS, Context.MODE_PRIVATE);
            int total = prefs.getInt("total_prevented_sessions", 0);
            promise.resolve(total);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getTodayAttemptCount(String packageName, Promise promise) {
        try {
            long startOfToday = VoidAccessibilityService.getStartOfTodayMillis();
            int count = VoidAccessibilityService.getAttemptCountSince(reactContext, packageName, startOfToday);
            promise.resolve(count);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getTotalTodayAttemptCount(Promise promise) {
        try {
            long startOfToday = VoidAccessibilityService.getStartOfTodayMillis();
            int total = VoidAccessibilityService.getTotalAttemptCountSince(reactContext, startOfToday);
            promise.resolve(total);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getAttemptCountSince(String packageName, double sinceMs, Promise promise) {
        try {
            long since = Double.isNaN(sinceMs) || sinceMs < 0 ? 0L : (long) sinceMs;
            int count = VoidAccessibilityService.getAttemptCountSince(reactContext, packageName, since);
            promise.resolve(count);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getTotalAttemptCountSince(double sinceMs, Promise promise) {
        try {
            long since = Double.isNaN(sinceMs) || sinceMs < 0 ? 0L : (long) sinceMs;
            int total = VoidAccessibilityService.getTotalAttemptCountSince(reactContext, since);
            promise.resolve(total);
        } catch (Exception e) {
            promise.resolve(0);
        }
    }

    @ReactMethod
    public void getLifetimeAttemptCount(String packageName, Promise promise) {
        getAppOpenCount(packageName, promise);
    }

    @ReactMethod
    public void getLifetimeTotalAttemptCount(Promise promise) {
        getTotalBlocked(promise);
    }

    @ReactMethod
    public void purgeAttemptLogsOlderThan(double beforeMs, Promise promise) {
        try {
            long before = Double.isNaN(beforeMs) || beforeMs < 0 ? 0L : (long) beforeMs;
            boolean ok = VoidAccessibilityService.purgeAttemptLogsOlderThan(reactContext, before);
            promise.resolve(ok);
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void clearPassExpiredFlag(String packageName) {
        try {
            if (packageName != null && !packageName.trim().isEmpty()) {
                VoidAccessibilityService.onClearPassExpired(packageName.trim());
            }
        } catch (Exception e) {}
    }

    /* ---------------------------------------------------------------------- */
    /* Anti-Scroll Functions                                                  */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void enableAntiScroll(String packageName) {
        try {
            if (packageName != null && !packageName.trim().isEmpty()) {
                VoidAccessibilityService.onEnableAntiScroll(packageName.trim());
            }
        } catch (Exception e) {}
    }

    @ReactMethod
    public void resetScrollCount(String packageName) {
        try {
            if (packageName != null && !packageName.trim().isEmpty()) {
                VoidAccessibilityService.onResetScrollCount(packageName.trim());
            }
        } catch (Exception e) {}
    }

    @ReactMethod
    public void setAntiScrollTimer(String packageName, double durationMillis) {
        try {
            if (packageName == null || packageName.trim().isEmpty()) {
                return;
            }
            String pkg = packageName.trim();
            long now = System.currentTimeMillis();
            long duration = (durationMillis > 0) ? (long) durationMillis : (5 * 60 * 1000L);
            long snoozeUntil = now + duration;

            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_BYPASS, Context.MODE_PRIVATE);
            long existingBypass = prefs.getLong(getBypassKeyForPackage(pkg), 0L);
            long updatedBypass = Math.max(existingBypass, snoozeUntil);
            prefs.edit()
                .putLong(getBypassKeyForPackage(pkg), updatedBypass)
                .remove(KEY_BYPASS_UNTIL)
                .commit();

            VoidAccessibilityService.onSetAntiScrollTimer(pkg, snoozeUntil, updatedBypass);

            Intent launchIntent = reactContext.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                reactContext.startActivity(launchIntent);
            }
            finishAndRemoveCurrentActivity();
        } catch (Exception e) {}
    }

    /* ---------------------------------------------------------------------- */
    /* Launchable Apps & Icons                                                */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void getLaunchablePackageNames(Promise promise) {
        try {
            PackageManager pm = reactContext.getPackageManager();
            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> resolveInfos = pm.queryIntentActivities(mainIntent, 0);
            String myPkg = reactContext.getPackageName();
            Set<String> seen = new HashSet<>();
            WritableArray result = Arguments.createArray();

            if (resolveInfos != null) {
                for (ResolveInfo info : resolveInfos) {
                    if (info.activityInfo != null && info.activityInfo.packageName != null) {
                        String pkg = info.activityInfo.packageName;
                        if (!pkg.equals(myPkg) && seen.add(pkg)) {
                            result.pushString(pkg);
                        }
                    }
                }
            }
            promise.resolve(result);
        } catch (Exception e) {
            promise.resolve(Arguments.createArray());
        }
    }

    @ReactMethod
    public void getAppIcon(String packageName, Promise promise) {
        try {
            if (packageName == null || packageName.trim().isEmpty()) {
                promise.resolve(null);
                return;
            }
            PackageManager pm = reactContext.getPackageManager();
            Drawable drawable = pm.getApplicationIcon(packageName);
            int size = 96;
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
            drawable.draw(canvas);
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, baos);
            byte[] bytes = baos.toByteArray();
            String base64 = Base64.encodeToString(bytes, Base64.NO_WRAP);
            promise.resolve(base64);
        } catch (Exception e) {
            promise.resolve(null);
        }
    }

    /* ---------------------------------------------------------------------- */
    /* Diagnostics, Rules & OEM Battery Guidance                              */
    /* ---------------------------------------------------------------------- */

    @ReactMethod
    public void setDiagnosticsEnabled(boolean enabled) {
        try {
            SharedPreferences prefs = reactContext.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            prefs.edit().putBoolean("diagnostics_enabled", enabled).apply();
            VoidAccessibilityService.setDiagnosticsEnabled(enabled);
        } catch (Exception ignored) {}
    }

    @ReactMethod
    public void getDiagnosticsJson(Promise promise) {
        try {
            promise.resolve(VoidAccessibilityService.getDiagnosticsJson());
        } catch (Exception e) {
            promise.resolve("[]");
        }
    }

    @ReactMethod
    public void updateSurfaceRulesJson(String json, Promise promise) {
        try {
            promise.resolve(VoidAccessibilityService.updateSurfaceRulesJson(json));
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void isIgnoringBatteryOptimizations(Promise promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                android.os.PowerManager pm = (android.os.PowerManager) reactContext.getSystemService(Context.POWER_SERVICE);
                promise.resolve(pm != null && pm.isIgnoringBatteryOptimizations(reactContext.getPackageName()));
            } else {
                promise.resolve(true);
            }
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void openBatteryOptimizationSettings(Promise promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (intent.resolveActivity(reactContext.getPackageManager()) != null) {
                    reactContext.startActivity(intent);
                    promise.resolve(true);
                    return;
                }
            }
            openAppDetailsSettings();
            promise.resolve(true);
        } catch (Exception e) {
            openAppDetailsSettings();
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void openOemAutostartSettings(Promise promise) {
        try {
            Intent[] candidates = new Intent[]{
                new Intent().setComponent(new android.content.ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
                new Intent().setComponent(new android.content.ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")),
                new Intent().setComponent(new android.content.ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
                new Intent().setComponent(new android.content.ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
                new Intent().setComponent(new android.content.ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"))
            };
            PackageManager pm = reactContext.getPackageManager();
            for (Intent candidate : candidates) {
                candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (candidate.resolveActivity(pm) != null) {
                    reactContext.startActivity(candidate);
                    promise.resolve(true);
                    return;
                }
            }
            openBatteryOptimizationSettings(promise);
        } catch (Exception e) {
            openAppDetailsSettings();
            promise.resolve(false);
        }
    }
}
