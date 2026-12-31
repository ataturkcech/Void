import { NativeModules, Platform } from 'react-native';
import {
  syncIOSProtectedApps,
  syncIOSFocusSchedule,
  syncIOSAntiScrollSettings,
  syncIOSDetoxEnabled,
} from './iosScreenTime';
import type { FocusSchedule } from '../types/void';

const VoidNativeModule: any = new Proxy({}, {
  get: (_, prop) => {
    try {
      return NativeModules?.VoidNativeModule?.[prop];
    } catch {
      return undefined;
    }
  },
});

const VoidIOSModule: any = new Proxy({}, {
  get: (_, prop) => {
    try {
      return NativeModules?.VoidIOSModule?.[prop];
    } catch {
      return undefined;
    }
  },
});

function getStoreFallbackState() {
  try {
    const { useVoidStore } = require('../store/useVoidStore');
    return useVoidStore?.getState?.() ?? null;
  } catch {
    return null;
  }
}

export async function syncProtectedApps(appsArray: string[]): Promise<void> {
  try {
    const safeApps = Array.isArray(appsArray) ? appsArray.filter((a): a is string => typeof a === 'string') : [];
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.syncProtectedApps === 'function') {
        await VoidNativeModule.syncProtectedApps(safeApps);
      }
    } else if (Platform.OS === 'ios') {
      await syncIOSProtectedApps(safeApps);
    }
  } catch (error) {
    console.error('Error syncing protected apps:', error);
  }
}

export async function syncStrictMode(enabled: boolean): Promise<void> {
  try {
    const safeEnabled = enabled === true;
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.syncStrictMode === 'function') {
        await VoidNativeModule.syncStrictMode(safeEnabled);
      }
    } else if (Platform.OS === 'ios') {
      await VoidIOSModule?.syncStrictMode?.(safeEnabled);
    }
  } catch (error) {
    console.error('Error syncing strict mode:', error);
  }
}

export async function syncFocusSchedule(schedule: FocusSchedule): Promise<void> {
  try {
    if (!schedule) return;
    const payload = {
      enabled: !!schedule.enabled,
      startHour: typeof schedule.startHour === 'number' ? schedule.startHour : 9,
      startMinute: typeof schedule.startMinute === 'number' ? schedule.startMinute : 0,
      endHour: typeof schedule.endHour === 'number' ? schedule.endHour : 17,
      endMinute: typeof schedule.endMinute === 'number' ? schedule.endMinute : 0,
      appIds: Array.isArray(schedule.appIds) ? schedule.appIds.filter((id): id is string => typeof id === 'string') : [],
      days: Array.isArray(schedule.days) ? schedule.days : [1, 2, 3, 4, 5],
      sleepEnabled: !!schedule.sleepEnabled,
      sleepStartHour: typeof schedule.sleepStartHour === 'number' ? schedule.sleepStartHour : 22,
      sleepStartMinute: typeof schedule.sleepStartMinute === 'number' ? schedule.sleepStartMinute : 0,
      sleepEndHour: typeof schedule.sleepEndHour === 'number' ? schedule.sleepEndHour : 7,
      sleepEndMinute: typeof schedule.sleepEndMinute === 'number' ? schedule.sleepEndMinute : 0,
    };
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.syncFocusSchedule === 'function') {
        await VoidNativeModule.syncFocusSchedule(payload);
      }
    } else if (Platform.OS === 'ios') {
      await syncIOSFocusSchedule(payload);
    }
  } catch (error) {
    console.error('Error syncing focus schedule:', error);
  }
}

export async function syncAntiScrollSettings(config: {
  enabled?: boolean;
  maxScrollCount?: number;
  defaultIntention?: string;
  sessionDurationEnabled?: boolean;
  dailyPassLimitEnabled?: boolean;
  dmPassesPerHour?: number;
  perAppMaxScrolls?: Record<string, number>;
}): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.syncAntiScrollSettings === 'function') {
        await VoidNativeModule.syncAntiScrollSettings(config);
      }
    } else if (Platform.OS === 'ios') {
      await syncIOSAntiScrollSettings(config);
    }
  } catch (error) {
    console.error('Error syncing anti scroll settings:', error);
  }
}

export async function syncDetoxEnabled(enabled: boolean): Promise<void> {
  try {
    const safeEnabled = enabled === true;
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.syncDetoxEnabled === 'function') {
        await VoidNativeModule.syncDetoxEnabled(safeEnabled);
      }
    } else if (Platform.OS === 'ios') {
      await syncIOSDetoxEnabled(safeEnabled);
    }
  } catch (error) {
    console.error('Error syncing detox enabled:', error);
  }
}

export async function enableAntiScroll(packageName: string): Promise<void> {
  try {
    if (Platform.OS === 'android' && packageName) {
      if (typeof VoidNativeModule?.enableAntiScroll === 'function') {
        await VoidNativeModule.enableAntiScroll(packageName);
      }
    }
  } catch (error) {
    console.error('Error enabling anti scroll:', error);
  }
}

export async function resetScrollCount(packageName: string): Promise<void> {
  try {
    if (Platform.OS === 'android' && packageName) {
      if (typeof VoidNativeModule?.resetScrollCount === 'function') {
        await VoidNativeModule.resetScrollCount(packageName);
      }
    }
  } catch (error) {
    console.error('Error resetting scroll count:', error);
  }
}

export async function setAntiScrollTimer(
  targetPackageName: string,
  durationMinutes: number = 5,
): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof targetPackageName !== 'string' || !targetPackageName) return;
    const safeMinutes = typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) ? durationMinutes : 5;
    const durationMillis = safeMinutes * 60 * 1000;
    if (typeof VoidNativeModule?.setAntiScrollTimer === 'function') {
      await VoidNativeModule.setAntiScrollTimer(targetPackageName, durationMillis);
    }
  } catch (error) {
    console.error('Error setting anti-scroll timer:', error);
  }
}

export async function handleBypassAction(
  targetPackageName: string,
  durationMinutes: number = 10,
  reason?: string,
  options?: { nonBlocking?: boolean; extendMinutes?: number },
): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof targetPackageName !== 'string' || !targetPackageName) return;
    const safeMinutes = typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) ? durationMinutes : 10;
    const durationMillis = safeMinutes * 60 * 1000;
    if (
      options?.nonBlocking &&
      typeof VoidNativeModule?.handleNonBlockingBypassAction === 'function'
    ) {
      const safeExtendMinutes =
        typeof options.extendMinutes === 'number' &&
        Number.isFinite(options.extendMinutes) &&
        options.extendMinutes > 0
          ? options.extendMinutes
          : 5;
      const extendMillis = safeExtendMinutes * 60 * 1000;
      await VoidNativeModule.handleNonBlockingBypassAction(
        targetPackageName,
        durationMillis,
        reason ?? '',
        extendMillis,
      );
      return;
    }
    if (reason && typeof VoidNativeModule?.handleBypassActionWithReason === 'function') {
      await VoidNativeModule.handleBypassActionWithReason(targetPackageName, durationMillis, reason);
    } else if (typeof VoidNativeModule?.handleBypassAction === 'function') {
      await VoidNativeModule.handleBypassAction(targetPackageName, durationMillis);
    }
  } catch (error) {
    console.error('Error handling bypass:', error);
  }
}

export async function handleBypassActionWithAntiScrollSnooze(
  targetPackageName: string,
  durationMinutes: number = 5,
): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof targetPackageName !== 'string' || !targetPackageName) return;
    const safeMinutes = typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) ? durationMinutes : 5;
    const durationMillis = safeMinutes * 60 * 1000;
    if (typeof VoidNativeModule?.handleBypassActionWithAntiScrollSnooze === 'function') {
      await VoidNativeModule.handleBypassActionWithAntiScrollSnooze(targetPackageName, durationMillis);
    } else {
      await handleBypassAction(targetPackageName, safeMinutes);
      await setAntiScrollTimer(targetPackageName, safeMinutes);
    }
  } catch (error) {
    console.error('Error handling bypass with anti-scroll snooze:', error);
  }
}

export interface SyncInterventionLaunchParams {
  route: 'detox' | 'pass-expired' | 'anti-scroll';
  targetPackageName: string;
  targetAppName: string;
  isPassExpired: boolean;
  isAntiScroll: boolean;
  scrollCount?: number;
}

export function getSyncInterventionLaunchParams(): SyncInterventionLaunchParams | null {
  if (Platform.OS !== 'android') return null;
  try {
    if (typeof VoidNativeModule?.getCurrentInterventionLaunchParams === 'function') {
      const res = VoidNativeModule.getCurrentInterventionLaunchParams();
      if (res && typeof res.targetPackageName === 'string' && res.targetPackageName.length > 0) {
        return res as SyncInterventionLaunchParams;
      }
    }
  } catch {}
  return null;
}

export function clearCurrentInterventionIntent(): void {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof VoidNativeModule?.clearCurrentInterventionIntent === 'function') {
      VoidNativeModule.clearCurrentInterventionIntent();
    }
  } catch {}
}

export async function handleExitToHome(packageName?: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (packageName && typeof VoidNativeModule?.handleExitToHomeWithPackage === 'function') {
      await VoidNativeModule.handleExitToHomeWithPackage(packageName);
    } else if (typeof VoidNativeModule?.handleExitToHome === 'function') {
      await VoidNativeModule.handleExitToHome();
    }
  } catch (error) {
    console.error('Error exiting to home:', error);
  }
}

export async function openAccessibilitySettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof VoidNativeModule?.openAccessibilitySettings === 'function') {
      await VoidNativeModule.openAccessibilitySettings();
    }
  } catch (error) {
    console.error('Error opening accessibility settings:', error);
  }
}

export async function isAccessibilityServiceEnabled(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (typeof VoidNativeModule?.isAccessibilityServiceEnabled === 'function') {
      return (await VoidNativeModule.isAccessibilityServiceEnabled()) ?? false;
    }
    return false;
  } catch (error) {
    console.error('Error checking accessibility service:', error);
    return false;
  }
}

export async function getStatsForApp(packageName: string): Promise<number> {
  try {
    if (typeof packageName !== 'string' || !packageName) return 0;
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.getStatsForApp === 'function') {
        return (await VoidNativeModule.getStatsForApp(packageName)) ?? 0;
      }
      if (typeof VoidNativeModule?.getAppOpenCount === 'function') {
        return (await VoidNativeModule.getAppOpenCount(packageName)) ?? 0;
      }
    } else if (Platform.OS === 'ios') {
      return (await VoidIOSModule?.getStatsForApp?.(packageName)) ?? 0;
    }
    const store = getStoreFallbackState();
    return store?.statsByApp?.[packageName]?.openAttempts?.length ?? 0;
  } catch (error) {
    console.error('Error getting stats for app:', error);
    return 0;
  }
}

export async function getTotalBlocked(): Promise<number> {
  try {
    if (Platform.OS === 'android') {
      if (typeof VoidNativeModule?.getTotalBlocked === 'function') {
        return (await VoidNativeModule.getTotalBlocked()) ?? 0;
      }
    } else if (Platform.OS === 'ios') {
      return (await VoidIOSModule?.getTotalBlocked?.()) ?? 0;
    }
    const store = getStoreFallbackState();
    return store?.getTotalPrevented?.() ?? 0;
  } catch (error) {
    console.error('Error getting total blocked:', error);
    return 0;
  }
}

export async function getTodayAttemptCount(packageName: string): Promise<number> {
  try {
    if (typeof packageName !== 'string' || !packageName) return 0;
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getTodayAttemptCount === 'function') {
      const nativeCount = await VoidNativeModule.getTodayAttemptCount(packageName);
      if (typeof nativeCount === 'number' && nativeCount > 0) return nativeCount;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const attempts = store.statsByApp?.[packageName]?.openAttempts ?? [];
    return attempts.filter((ts: number) => typeof ts === 'number' && ts >= startOfToday).length;
  } catch (error) {
    console.error('Error getting today attempt count:', error);
    return 0;
  }
}

export async function getTotalTodayAttemptCount(): Promise<number> {
  try {
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getTotalTodayAttemptCount === 'function') {
      const nativeCount = await VoidNativeModule.getTotalTodayAttemptCount();
      if (typeof nativeCount === 'number' && nativeCount > 0) return nativeCount;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let total = 0;
    const allStats = Object.values(store.statsByApp ?? {}) as any[];
    for (const stat of allStats) {
      if (Array.isArray(stat?.openAttempts)) {
        total += stat.openAttempts.filter((ts: number) => typeof ts === 'number' && ts >= startOfToday).length;
      }
    }
    return total;
  } catch (error) {
    console.error('Error getting total today attempt count:', error);
    return 0;
  }
}

export async function getAttemptCountSince(packageName: string, sinceMs: number): Promise<number> {
  try {
    if (typeof packageName !== 'string' || !packageName) return 0;
    const safeSince = typeof sinceMs === 'number' && Number.isFinite(sinceMs) && sinceMs >= 0 ? sinceMs : 0;
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getAttemptCountSince === 'function') {
      const nativeCount = await VoidNativeModule.getAttemptCountSince(packageName, safeSince);
      if (typeof nativeCount === 'number' && nativeCount > 0) return nativeCount;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    const attempts = store.statsByApp?.[packageName]?.openAttempts ?? [];
    return attempts.filter((ts: number) => typeof ts === 'number' && ts >= safeSince).length;
  } catch (error) {
    console.error('Error getting attempt count since:', error);
    return 0;
  }
}

export async function getTotalAttemptCountSince(sinceMs: number): Promise<number> {
  try {
    const safeSince = typeof sinceMs === 'number' && Number.isFinite(sinceMs) && sinceMs >= 0 ? sinceMs : 0;
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getTotalAttemptCountSince === 'function') {
      const nativeCount = await VoidNativeModule.getTotalAttemptCountSince(safeSince);
      if (typeof nativeCount === 'number' && nativeCount > 0) return nativeCount;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    let total = 0;
    const allStats = Object.values(store.statsByApp ?? {}) as any[];
    for (const stat of allStats) {
      if (Array.isArray(stat?.openAttempts)) {
        total += stat.openAttempts.filter((ts: number) => typeof ts === 'number' && ts >= safeSince).length;
      }
    }
    return total;
  } catch (error) {
    console.error('Error getting total attempt count since:', error);
    return 0;
  }
}

export async function getLifetimeAttemptCount(packageName: string): Promise<number> {
  try {
    if (typeof packageName !== 'string' || !packageName) return 0;
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getLifetimeAttemptCount === 'function') {
      const count = await VoidNativeModule.getLifetimeAttemptCount(packageName);
      if (typeof count === 'number' && count > 0) return count;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    const stat = store.statsByApp?.[packageName];
    return stat?.openCount ?? (stat?.openAttempts?.length ?? 0);
  } catch (error) {
    console.error('Error getting lifetime attempt count:', error);
    return 0;
  }
}

export async function getLifetimeTotalAttemptCount(): Promise<number> {
  try {
    if (Platform.OS === 'android' && typeof VoidNativeModule?.getLifetimeTotalAttemptCount === 'function') {
      const count = await VoidNativeModule.getLifetimeTotalAttemptCount();
      if (typeof count === 'number' && count > 0) return count;
    }
    const store = getStoreFallbackState();
    if (!store) return 0;
    let total = 0;
    const allStats = Object.values(store.statsByApp ?? {}) as any[];
    for (const stat of allStats) {
      total += stat?.openCount ?? (stat?.openAttempts?.length ?? 0);
    }
    return total;
  } catch (error) {
    console.error('Error getting lifetime total attempt count:', error);
    return 0;
  }
}

export async function getAttemptCountLast24Hours(packageName: string): Promise<number> {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return getAttemptCountSince(packageName, cutoff);
}

export async function getTotalAttemptCountLast24Hours(): Promise<number> {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return getTotalAttemptCountSince(cutoff);
}

export async function purgeAttemptLogsOlderThan(beforeMs: number): Promise<boolean> {
  try {
    const safeBefore = typeof beforeMs === 'number' && Number.isFinite(beforeMs) && beforeMs >= 0 ? beforeMs : 0;
    if (Platform.OS === 'android' && typeof VoidNativeModule?.purgeAttemptLogsOlderThan === 'function') {
      return (await VoidNativeModule.purgeAttemptLogsOlderThan(safeBefore)) ?? false;
    }
    return false;
  } catch (error) {
    console.error('Error purging attempt logs:', error);
    return false;
  }
}

export async function clearPassExpiredFlag(packageName: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof packageName !== 'string' || !packageName) return;
    if (typeof VoidNativeModule?.clearPassExpiredFlag === 'function') {
      await VoidNativeModule.clearPassExpiredFlag(packageName);
    }
  } catch (error) {
    console.error('Error clearing pass expired flag:', error);
  }
}

export async function setDiagnosticsEnabled(enabled: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (typeof VoidNativeModule?.setDiagnosticsEnabled === 'function') {
      await VoidNativeModule.setDiagnosticsEnabled(enabled);
    }
  } catch {}
}

export async function getDiagnosticsJson(): Promise<string> {
  if (Platform.OS !== 'android') return '[]';
  try {
    if (typeof VoidNativeModule?.getDiagnosticsJson === 'function') {
      return (await VoidNativeModule.getDiagnosticsJson()) ?? '[]';
    }
    return '[]';
  } catch {
    return '[]';
  }
}

export async function isIgnoringBatteryOptimizations(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    if (typeof VoidNativeModule?.isIgnoringBatteryOptimizations === 'function') {
      return (await VoidNativeModule.isIgnoringBatteryOptimizations()) === true;
    }
    return true;
  } catch {
    return true;
  }
}

export async function openBatteryOptimizationSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (typeof VoidNativeModule?.openBatteryOptimizationSettings === 'function') {
      return (await VoidNativeModule.openBatteryOptimizationSettings()) === true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function openOemAutostartSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (typeof VoidNativeModule?.openOemAutostartSettings === 'function') {
      return (await VoidNativeModule.openOemAutostartSettings()) === true;
    }
    return false;
  } catch {
    return false;
  }
}

export type DeviceOemInfo = {
  manufacturer: string;
  brand: string;
  isXiaomi: boolean;
  isSamsung: boolean;
  isOppoFamily: boolean;
  isVivo: boolean;
  isHuawei: boolean;
  hasBackgroundPopupPermission: boolean;
  isIgnoringBatteryOptimizations: boolean;
};

export async function getDeviceOemInfo(): Promise<DeviceOemInfo | null> {
  if (Platform.OS !== 'android') return null;
  try {
    if (typeof VoidNativeModule?.getDeviceOemInfo === 'function') {
      return (await VoidNativeModule.getDeviceOemInfo()) ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function hasBackgroundPopupPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    if (typeof VoidNativeModule?.hasBackgroundPopupPermission === 'function') {
      return (await VoidNativeModule.hasBackgroundPopupPermission()) === true;
    }
    return true;
  } catch {
    return true;
  }
}

export async function openBackgroundPopupSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (typeof VoidNativeModule?.openBackgroundPopupSettings === 'function') {
      return (await VoidNativeModule.openBackgroundPopupSettings()) === true;
    }
    return false;
  } catch {
    return false;
  }
}
