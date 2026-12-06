import { NativeModules, Platform } from 'react-native';

const { NativeAppLauncher } = NativeModules;

export async function canLaunchApp(targetPackageName: string): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return await NativeAppLauncher?.canLaunchApp(targetPackageName) ?? false;
  } catch (error) {
    console.error('Error checking launch capability:', error);
    return false;
  }
}

export async function openApp(targetPackageName: string): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return await NativeAppLauncher?.openApp(targetPackageName) ?? false;
  } catch (error) {
    console.error('Error opening app:', error);
    return false;
  }
}
