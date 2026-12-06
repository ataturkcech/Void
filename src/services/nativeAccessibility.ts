import { NativeModules, Platform } from 'react-native';
import { syncProtectedApps, openAccessibilitySettings, isAccessibilityServiceEnabled } from './nativeVoid';

const { NativeAccessibility } = NativeModules;

export async function isAccessibilityServiceEnabledOld(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return await NativeAccessibility?.isAccessibilityServiceEnabled() ?? false;
  } catch (error) {
    console.error('Error checking accessibility service:', error);
    return false;
  }
}

export async function openAccessibilitySettingsOld(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return await NativeAccessibility?.openAccessibilitySettings() ?? false;
  } catch (error) {
    console.error('Error opening accessibility settings:', error);
    return false;
  }
}

export async function setProtectedApps(packageNames: string[]): Promise<boolean> {
  try {
    await syncProtectedApps(packageNames);
    return true;
  } catch (error) {
    console.error('Error setting protected apps:', error);
    return false;
  }
}
