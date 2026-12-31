import { Platform } from "react-native";
import { InstalledApp, getAppCategory } from "../types/void";
import { hasUsageStatsPermission } from "./nativePermissions";

let cachedApps: InstalledApp[] | null = null;
let cachedAt: number = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;
const iconCache = new Map<string, string | null>();
const iconInFlight = new Map<string, Promise<string | null>>();

export function invalidateInstalledAppsCache(): void {
  cachedApps = null;
  cachedAt = 0;
}

export async function getAppIcon(packageName: string): Promise<string | null> {
  if (!packageName || Platform.OS !== 'android') return null;
  if (iconCache.has(packageName)) {
    return iconCache.get(packageName) ?? null;
  }
  const existing = iconInFlight.get(packageName);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const { NativeModules } = require('react-native');
      const voidNative = NativeModules?.VoidNativeModule;
      if (voidNative?.getAppIcon) {
        const res = await voidNative.getAppIcon(packageName);
        if (typeof res === 'string' && res.length > 0) {
          iconCache.set(packageName, res);
          return res;
        }
      }
    } catch {}

    try {
      const { ExpoAndroidAppList } = require('expo-android-app-list');
      if (ExpoAndroidAppList?.getAppIcon) {
        const res = await ExpoAndroidAppList.getAppIcon(packageName);
        if (typeof res === 'string' && res.length > 0) {
          iconCache.set(packageName, res);
          return res;
        }
      }
    } catch {}

    iconCache.set(packageName, null);
    return null;
  })().finally(() => {
    iconInFlight.delete(packageName);
  });

  iconInFlight.set(packageName, promise);
  return promise;
}

const BLOCKED_KNOWN_NON_USER_PKGS = [
  "com.android.systemui",
  "com.android.settings",
  "com.android.phone",
  "com.android.contacts",
  "com.android.mms",
  "com.android.server.telecom",
  "android",
  "com.google.android.apps.nexuslauncher",
  "com.samsung.android.launcher",
];

const SYS_CORE_PREFIXES = [
  "com.samsung.android.server.",
  "com.sec.android.",
  "com.sec.",
  "com.qualcomm.",
  "com.qti.",
  "org.codeaurora.",
  "android.",
  "com.android.",
  "com.google.android.gms.",
  "com.google.android.gsf.",
  "com.google.android.googlequicksearchbox",
  "com.mediatek.",
  "com.honeywell.",
];

export const KNOWN_APP_NAMES: Record<string, string> = {
  "com.instagram.android": "Instagram",
  "com.facebook.katana": "Facebook",
  "com.whatsapp": "WhatsApp",
  "com.twitter.android": "X (Twitter)",
  "com.zhiliaoapp.musically": "TikTok",
  "com.snapchat.android": "Snapchat",
  "com.google.android.youtube": "YouTube",
  "com.spotify.music": "Spotify",
  "com.netflix.mediaclient": "Netflix",
  "com.reddit.frontpage": "Reddit",
  "org.telegram.messenger": "Telegram",
  "com.discord": "Discord",
  "com.pinterest": "Pinterest",
  "com.linkedin.android": "LinkedIn",
  "com.duolingo": "Duolingo",
  "com.amazon.mShop.android.shopping": "Amazon",
  "com.google.android.apps.photos": "Google Photos",
  "com.google.android.gm": "Gmail",
  "com.google.android.apps.maps": "Google Maps",
  "com.google.android.apps.docs": "Google Drive",
  "com.slack": "Slack",
  "com.microsoft.teams": "Microsoft Teams",
};

const GENERIC_PACKAGE_SEGMENTS = new Set([
  "com",
  "org",
  "io",
  "net",
  "app",
  "android",
  "mobile",
]);

export function prettifyFallbackName(raw: string): string {
  if (!raw) return "App";
  if (KNOWN_APP_NAMES[raw]) return KNOWN_APP_NAMES[raw];
  const segments = raw.split(".").filter(Boolean);
  let base =
    [...segments]
      .reverse()
      .find((segment) => !GENERIC_PACKAGE_SEGMENTS.has(segment.toLowerCase()) && segment.length > 2) ??
    segments[segments.length - 1] ??
    raw;
  base = base.replace(/[^a-zA-Z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  if (!base) return "App";
  if (base === base.toUpperCase()) return base;
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

const IOS_DEFAULT_APPS: InstalledApp[] = [
  {
    packageName: "com.instagram.android",
    appName: "Instagram",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.zhiliaoapp.musically",
    appName: "TikTok",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.google.android.youtube",
    appName: "YouTube",
    isSystemApp: false,
    category: "entertainment",
  },
  {
    packageName: "com.twitter.android",
    appName: "X (Twitter)",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.facebook.katana",
    appName: "Facebook",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.snapchat.android",
    appName: "Snapchat",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.reddit.frontpage",
    appName: "Reddit",
    isSystemApp: false,
    category: "news",
  },
  {
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.spotify.music",
    appName: "Spotify",
    isSystemApp: false,
    category: "entertainment",
  },
  {
    packageName: "com.pinterest",
    appName: "Pinterest",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.discord",
    appName: "Discord",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.burbn.barcelona",
    appName: "Threads",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.netflix.mediaclient",
    appName: "Netflix",
    isSystemApp: false,
    category: "entertainment",
  },
  {
    packageName: "com.apple.mobilesafari",
    appName: "Safari",
    isSystemApp: true,
    category: "productivity",
  },
  {
    packageName: "com.google.chrome.ios",
    appName: "Chrome",
    isSystemApp: false,
    category: "productivity",
  },
  {
    packageName: "org.telegram.messenger",
    appName: "Telegram",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "com.linkedin.android",
    appName: "LinkedIn",
    isSystemApp: false,
    category: "social",
  },
  {
    packageName: "tv.twitch.android.app",
    appName: "Twitch",
    isSystemApp: false,
    category: "entertainment",
  },
];

export const CANONICAL_APP_ALIASES: Record<string, string> = {
  // Instagram
  'com.burbn.instagram': 'com.instagram.android',
  'com.bity.instagram': 'com.instagram.android',
  'instagram': 'com.instagram.android',

  // TikTok
  'tiktok': 'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill': 'com.zhiliaoapp.musically',
  'com.zhiliaoapp.musically': 'com.zhiliaoapp.musically',

  // YouTube
  'com.google.ios.youtube': 'com.google.android.youtube',
  'youtube': 'com.google.android.youtube',

  // Twitter / X
  'com.atebits.tweetie2': 'com.twitter.android',
  'twitter': 'com.twitter.android',
  'x': 'com.twitter.android',

  // Facebook
  'com.facebook.facebook': 'com.facebook.katana',
  'facebook': 'com.facebook.katana',
  'fb': 'com.facebook.katana',

  // Snapchat
  'com.toyopagroup.picaboo': 'com.snapchat.android',
  'snapchat': 'com.snapchat.android',

  // Reddit
  'com.reddit.reddit': 'com.reddit.frontpage',
  'reddit': 'com.reddit.frontpage',

  // WhatsApp
  'net.whatsapp.whatsapp': 'com.whatsapp',
  'whatsapp': 'com.whatsapp',

  // Spotify
  'com.spotify.client': 'com.spotify.music',
  'spotify': 'com.spotify.music',

  // Pinterest
  'com.pinterest.pinterest': 'com.pinterest',
  'pinterest': 'com.pinterest',

  // Discord
  'com.hammerandchisel.discord': 'com.discord',
  'discord': 'com.discord',

  // Threads
  'com.threads.net': 'com.burbn.barcelona',
  'com.burbn.threads': 'com.burbn.barcelona',
  'threads': 'com.burbn.barcelona',

  // Netflix
  'com.netflix.netflix': 'com.netflix.mediaclient',
  'netflix': 'com.netflix.mediaclient',

  // Safari & Chrome
  'safari': 'com.apple.mobilesafari',
  'chrome': 'com.google.chrome.ios',
  'com.android.chrome': 'com.google.chrome.ios',

  // Telegram
  'ph.telegra.telegraph': 'org.telegram.messenger',
  'telegram': 'org.telegram.messenger',

  // LinkedIn
  'com.linkedin.linkedin': 'com.linkedin.android',
  'linkedin': 'com.linkedin.android',

  // Twitch
  'tv.twitch': 'tv.twitch.android.app',
  'twitch': 'tv.twitch.android.app',
};

export function resolveCanonicalAppId(appId: string): string {
  if (!appId) return '';
  const lower = appId.trim().toLowerCase();
  if (CANONICAL_APP_ALIASES[lower]) {
    return CANONICAL_APP_ALIASES[lower];
  }
  return appId.trim();
}

export function isAppMatchingSelected(appId: string, selectedAppIds: string[]): string | null {
  if (!appId || !Array.isArray(selectedAppIds) || selectedAppIds.length === 0) return null;
  if (selectedAppIds.includes(appId)) return appId;

  const canonical = resolveCanonicalAppId(appId);
  if (selectedAppIds.includes(canonical)) return canonical;

  for (const selected of selectedAppIds) {
    if (resolveCanonicalAppId(selected) === canonical) {
      return selected;
    }
    const selLower = selected.toLowerCase();
    const appLower = appId.toLowerCase();
    if (selLower.includes(appLower) || appLower.includes(selLower)) {
      return selected;
    }
  }
  return null;
}

export async function getInstalledApps(forceRefresh: boolean = false): Promise<InstalledApp[]> {
  if (Platform.OS === "ios") {
    return IOS_DEFAULT_APPS.map((app) => ({
      ...app,
      category: getAppCategory(app),
    }));
  }

  if (Platform.OS !== "android") {
    return [];
  }

  const hasUsageAccess = await hasUsageStatsPermission();
  if (!hasUsageAccess) {
    cachedApps = null;
    cachedAt = 0;
    return [];
  }

  const now = Date.now();
  if (!forceRefresh && cachedApps !== null && (now - cachedAt) < CACHE_TTL_MS) {
    return cachedApps;
  }

  let raw: any[] = [];
  try {
    const { NativeModules } = require("react-native");
    const nat = NativeModules?.InstalledAppsNativeModule;
    if (nat) {
      const out = await nat.getInstalledApps();
      if (Array.isArray(out) && out.length > 0) raw = out;
    }
  } catch (e) {
    console.warn("InstalledAppsNativeModule failed, falling back:", e);
  }

  if (raw.length === 0) {
    try {
      const { ExpoAndroidAppList } = require("expo-android-app-list");
      const arr = await ExpoAndroidAppList?.getAll?.();
      if (Array.isArray(arr)) raw = arr;
    } catch (e) {
      console.warn("ExpoAndroidAppList fallback failed:", e);
    }
  }

  if (raw.length === 0) {
    try {
      const RNApps = require("react-native-installed-apps");
      if (RNApps?.getApps) {
        const arr = await new Promise<any[]>((resolve, reject) => {
          RNApps.getApps((err: any, res: any) => (err ? reject(err) : resolve(res)));
        });
        if (Array.isArray(arr)) raw = arr;
      }
    } catch (e) {
      console.warn("react-native-installed-apps fallback failed:", e);
    }
  }

  const normalized: InstalledApp[] = raw
    .map((app) => {
      const packageName = String(
        app?.packageName ?? app?.package_name ?? app?.pkg ?? ""
      ).trim();
      let appName = String(
        app?.appName ?? app?.name ?? app?.label ?? ""
      ).trim();
      if (!appName || /^com[.\s]|^org[.\s]|^io[.\s]/i.test(appName) || /[.\-_]/.test(appName) && appName.length > 30) {
        appName = prettifyFallbackName(packageName);
      }
      const isSystem = Boolean(
        app?.isSystemApp ?? app?.isSystem ?? app?.system ?? false
      );
      const icon = String(app?.icon ?? "").trim();
      const androidCategory = typeof app?.androidCategory === "number" ? app.androidCategory : undefined;
      const baseApp: InstalledApp = {
        packageName,
        appName,
        versionName: String(app?.versionName ?? app?.version_name ?? ""),
        versionCode: Number(app?.versionCode ?? app?.version_code ?? 0) || 0,
        isSystemApp: isSystem,
        androidCategory,
        icon: icon || undefined,
      };
      baseApp.category = getAppCategory(baseApp);
      return baseApp;
    })
    .filter((a) => !!a.packageName);

  const dedupeMap = new Map<string, InstalledApp>();
  for (const a of normalized) {
    if (!dedupeMap.has(a.packageName)) {
      dedupeMap.set(a.packageName, a);
    } else {
      const existing = dedupeMap.get(a.packageName)!;
      if (!existing.icon && a.icon) {
        dedupeMap.set(a.packageName, a);
      }
    }
  }

  const BLOCKED_UTILITY_PKGS = new Set([
    ...BLOCKED_KNOWN_NON_USER_PKGS,
    "com.voiddetox.app",
    "com.android.vending",
    "com.google.android.packageinstaller",
    "com.android.packageinstaller",
    "com.android.documentsui",
    "com.google.android.documentsui",
    "com.android.stk",
  ]);

  let launchableSet: Set<string> | null = null;
  try {
    const { NativeModules } = require("react-native");
    const voidNative = NativeModules?.VoidNativeModule;
    if (voidNative?.getLaunchablePackageNames) {
      const pkgs = await voidNative.getLaunchablePackageNames();
      if (Array.isArray(pkgs) && pkgs.length > 0) {
        launchableSet = new Set(pkgs.map((p: unknown) => String(p).trim()).filter(Boolean));
      }
    }
  } catch {}

  const visible = Array.from(dedupeMap.values()).filter((app) => {
    const p = app.packageName;
    if (!p) return false;
    if (BLOCKED_UTILITY_PKGS.has(p)) return false;
    for (const pref of SYS_CORE_PREFIXES) if (p.startsWith(pref)) return false;
    if (launchableSet !== null) {
      return launchableSet.has(p);
    }
    return !app.isSystemApp || Boolean(KNOWN_APP_NAMES[p]);
  });

  visible.sort((a, b) =>
    (a.appName || "").localeCompare(b.appName || "", undefined, {
      sensitivity: "base",
    })
  );

  cachedApps = visible;
  cachedAt = now;
  return visible;
}

export function getAppInfo(
  packageName: string,
  apps: InstalledApp[]
): InstalledApp | undefined {
  return apps.find((app) => app.packageName === packageName);
}

export function getCachedApp(packageName?: string): InstalledApp | undefined {
  if (!packageName || !cachedApps) return undefined;
  return cachedApps.find((app) => app.packageName === packageName);
}

