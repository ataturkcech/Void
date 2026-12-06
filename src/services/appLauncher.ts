import { Platform, Linking } from 'react-native';
import { canLaunchApp, openApp } from './nativeAppLauncher';

export const IOS_APP_SCHEMES: Record<string, string> = {
  // Instagram
  'com.instagram.android': 'instagram://',
  'com.burbn.instagram': 'instagram://',
  'com.bity.Instagram': 'instagram://',
  'instagram': 'instagram://',

  // TikTok
  'com.zhiliaoapp.musically': 'snssdk1233://',
  'com.ss.android.ugc.trill': 'snssdk1233://',
  'tiktok': 'snssdk1233://',

  // YouTube
  'com.google.android.youtube': 'youtube://',
  'com.google.ios.youtube': 'youtube://',
  'youtube': 'youtube://',

  // Twitter / X
  'com.twitter.android': 'twitter://',
  'com.atebits.Tweetie2': 'twitter://',
  'twitter': 'twitter://',
  'x': 'twitter://',

  // Facebook
  'com.facebook.katana': 'fb://',
  'com.facebook.Facebook': 'fb://',
  'facebook': 'fb://',
  'fb': 'fb://',

  // Snapchat
  'com.snapchat.android': 'snapchat://',
  'com.toyopagroup.picaboo': 'snapchat://',
  'snapchat': 'snapchat://',

  // Reddit
  'com.reddit.frontpage': 'reddit://',
  'com.reddit.Reddit': 'reddit://',
  'reddit': 'reddit://',

  // WhatsApp
  'com.whatsapp': 'whatsapp://',
  'net.whatsapp.WhatsApp': 'whatsapp://',
  'whatsapp': 'whatsapp://',

  // Spotify
  'com.spotify.music': 'spotify://',
  'com.spotify.client': 'spotify://',
  'spotify': 'spotify://',

  // Pinterest
  'com.pinterest': 'pinterest://',
  'com.pinterest.pinterest': 'pinterest://',
  'pinterest': 'pinterest://',

  // Discord
  'com.discord': 'discord://',
  'com.hammerandchisel.discord': 'discord://',
  'discord': 'discord://',

  // Threads
  'com.burbn.barcelona': 'barcelona://',
  'com.threads.net': 'barcelona://',
  'com.burbn.threads': 'barcelona://',
  'threads': 'barcelona://',

  // Netflix
  'com.netflix.mediaclient': 'nflx://',
  'com.netflix.Netflix': 'nflx://',
  'netflix': 'nflx://',

  // Safari & Chrome
  'com.apple.mobilesafari': 'http://',
  'safari': 'http://',
  'com.google.chrome.ios': 'googlechrome://',
  'com.android.chrome': 'googlechrome://',
  'chrome': 'googlechrome://',

  // Telegram
  'org.telegram.messenger': 'tg://',
  'ph.telegra.Telegraph': 'tg://',
  'telegram': 'tg://',

  // LinkedIn
  'com.linkedin.android': 'linkedin://',
  'com.linkedin.LinkedIn': 'linkedin://',
  'linkedin': 'linkedin://',

  // Twitch
  'tv.twitch.android.app': 'twitch://',
  'tv.twitch': 'twitch://',
  'twitch': 'twitch://',

  // Apple Shortcuts
  'shortcuts': 'shortcuts://',
  'com.apple.shortcuts': 'shortcuts://',
};

export function getIOSSchemeForApp(targetPackageName: string): string | null {
  if (!targetPackageName) return null;
  const direct = IOS_APP_SCHEMES[targetPackageName];
  if (direct) return direct;

  const lower = targetPackageName.toLowerCase();
  const lowerDirect = IOS_APP_SCHEMES[lower];
  if (lowerDirect) return lowerDirect;

  // Search by segment / keyword
  for (const [key, scheme] of Object.entries(IOS_APP_SCHEMES)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
      return scheme;
    }
  }

  // Fallback custom scheme
  const lastSegment = targetPackageName.split('.').pop();
  if (lastSegment && lastSegment.length > 2) {
    return `${lastSegment.toLowerCase()}://`;
  }
  return null;
}

export async function canOpenApp(targetPackageName: string): Promise<boolean> {
  if (Platform.OS === 'android') {
    return canLaunchApp(targetPackageName);
  }
  if (Platform.OS === 'ios') {
    const scheme = getIOSSchemeForApp(targetPackageName);
    if (scheme) {
      try {
        return await Linking.canOpenURL(scheme);
      } catch {
        return true;
      }
    }
    return true;
  }
  return false;
}

export async function openExternalApp(targetPackageName: string): Promise<boolean> {
  if (Platform.OS === 'android') {
    return openApp(targetPackageName);
  }
  if (Platform.OS === 'ios') {
    const scheme = getIOSSchemeForApp(targetPackageName);
    if (scheme) {
      try {
        await Linking.openURL(scheme);
        return true;
      } catch (e) {
        console.warn('Could not open iOS app scheme:', scheme, e);
      }
    }
    // Final fallback: try direct scheme with name
    try {
      const fallbackScheme = `${targetPackageName.split('.').pop()?.toLowerCase()}://`;
      await Linking.openURL(fallbackScheme);
      return true;
    } catch {}
    return false;
  }
  return false;
}
