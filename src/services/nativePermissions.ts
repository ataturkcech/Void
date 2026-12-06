import { NativeModules, Platform, Linking } from 'react-native';

const VoidNativeModule: any = new Proxy({}, {
  get: (_, prop) => {
    try {
      return NativeModules?.VoidNativeModule?.[prop];
    } catch {
      return undefined;
    }
  },
});

const getVoidNativeModule = () => VoidNativeModule;

export async function hasUsageStatsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.hasUsageStatsPermission === 'function') {
      const result = await mod.hasUsageStatsPermission();
      return result === true;
    }
    return false;
  } catch (e) {
    console.error('Error checking usage stats permission:', e);
    return false;
  }
}

export async function hasOverlayPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.hasOverlayPermission === 'function') {
      const result = await mod.hasOverlayPermission();
      return result === true;
    }
    return false;
  } catch (e) {
    console.error('Error checking overlay permission:', e);
    return false;
  }
}

export async function hasAccessibilityPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.isAccessibilityServiceEnabled === 'function') {
      const result = await mod.isAccessibilityServiceEnabled();
      return result === true;
    }
    if (typeof mod?.hasAccessibilityPermission === 'function') {
      const result = await mod.hasAccessibilityPermission();
      return result === true;
    }
    return false;
  } catch (e) {
    console.error('Error checking accessibility permission:', e);
    return false;
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.hasNotificationPermission === 'function') {
      const result = await mod.hasNotificationPermission();
      return result === true;
    }
    return true;
  } catch (e) {
    console.error('Error checking notification permission:', e);
    return true;
  }
}

export async function openAccessibilitySettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.openAccessibilitySettings === 'function') {
      await mod.openAccessibilitySettings();
    } else {
      await Linking.openSettings();
    }
  } catch (e) {
    console.error('Error opening accessibility settings:', e);
  }
}

export async function openUsageStatsSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.openUsageStatsSettings === 'function') {
      await mod.openUsageStatsSettings();
    } else if (typeof mod?.openSystemSettingsPermissions === 'function') {
      await mod.openSystemSettingsPermissions();
    } else {
      await Linking.openSettings();
    }
  } catch (e) {
    console.error('Error opening usage stats settings:', e);
  }
}

export async function openOverlaySettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.openOverlaySettings === 'function') {
      await mod.openOverlaySettings();
    } else {
      await Linking.openSettings();
    }
  } catch (e) {
    console.error('Error opening overlay settings:', e);
  }
}

export async function openAppDetailsSettings(): Promise<void> {
  if (Platform.OS === 'ios') {
    try {
      await Linking.openSettings();
      return;
    } catch (e) {
      console.error('Error opening iOS settings:', e);
      return;
    }
  }
  if (Platform.OS !== 'android') return;
  try {
    const mod = getVoidNativeModule();
    if (typeof mod?.openAppDetailsSettings === 'function') {
      await mod.openAppDetailsSettings();
    } else {
      await Linking.openSettings();
    }
  } catch (e) {
    console.error('Error opening app details settings:', e);
  }
}
