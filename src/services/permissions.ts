import { AppState, Platform, Linking } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import { showVoidDialog } from '../store/useDialogStore';
import type { VoidDialogAction } from '../components/ui/VoidDialogModal';
import {
  hasUsageStatsPermission,
  hasOverlayPermission,
  hasAccessibilityPermission,
  hasNotificationPermission,
  openUsageStatsSettings,
  openOverlaySettings,
  openAccessibilitySettings,
  openAppDetailsSettings,
} from './nativePermissions';
import {
  getAccessibilityPlatformState,
  getAccessibilitySetupMessage,
} from './accessibilityPlatform';

interface PermissionState {
  usageStats: boolean;
  overlay: boolean;
  accessibility: boolean;
  notifications: boolean;
}

let isShowingPermissionPrompt = false;

export async function checkAllPermissions(): Promise<PermissionState> {
  try {
    const [usageStats, overlay, accessibility, notifications] = await Promise.all([
      hasUsageStatsPermission(),
      hasOverlayPermission(),
      hasAccessibilityPermission(),
      hasNotificationPermission(),
    ]);
    return { usageStats, overlay, accessibility, notifications };
  } catch (e) {
    console.error('Error checking permissions:', e);
    return { usageStats: false, overlay: false, accessibility: false, notifications: false };
  }
}

export async function openAppSettings(): Promise<void> {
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
    await openAppDetailsSettings();
  } catch (e) {
    console.error('Error opening app settings:', e);
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS,
        { data: `package:com.voiddetox.app` }
      );
    } catch (e2) {
      console.error('Error opening Linking settings:', e2);
      try {
        await Linking.openSettings();
      } catch (e3) {}
    }
  }
}

export async function openUsageStatsSettingsDirect(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await openUsageStatsSettings();
  } catch (e) {
    console.error('Error opening usage stats settings:', e);
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.USAGE_ACCESS_SETTINGS
      );
    } catch (e2) {
      console.error('Fallback failed:', e2);
      await openAppSettings();
    }
  }
}

export async function openAccessibilitySettingsDirect(): Promise<void> {
  const platformState = getAccessibilityPlatformState();
  if (!platformState.interceptionSupported) {
    await new Promise<void>((resolve) => {
      showVoidDialog({
        title: 'Accessibility unavailable',
        body: getAccessibilitySetupMessage(),
        actions: [{ label: 'OK', tone: 'primary', onPress: () => resolve() }],
        onDismiss: () => resolve(),
      });
    });
    return;
  }

  await new Promise<void>((resolve) => {
    const actions: VoidDialogAction[] = [
      {
        label: 'Go to Settings',
        tone: 'primary',
        onPress: async () => {
          try {
            await openAccessibilitySettings();
          } catch (e) {
            console.error('Error opening accessibility settings:', e);
            try {
              await IntentLauncher.startActivityAsync(
                IntentLauncher.ActivityAction.ACCESSIBILITY_SETTINGS
              );
            } catch (e2) {
              console.error('Fallback failed:', e2);
              await openAppSettings();
            }
          } finally {
            resolve();
          }
        },
      },
    ];

    if (platformState.requiresRestrictedSettingsBypass) {
      actions.push({
        label: 'Open App Info',
        tone: 'secondary',
        onPress: async () => {
          try {
            await openAppSettings();
          } finally {
            resolve();
          }
        },
      });
    }

    actions.push({
      label: 'Cancel',
      tone: 'cancel',
      onPress: () => resolve(),
    });

    showVoidDialog({
      title: `Turn on ${platformState.accessibilityServiceName}`,
      body: getAccessibilitySetupMessage(),
      actions,
      onDismiss: () => resolve(),
    });
  });
}

export async function openOverlaySettingsDirect(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await openOverlaySettings();
  } catch (e) {
    console.error('Error opening overlay settings:', e);
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.MANAGE_OVERLAY_PERMISSION,
        { data: `package:com.voiddetox.app` }
      );
    } catch (e2) {
      console.error('Fallback failed:', e2);
      await openAppSettings();
    }
  }
}

export type PermissionKey = 'usageStats' | 'accessibility' | 'overlay';

export async function requestPermissionSingle(
  permission: PermissionKey
): Promise<void> {
  const config: Record<PermissionKey, {
    title: string;
    message: string;
    action: () => Promise<void>;
  }> = {
    usageStats: {
      title: 'Usage Access',
      message: 'Void needs to see which app is actually in the foreground so it never blocks you while texting, sharing, or using in-app features.\n\nThis is processed 100% on device — nothing is uploaded.',
      action: openUsageStatsSettingsDirect,
    },
    accessibility: {
      title: 'Accessibility',
      message: getAccessibilitySetupMessage(),
      action: openAccessibilitySettingsDirect,
    },
    overlay: {
      title: 'Display Over Other Apps',
      message: 'To show the mindful pause on top of a distracting app, Void needs permission to display over other apps.',
      action: openOverlaySettingsDirect,
    },
  };

  const cfg = config[permission];

  await new Promise<void>((resolve) => {
    showVoidDialog({
      title: cfg.title,
      body: cfg.message,
      actions: [
        {
          label: 'Not now',
          tone: 'cancel',
          onPress: () => resolve(),
        },
        {
          label: 'Go to Settings',
          tone: 'primary',
          onPress: async () => {
            try {
              await cfg.action();
            } finally {
              resolve();
            }
          },
        },
      ],
      onDismiss: () => resolve(),
    });
  });
}

export async function requestMissingPermissions(
  onPermissionRequested?: (perm: PermissionKey) => void
): Promise<void> {
  if (isShowingPermissionPrompt) return;
  isShowingPermissionPrompt = true;

  try {
    const perms1 = await checkAllPermissions();
    if (!perms1.usageStats) {
      onPermissionRequested?.('usageStats');
      await requestPermissionSingle('usageStats');
    }

    const perms2 = await checkAllPermissions();
    if (!perms2.accessibility) {
      onPermissionRequested?.('accessibility');
      await requestPermissionSingle('accessibility');
    }

    const perms3 = await checkAllPermissions();
    if (!perms3.overlay) {
      onPermissionRequested?.('overlay');
      await requestPermissionSingle('overlay');
    }
  } finally {
    isShowingPermissionPrompt = false;
  }
}

export function setupAppStateListener(
  onPermissionsUpdated?: (perms: PermissionState) => void
): () => void {
  let previousAppState = AppState.currentState;

  const subscription = AppState.addEventListener('change', async (nextAppState) => {
    if (previousAppState.match(/inactive|background/) && nextAppState === 'active') {
      try {
        const perms = await checkAllPermissions();
        if (onPermissionsUpdated) onPermissionsUpdated(perms);
        isShowingPermissionPrompt = false;
      } catch (e) {
        console.error('App state listener error:', e);
      }
    }
    previousAppState = nextAppState;
  });

  return () => {
    try {
      subscription.remove();
    } catch (e) {
      console.error('Error removing subscription:', e);
    }
  };
}

export function getMissingPermissions(perms: PermissionState): PermissionKey[] {
  const missing: PermissionKey[] = [];
  if (!perms.usageStats) missing.push('usageStats');
  if (!perms.accessibility) missing.push('accessibility');
  if (!perms.overlay) missing.push('overlay');
  return missing;
}

export function getPermissionProgress(perms: PermissionState): number {
  let count = 0;
  if (perms.usageStats) count++;
  if (perms.accessibility) count++;
  if (perms.overlay) count++;
  return count / 3;
}
