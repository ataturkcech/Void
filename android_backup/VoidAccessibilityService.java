package com.ataturkcech.xvoid;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.view.accessibility.AccessibilityEvent;
import java.util.Set;
import java.util.HashSet;

public class VoidAccessibilityService extends AccessibilityService {

    public static final String PREFS_PROTECTED_APPS = "VoidProtectedApps";
    public static final String KEY_PROTECTED_PACKAGES = "protected_packages";
    public static final String KEY_DETOX_ENABLED = "detox_enabled";
    public static final String KEY_STRICT_MODE = "strict_mode";
    public static final String PREFS_BYPASS = "VoidBypassPrefs";
    public static final String KEY_BYPASS_UNTIL = "bypass_until_time";
    public static final String PREFS_STATS = "VoidStatsPrefs";

    private long lastLaunchTime = 0;
    private String lastInterceptedPkg = "";

    public static void setProtectedApps(Context context, Set<String> packages) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_PROTECTED_APPS, Context.MODE_PRIVATE);
            prefs.edit().putStringSet(KEY_PROTECTED_PACKAGES, new HashSet<>(packages)).commit();
        } catch (Exception e) {}
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        try {
            if (event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;

            CharSequence packageNameChar = event.getPackageName();
            if (packageNameChar == null) return;

            String launchedPackage = packageNameChar.toString();
            String myPackage = getPackageName();

            // Defensive validation: Never intercept Void itself, notifications, or system control frames
            if (launchedPackage.equals(myPackage) ||
                launchedPackage.equals("com.android.systemui") ||
                launchedPackage.equals("android") ||
                launchedPackage.contains("launcher") ||
                launchedPackage.contains("trebuchet")) {
                return;
            }

            // 1. Check if detox mode is enabled overall
            SharedPreferences protectedPrefs = getSharedPreferences(PREFS_PROTECTED_APPS, MODE_PRIVATE);
            boolean detoxEnabled = protectedPrefs.getBoolean(KEY_DETOX_ENABLED, true);
            if (!detoxEnabled) {
                return;
            }

            // 2. Check native preference bypass timer allocation
            SharedPreferences bypassPrefs = getSharedPreferences(PREFS_BYPASS, MODE_PRIVATE);
            long bypassUntil = bypassPrefs.getLong(KEY_BYPASS_UNTIL, 0);
            if (System.currentTimeMillis() < bypassUntil) {
                return; // Active bypass running; do not display detox overlay
            }

            // 3. Load active restricted target app array from shared native space
            Set<String> protectedApps = protectedPrefs.getStringSet(KEY_PROTECTED_PACKAGES, new HashSet<String>());

            if (protectedApps != null && protectedApps.contains(launchedPackage)) {
                long now = System.currentTimeMillis();
                // Debounce rapid repeated events for same package (within 800ms)
                if (launchedPackage.equals(lastInterceptedPkg) && (now - lastLaunchTime < 800)) {
                    return;
                }
                lastInterceptedPkg = launchedPackage;
                lastLaunchTime = now;

                // 4. Immediately log session blocks locally inside persistent context counters
                incrementMetricsData(launchedPackage);

                // 5. Build intent with both deep link URI and extras for instant Expo Router hydration
                String appName = getAppName(launchedPackage);
                String uriString = "void://detox?targetPackageName=" + Uri.encode(launchedPackage)
                    + "&targetAppName=" + Uri.encode(appName)
                    + "&ts=" + now;

                Intent intent = new Intent(this, MainActivity.class);
                intent.setAction(Intent.ACTION_VIEW);
                intent.setData(Uri.parse(uriString));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION);
                intent.putExtra("INTERCEPTED_PACKAGE_NAME", launchedPackage);
                intent.putExtra("INTERCEPTED_APP_NAME", appName);
                startActivity(intent);
            }
        } catch (Throwable t) {
            // Never crash accessibility service
        }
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
        try {
            SharedPreferences statsPrefs = getSharedPreferences(PREFS_STATS, MODE_PRIVATE);
            int currentOpens = statsPrefs.getInt(packageName + "_opens", 0);
            statsPrefs.edit().putInt(packageName + "_opens", currentOpens + 1).apply();

            int totalBlocked = statsPrefs.getInt("total_prevented_sessions", 0);
            statsPrefs.edit().putInt("total_prevented_sessions", totalBlocked + 1).apply();
        } catch (Exception e) {}
    }

    @Override
    public void onInterrupt() {}
}
