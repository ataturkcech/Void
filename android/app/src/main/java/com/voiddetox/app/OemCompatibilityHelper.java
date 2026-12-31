package com.voiddetox.app;

import android.app.AppOpsManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;

import java.lang.reflect.Method;
import java.util.Locale;

/**
 * Centralizes Android OEM compatibility checks and settings intents
 * (Xiaomi MIUI/HyperOS, Samsung One UI, Oppo/Realme/OnePlus, Vivo, Huawei/Honor)
 * without altering standard Android/Samsung behavior.
 */
public final class OemCompatibilityHelper {

    private static final int MIUI_OP_BACKGROUND_START_ACTIVITY = 10021;

    private OemCompatibilityHelper() {}

    public static String getManufacturerLower() {
        String m = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
        return m.trim().toLowerCase(Locale.ROOT);
    }

    public static String getBrandLower() {
        String b = Build.BRAND == null ? "" : Build.BRAND;
        return b.trim().toLowerCase(Locale.ROOT);
    }

    public static boolean isXiaomi() {
        String m = getManufacturerLower();
        String b = getBrandLower();
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")
                || b.contains("xiaomi") || b.contains("redmi") || b.contains("poco");
    }

    public static boolean isSamsung() {
        return getManufacturerLower().contains("samsung") || getBrandLower().contains("samsung");
    }

    public static boolean isOppoFamily() {
        String m = getManufacturerLower();
        String b = getBrandLower();
        return m.contains("oppo") || m.contains("realme") || m.contains("oneplus")
                || b.contains("oppo") || b.contains("realme") || b.contains("oneplus");
    }

    public static boolean isVivo() {
        String m = getManufacturerLower();
        String b = getBrandLower();
        return m.contains("vivo") || m.contains("iqoo") || b.contains("vivo") || b.contains("iqoo");
    }

    public static boolean isHuawei() {
        String m = getManufacturerLower();
        String b = getBrandLower();
        return m.contains("huawei") || m.contains("honor") || b.contains("huawei") || b.contains("honor");
    }

    public static boolean isIgnoringBatteryOptimizations(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * Xiaomi MIUI/HyperOS enforces a separate AppOp (10021: OP_BACKGROUND_START_ACTIVITY)
     * for "Display pop-up windows while running in the background".
     * On non-Xiaomi devices, returns true.
     */
    public static boolean hasBackgroundPopupPermission(Context context) {
        if (!isXiaomi()) {
            return true;
        }
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) {
                return true;
            }
            Method checkOpNoThrow = AppOpsManager.class.getMethod(
                    "checkOpNoThrow",
                    int.class,
                    int.class,
                    String.class
            );
            Object result = checkOpNoThrow.invoke(
                    appOps,
                    MIUI_OP_BACKGROUND_START_ACTIVITY,
                    Process.myUid(),
                    context.getPackageName()
            );
            if (result instanceof Integer) {
                int mode = (Integer) result;
                // Only treat explicit IGNORED/ERRORED as missing so we never false-positive
                return mode == AppOpsManager.MODE_ALLOWED;
            }
        } catch (Throwable ignored) {
            // If ROM does not expose this AppOp, fall back safely
        }
        return true;
    }

    public static boolean openBackgroundPopupSettings(Context context) {
        if (isXiaomi()) {
            Intent[] miuiIntents = new Intent[]{
                    new Intent("miui.intent.action.APP_PERM_EDITOR")
                            .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
                            .putExtra("extra_pkgname", context.getPackageName()),
                    new Intent("miui.intent.action.APP_PERM_EDITOR")
                            .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.AppPermissionsEditorActivity")
                            .putExtra("extra_pkgname", context.getPackageName()),
                    new Intent("miui.intent.action.APP_PERM_EDITOR")
                            .putExtra("extra_pkgname", context.getPackageName())
            };
            if (tryStartFirstResolvable(context, miuiIntents)) {
                return true;
            }
        }
        return openAppDetailsSettings(context);
    }

    public static boolean openBatteryOptimizationSettings(Context context) {
        if (isXiaomi()) {
            Intent[] miuiBattery = new Intent[]{
                    new Intent().setComponent(new ComponentName(
                            "com.miui.powerkeeper",
                            "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"
                    ))
                            .putExtra("package_name", context.getPackageName())
                            .putExtra("package_label", "Void")
            };
            if (tryStartFirstResolvable(context, miuiBattery)) {
                return true;
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            if (tryStartFirstResolvable(context, new Intent[]{intent})) {
                return true;
            }
        }
        return openAppDetailsSettings(context);
    }

    public static boolean openOemAutostartSettings(Context context) {
        Intent[] candidates;
        if (isXiaomi()) {
            candidates = new Intent[]{
                    new Intent("miui.intent.action.OP_AUTO_START").addCategory(Intent.CATEGORY_DEFAULT),
                    new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
                    new Intent().setComponent(new ComponentName("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"))
                            .putExtra("package_name", context.getPackageName())
            };
        } else if (isSamsung()) {
            candidates = new Intent[]{
                    new Intent().setComponent(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")),
                    new Intent().setComponent(new ComponentName("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"))
            };
        } else if (isOppoFamily()) {
            candidates = new Intent[]{
                    new Intent().setComponent(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
                    new Intent().setComponent(new ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity")),
                    new Intent().setComponent(new ComponentName("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity")),
                    new Intent().setComponent(new ComponentName("com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"))
            };
        } else if (isVivo()) {
            candidates = new Intent[]{
                    new Intent().setComponent(new ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
                    new Intent().setComponent(new ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"))
            };
        } else if (isHuawei()) {
            candidates = new Intent[]{
                    new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity")),
                    new Intent().setComponent(new ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"))
            };
        } else {
            candidates = new Intent[0];
        }

        if (tryStartFirstResolvable(context, candidates)) {
            return true;
        }
        return openBatteryOptimizationSettings(context);
    }

    public static boolean openAppDetailsSettings(Context context) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", context.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static boolean tryStartFirstResolvable(Context context, Intent[] intents) {
        if (intents == null || intents.length == 0) {
            return false;
        }
        PackageManager pm = context.getPackageManager();
        for (Intent candidate : intents) {
            if (candidate == null) continue;
            try {
                candidate.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (candidate.resolveActivity(pm) != null) {
                    context.startActivity(candidate);
                    return true;
                }
            } catch (Throwable ignored) {
            }
        }
        return false;
    }
}
