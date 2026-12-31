import { NativeModules, Platform } from 'react-native';
import { getPlayfulReminderQuestion } from './antiScrollReminder';

const { VoidIOSModule } = NativeModules;

export function computeIOSAntiScrollSeconds(
  durationMinutes: number,
  isMessageSomeone = false,
): number {
  if (isMessageSomeone) {
    return 60;
  }
  const safeMinutes =
    typeof durationMinutes === 'number' && Number.isFinite(durationMinutes) && durationMinutes > 0
      ? durationMinutes
      : 3;
  return Math.max(60, Math.round(safeMinutes * 60));
}

export async function startIOSAntiScrollCountdown(
  appId: string,
  appName: string,
  durationMinutes: number,
  intention?: string,
  isMessageSomeone = false,
): Promise<boolean> {
  if (Platform.OS !== 'ios' || !appId) return false;
  try {
    if (typeof VoidIOSModule?.hasNotificationPermission === 'function') {
      const hasPerm = await VoidIOSModule.hasNotificationPermission();
      if (!hasPerm && typeof VoidIOSModule?.requestNotificationPermission === 'function') {
        await VoidIOSModule.requestNotificationPermission();
      }
    }

    const seconds = computeIOSAntiScrollSeconds(durationMinutes, isMessageSomeone);
    const message = getPlayfulReminderQuestion(intention);

    if (typeof VoidIOSModule?.scheduleAntiScrollCountdown === 'function') {
      const scheduled = await VoidIOSModule.scheduleAntiScrollCountdown(
        appId,
        appName || 'App',
        seconds,
        intention || '',
        message,
      );
      return scheduled === true;
    }
    return false;
  } catch (error) {
    console.warn('Failed to start iOS anti-scroll countdown:', error);
    return false;
  }
}

export async function stopIOSAntiScrollCountdown(appId: string): Promise<void> {
  if (Platform.OS !== 'ios' || !appId) return;
  try {
    if (typeof VoidIOSModule?.cancelAntiScrollCountdown === 'function') {
      await VoidIOSModule.cancelAntiScrollCountdown(appId);
    }
  } catch {}
}

export async function isIOSAntiScrollExpired(appId: string): Promise<boolean> {
  if (Platform.OS !== 'ios' || !appId) return false;
  try {
    if (typeof VoidIOSModule?.isAntiScrollExpired === 'function') {
      return (await VoidIOSModule.isAntiScrollExpired(appId)) === true;
    }
    return false;
  } catch {
    return false;
  }
}
