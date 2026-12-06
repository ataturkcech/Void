import { Platform } from 'react-native';

export type AccessibilityPlatformState = {
  platform: 'android' | 'ios' | 'other';
  interceptionSupported: boolean;
  requiresRestrictedSettingsBypass: boolean;
  accessibilityServiceName: string;
  unsupportedReason?: string;
};

export function getAccessibilityPlatformState(): AccessibilityPlatformState {
  if (Platform.OS === 'android') {
    const version = typeof Platform.Version === 'number'
      ? Platform.Version
      : Number.parseInt(String(Platform.Version), 10);

    return {
      platform: 'android',
      interceptionSupported: true,
      requiresRestrictedSettingsBypass: Number.isFinite(version) && version >= 33,
      accessibilityServiceName: 'Void Detox Engine',
    };
  }

  if (Platform.OS === 'ios') {
    return {
      platform: 'ios',
      interceptionSupported: false,
      requiresRestrictedSettingsBypass: false,
      accessibilityServiceName: 'Void Detox System',
      unsupportedReason:
        'On iOS, Void uses Apple Shortcuts Personal Automation and Screen Time to trigger mindful pauses. Use the iOS Shortcuts Guide to configure your apps.',
    };
  }

  return {
    platform: 'other',
    interceptionSupported: false,
    requiresRestrictedSettingsBypass: false,
    accessibilityServiceName: 'Void App Interceptor',
    unsupportedReason: 'App interception is supported on Android and iOS.',
  };
}

export function getAccessibilitySetupMessage(): string {
  const platformState = getAccessibilityPlatformState();

  if (!platformState.interceptionSupported) {
    return platformState.unsupportedReason ?? 'Accessibility interception is unavailable on this platform.';
  }

  const parts = [
    `1. Tap "Downloaded apps" (or "Installed apps / Yüklü uygulamalar").`,
    `2. Select "${platformState.accessibilityServiceName}" and turn the switch ON.`,
  ];

  if (platformState.requiresRestrictedSettingsBypass) {
    parts.push(
      "Note: If Android shows 'Restricted setting' ('Kısıtlanan ayar'), tap 'Open App Info' below, tap the top-right 3-dot menu, select 'Allow restricted settings', and then turn on the service."
    );
  }

  parts.push(
    'Nothing is read, stored, or uploaded. Void only detects when a protected app is opening to display the mindful pause.'
  );

  return parts.join('\n\n');
}
