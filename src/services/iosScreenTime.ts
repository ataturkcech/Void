import { NativeModules, Platform, Linking } from 'react-native';

const { VoidIOSModule } = NativeModules;

export async function hasScreenTimePermission(): Promise<boolean> {
  if (Platform.OS !== 'ios') return true;
  try {
    const status = await VoidIOSModule?.hasScreenTimePermission();
    return status === true;
  } catch (error) {
    console.error('Error checking iOS Screen Time permission:', error);
    return false;
  }
}

export async function requestScreenTimeAuthorization(): Promise<boolean> {
  if (Platform.OS !== 'ios') return true;
  try {
    const result = await VoidIOSModule?.requestScreenTimeAuthorization();
    return result === true;
  } catch (error) {
    console.error('Error requesting iOS Screen Time authorization:', error);
    return false;
  }
}

export async function openScreenTimeSettings(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await VoidIOSModule?.openScreenTimeSettings();
  } catch (error) {
    console.error('Error opening Screen Time settings:', error);
    try {
      await Linking.openSettings();
    } catch {}
  }
}

export async function openShortcutsApp(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    await VoidIOSModule?.openShortcutsApp();
    return true;
  } catch {
    try {
      const supported = await Linking.canOpenURL('shortcuts://');
      if (supported) {
        await Linking.openURL('shortcuts://');
        return true;
      }
    } catch (e) {
      console.warn('Could not open Shortcuts app:', e);
    }
  }
  return false;
}

export async function syncIOSProtectedApps(appsArray: string[]): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await VoidIOSModule?.syncProtectedApps(appsArray);
  } catch (error) {
    console.error('Error syncing iOS protected apps:', error);
  }
}

export async function syncIOSFocusSchedule(schedule: Record<string, unknown>): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await VoidIOSModule?.syncFocusSchedule(schedule);
  } catch (error) {
    console.error('Error syncing iOS focus schedule:', error);
  }
}

export async function syncIOSAntiScrollSettings(config: Record<string, unknown>): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await VoidIOSModule?.syncAntiScrollSettings(config);
  } catch (error) {
    console.error('Error syncing iOS anti scroll settings:', error);
  }
}

export async function syncIOSDetoxEnabled(enabled: boolean): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await VoidIOSModule?.syncDetoxEnabled(enabled);
  } catch (error) {
    console.error('Error syncing iOS detox enabled:', error);
  }
}

export function getIOSDetoxSetupInstructions(appName?: string): string {
  const target = appName || 'your distracting app';
  return [
    `How to automate mindful pauses for ${target} on iOS:`,
    '1. Open the Apple Shortcuts app on your device.',
    '2. Go to the "Automation" tab at the bottom and tap "+".',
    '3. Choose "App" trigger, select ' + target + ', and check "Is Opened" + "Run Immediately".',
    '4. Add the action "Open App" -> choose "Void" (or Open URL "void://detox").',
    '',
    'Done! Whenever you open ' + target + ', Void will smoothly present your mindful pause.',
  ].join('\n');
}
