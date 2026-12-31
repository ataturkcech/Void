export type InstalledApp = {
  packageName: string;
  appName: string;
  versionName?: string;
  versionCode?: number;
  size?: number;
  isSystemApp: boolean;
  firstInstallTime?: number;
  lastUpdateTime?: number;
  targetSdkVersion?: number;
  category?: AppCategory;
  androidCategory?: number;
  icon?: string;
};

export type AppCategory = 'social' | 'entertainment' | 'games' | 'productivity' | 'shopping' | 'news' | 'other';

export const APP_CATEGORY_META: Record<AppCategory, { label: string; color: string; icon: string }> = {
  social: { label: 'Social', color: '#FF2D55', icon: 'message-circle' },
  entertainment: { label: 'Entertainment', color: '#5E5CE6', icon: 'play-circle' },
  games: { label: 'Games', color: '#FF9500', icon: 'package' },
  productivity: { label: 'Productivity', color: '#30D158', icon: 'zap' },
  shopping: { label: 'Shopping', color: '#AF52DE', icon: 'shopping-bag' },
  news: { label: 'News', color: '#007AFF', icon: 'file-text' },
  other: { label: 'Other', color: '#8E8E93', icon: 'smartphone' },
};

export const COMMON_APP_CATEGORIES: Record<string, AppCategory> = {
  // Social (Android & iOS)
  'com.facebook.katana': 'social',
  'com.facebook.Facebook': 'social',
  'com.instagram.android': 'social',
  'com.bity.Instagram': 'social',
  'com.snapchat.android': 'social',
  'com.toyopagroup.picaboo': 'social',
  'com.twitter.android': 'social',
  'com.atebits.Tweetie2': 'social',
  'com.tiktok.android': 'social',
  'com.zhiliaoapp.musically': 'social',
  'com.whatsapp': 'social',
  'net.whatsapp.WhatsApp': 'social',
  'org.telegram.messenger': 'social',
  'ph.telegra.Telegraph': 'social',
  'com.discord': 'social',
  'com.hammerandchisel.discord': 'social',
  'com.reddit.frontpage': 'social',
  'com.reddit.Reddit': 'social',
  'com.pinterest': 'social',
  'com.pinterest.pinterest': 'social',
  'com.linkedin.android': 'social',
  'com.linkedin.LinkedIn': 'social',
  'com.threads.net': 'social',
  'com.burbn.threads': 'social',
  'com.viber.voip': 'social',
  'jp.naver.line.android': 'social',
  'com.tencent.mm': 'social',

  // Entertainment (Videos, Music, Streaming, Photos - combining Audio/Video/Image)
  'com.google.android.youtube': 'entertainment',
  'com.google.ios.youtube': 'entertainment',
  'com.google.android.apps.youtube.music': 'entertainment',
  'com.spotify.music': 'entertainment',
  'com.spotify.client': 'entertainment',
  'com.netflix.mediaclient': 'entertainment',
  'com.netflix.Netflix': 'entertainment',
  'com.disney.disneyplus': 'entertainment',
  'com.amazon.avod.thirdpartyclient': 'entertainment',
  'com.amazon.AmazonVideo': 'entertainment',
  'com.hbo.hbonow': 'entertainment',
  'tv.twitch.android.app': 'entertainment',
  'tv.twitch': 'entertainment',
  'com.google.android.apps.photos': 'entertainment',
  'com.apple.mobileslideshow': 'entertainment',
  'com.apple.Music': 'entertainment',
  'com.apple.tv': 'entertainment',
  'com.deezer.android.app': 'entertainment',
  'com.soundcloud.android': 'entertainment',
  'org.videolan.vlc': 'entertainment',
  'com.mxtech.videoplayer.ad': 'entertainment',

  // Games (Android & iOS)
  'com.supercell.clashofclans': 'games',
  'com.supercell.clashroyale': 'games',
  'com.king.candycrushsaga': 'games',
  'com.roblox.client': 'games',
  'com.roblox.roblox': 'games',
  'com.mojang.minecraftpe': 'games',
  'com.mojang.minecraft': 'games',
  'com.pubg.krmobile': 'games',
  'com.tencent.ig': 'games',
  'com.riotgames.league.wildrift': 'games',
  'com.nianticlabs.pokemongo': 'games',
  'com.dts.freefireth': 'games',

  // Productivity (Android & iOS)
  'com.google.android.apps.docs': 'productivity',
  'com.google.Drive': 'productivity',
  'com.google.android.apps.docs.editors.sheets': 'productivity',
  'com.google.Docs': 'productivity',
  'com.google.android.gm': 'productivity',
  'com.google.Gmail': 'productivity',
  'com.google.android.calendar': 'productivity',
  'com.google.android.apps.maps': 'productivity',
  'com.apple.Maps': 'productivity',
  'com.apple.mobilesafari': 'productivity',
  'com.apple.mobilemail': 'productivity',
  'com.apple.mobilecal': 'productivity',
  'com.apple.Notes': 'productivity',
  'notion.id': 'productivity',
  'com.slack': 'productivity',
  'com.tinyspeck.chatlyio': 'productivity',
  'com.microsoft.teams': 'productivity',
  'com.microsoft.office.outlook': 'productivity',

  // Shopping (Android & iOS)
  'com.amazon.mShop.android.shopping': 'shopping',
  'com.amazon.Amazon': 'shopping',
  'com.ebay.mobile': 'shopping',
  'com.ebay.iphone': 'shopping',
  'com.alibaba.aliexpresshd': 'shopping',
  'com.alibaba.aliexpress': 'shopping',
  'com.shein.live': 'shopping',
  'com.trendyol.pwa': 'shopping',
  'com.market.hepsiburada': 'shopping',
  'com.getir': 'shopping',

  // News (Android & iOS)
  'com.google.android.apps.magazines': 'news',
  'com.google.news': 'news',
  'com.apple.news': 'news',
  'com.apple.android.news': 'news',
  'com.medium.reader': 'news',
  'com.nytimes.android': 'news',
  'com.nytimes.NYTimes': 'news',
};

export type AppStats = {
  preventedCount: number;
  passedCount: number;
  openAttempts: number[];
  breathingCompleted: number;
  mindfulChoices: number;
  intentionsByReason?: Record<string, number>;
};

export const INTENTION_SELECTION_MANDATORY_THRESHOLD = 4;


export type StreakData = {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  weeklyData: boolean[];
};

export type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: number | null;
};

export const ACHIEVEMENT_ICON_BY_ID: Record<string, string> = {
  first_prevent: 'shield',
  prevent_10: 'target',
  prevent_50: 'award',
  prevent_100: 'shield',
  prevent_500: 'star',
  prevent_streak_3: 'zap',
  prevent_streak_7: 'fire',
  mindful_breather: 'wind',
  no_passes_day: 'check-circle',
  high_resist_rate: 'lock',
  // legacy backward-compat
  first_day: 'sunrise',
  streak_3: 'zap',
  streak_7: 'award',
  streak_30: 'star',
  prevent_1000: 'shield',
  breath_50: 'wind',
};

export const CATEGORY_REALISTIC_MINUTES: Record<string, number> = {
  social: 10,
  entertainment: 15,
  games: 12,
  shopping: 6,
  news: 6,
  productivity: 4,
  other: 8,
};

export type DailyPassUsage = {
  date: string;
  passesUsed: number;
  passesUsedByApp?: Record<string, number>;
  preventedCount?: number;
  preventedByApp?: Record<string, number>;
};

export function isDayStreakSuccessful(entry?: DailyPassUsage): boolean {
  if (!entry) return true;
  const prevented = entry.preventedCount ?? 0;
  const passed = entry.passesUsed ?? 0;
  const total = prevented + passed;
  if (total === 0) return true;
  return (prevented / total) >= 0.30;
}

export type PerAppScheduleConfig = {
  enabled?: boolean;
  startHour?: number;
  startMinute?: number;
  endHour?: number;
  endMinute?: number;
  days?: number[];
};

export type FocusSchedule = {
  enabled: boolean;
  startHour: number;
  startMinute?: number;
  endHour: number;
  endMinute?: number;
  /** Apps that get strict mode (no passes) during scheduled hours */
  appIds: string[];
  days: number[];
  /** Sleep schedule settings (runs every night) */
  sleepEnabled?: boolean;
  sleepStartHour?: number;
  sleepStartMinute?: number;
  sleepEndHour?: number;
  sleepEndMinute?: number;
};

export type OpeningReasonMode = 'standard' | 'non_blocking';

export type OpeningReasonRule = {
  /** 'standard' = normal pass & block on expiry; 'non_blocking' = keep app open & show top hover warning to add time */
  mode: OpeningReasonMode;
  /** Extra minutes added when tapping the top hover warning (e.g. 5) */
  extendMinutes: number;
  /** Whether selecting this reason deducts a daily pass (defaults to true for standard, false for non_blocking) */
  consumePass?: boolean;
};

export const DEFAULT_OPENING_REASON_RULES: Record<string, OpeningReasonRule> = {
  'Post something': {
    mode: 'non_blocking',
    extendMinutes: 5,
    consumePass: false,
  },
};

export function getOpeningReasonRule(
  reason: string | undefined,
  rules?: Record<string, OpeningReasonRule>,
): OpeningReasonRule {
  if (!reason) {
    return { mode: 'standard', extendMinutes: 5, consumePass: true };
  }
  const trimmed = reason.trim();
  const source = rules ?? DEFAULT_OPENING_REASON_RULES;
  if (source[trimmed]) {
    return source[trimmed];
  }
  const lower = trimmed.toLowerCase();
  for (const [key, rule] of Object.entries(source)) {
    if (key.trim().toLowerCase() === lower) {
      return rule;
    }
  }
  return { mode: 'standard', extendMinutes: 5, consumePass: true };
}

export type VoidSettings = {
  detoxEnabled: boolean;
  passDurationMinutes: number;
  avgSessionMinutes: number;
  showTimeSaved: boolean;
  hapticFeedback: boolean;
  breathingSeconds: number;
  dailyPassLimit: number;
  showAlternatives: boolean;
  soundEnabled: boolean;
  strictMode: boolean;
  theme: 'dark' | 'light' | 'system';
  antiScrollEnabled: boolean;
  antiScrollMaxCount: number;
  antiScrollDefaultIntention?: string;
  sessionDurationEnabled?: boolean;
  dailyPassLimitEnabled?: boolean;
  dmPassesPerHour?: number;
  appPassLimits?: Record<string, number>;
  customOpeningReasons?: string[];
  openingReasonRules?: Record<string, OpeningReasonRule>;
};

export type MindfulAlternative = {
  id: string;
  title: string;
  description: string;
  icon: string;
  durationMin: number;
};

export const MINDFUL_ALTERNATIVES: MindfulAlternative[] = [
  { id: 'breathe', title: 'Take 5 deep breaths', description: 'Inhale for 4, hold for 4, exhale for 6', icon: 'wind', durationMin: 1 },
  { id: 'stretch', title: 'Quick stretch break', description: 'Roll your shoulders and stretch your back', icon: 'activity', durationMin: 2 },
  { id: 'water', title: 'Drink a glass of water', description: 'Hydration boosts focus and energy', icon: 'droplet', durationMin: 1 },
  { id: 'walk', title: 'Take a short walk', description: 'Just 2 minutes around the room', icon: 'navigation', durationMin: 2 },
  { id: 'nature', title: 'Look at something green', description: 'Plants, trees, or sky for 30 seconds', icon: 'sun', durationMin: 1 },
  { id: 'gratitude', title: 'Name 3 things you\'re grateful for', description: 'Gratitude rewires your brain', icon: 'heart', durationMin: 1 },
  { id: 'stand', title: 'Stand up and move', description: 'Get your blood flowing', icon: 'arrow-up', durationMin: 1 },
  { id: 'eye', title: '20-20-20 eye break', description: 'Look 20ft away for 20 seconds', icon: 'eye', durationMin: 1 },
];

export const AFFIRMATIONS: string[] = [
  'You are more than your screen.',
  'Your attention is precious. Guard it well.',
  'A small pause can change the next hour.',
  'The best things in life aren\'t behind a screen.',
  'This craving will pass in 90 seconds.',
  'Your future self will thank you.',
  'Small pauses create big change.',
  'Clarity begins the moment you slow down.',
  'Stillness is a decision too.',
  'Reality is waiting for you.',
  'Protect your attention and the rest follows.',
  'You were already enough before this urge showed up.',
  'Every mindful choice is a win.',
  'This urge is temporary. Your goals are forever.',
];

export const DEFAULT_ACHIEVEMENTS: Achievement[] = [
  { id: 'first_prevent', title: 'First Deflection', description: 'Prevent your first impulse app open', icon: 'shield', unlockedAt: null },
  { id: 'prevent_10', title: 'Impulse Breaker', description: 'Prevent 10 mindless app openings', icon: 'target', unlockedAt: null },
  { id: 'prevent_50', title: 'Focus Defender', description: 'Prevent 50 impulse distractions', icon: 'award', unlockedAt: null },
  { id: 'prevent_100', title: 'Century Shield', description: 'Prevent 100 app interruptions', icon: 'shield', unlockedAt: null },
  { id: 'prevent_500', title: 'Digital Fortress', description: 'Prevent 500 mindless app openings', icon: 'star', unlockedAt: null },
  { id: 'prevent_streak_3', title: 'Defensive Rhythm', description: 'Keep a 3-day prevention streak', icon: 'zap', unlockedAt: null },
  { id: 'prevent_streak_7', title: 'Week of Armor', description: 'Keep a 7-day prevention streak', icon: 'fire', unlockedAt: null },
  { id: 'mindful_breather', title: 'Mindful Pause', description: 'Complete 10 mindful pauses when tempted', icon: 'wind', unlockedAt: null },
  { id: 'no_passes_day', title: 'Zero Pass Victory', description: 'Complete a day with distractions prevented and 0 passes used', icon: 'check-circle', unlockedAt: null },
  { id: 'high_resist_rate', title: 'Iron Will', description: 'Maintain an 80%+ resist rate with at least 15 attempts', icon: 'lock', unlockedAt: null },
];

const LEGACY_ACHIEVEMENT_ID_MAP: Record<string, string> = {
  first_day: 'first_prevent',
  streak_3: 'prevent_streak_3',
  streak_7: 'prevent_streak_7',
  streak_30: 'prevent_500',
  prevent_100: 'prevent_100',
  prevent_1000: 'prevent_500',
  breath_50: 'mindful_breather',
  no_passes_day: 'no_passes_day',
};

export function normalizeAchievementIcon(achievement: Achievement): Achievement {
  const fallbackIcon = ACHIEVEMENT_ICON_BY_ID[achievement.id] ?? 'award';
  const icon =
    typeof achievement.icon === 'string' &&
    achievement.icon.trim().length > 0 &&
    achievement.icon !== '?'
      ? achievement.icon
      : fallbackIcon;

  return {
    ...achievement,
    icon,
  };
}

export function normalizeAchievements(achievements: Achievement[]): Achievement[] {
  // Build a lookup of existing unlocked achievements, mapping legacy IDs if needed
  const existingMap = new Map<string, Achievement>();
  if (Array.isArray(achievements)) {
    for (const a of achievements) {
      if (!a || !a.id) continue;
      existingMap.set(a.id, a);
      const mappedId = LEGACY_ACHIEVEMENT_ID_MAP[a.id];
      if (mappedId && a.unlockedAt !== null && !existingMap.has(mappedId)) {
        existingMap.set(mappedId, { ...a, id: mappedId });
      }
    }
  }

  return DEFAULT_ACHIEVEMENTS.map((template) => {
    const existing = existingMap.get(template.id);
    const unlockedAt = existing?.unlockedAt ?? null;
    return normalizeAchievementIcon({
      ...template,
      unlockedAt,
    });
  });
}

export type PermissionStatus = {
  usageStats: boolean;
  overlay: boolean;
  accessibility: boolean;
  notifications: boolean;
};

export type VoidState = {
  selectedAppIds: string[];
  statsByApp: Record<string, AppStats>;
  activePasses: Record<string, number>;
  settings: VoidSettings;
  hydrated: boolean;
  interceptedApp: { packageName: string; appName: string } | null;
  permissions: PermissionStatus;
  streaks: StreakData;
  achievements: Achievement[];
  dailyPassHistory: DailyPassUsage[];
  onboardingComplete: boolean;
  focusSchedule: FocusSchedule;
  appPassLimits?: Record<string, number>;
};

export const DEFAULT_SETTINGS: VoidSettings = {
  detoxEnabled: true,
  passDurationMinutes: 10,
  avgSessionMinutes: 8,
  showTimeSaved: true,
  hapticFeedback: true,
  breathingSeconds: 4,
  dailyPassLimit: 3,
  appPassLimits: {},
  showAlternatives: false,
  soundEnabled: false,
  strictMode: false,
  theme: 'dark',
  antiScrollEnabled: false,
  antiScrollMaxCount: 10,
  antiScrollDefaultIntention: 'Message someone',
  sessionDurationEnabled: false,
  dailyPassLimitEnabled: false,
  dmPassesPerHour: 6,
  customOpeningReasons: [
    'Message someone',
    'Post something',
    'Check something specific',
    'Just checking',
  ],
  openingReasonRules: DEFAULT_OPENING_REASON_RULES,
};

export const DEFAULT_SCHEDULE: FocusSchedule = {
  enabled: false,
  startHour: 9,
  startMinute: 0,
  endHour: 17,
  endMinute: 0,
  appIds: [],
  days: [1, 2, 3, 4, 5],
  sleepEnabled: false,
  sleepStartHour: 22,
  sleepStartMinute: 0,
  sleepEndHour: 7,
  sleepEndMinute: 0,
};

export const DEFAULT_STREAKS: StreakData = {
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
  weeklyData: [false, false, false, false, false, false, false],
};

export function createEmptyStats(): AppStats {
  return {
    preventedCount: 0,
    passedCount: 0,
    openAttempts: [],
    breathingCompleted: 0,
    mindfulChoices: 0,
    intentionsByReason: {},
  };
}

export function getOpensInLast24Hours(stats: AppStats): number {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return stats.openAttempts.filter((ts) => ts >= cutoff).length;
}

export function getOpensInLast7Days(stats: AppStats): number {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return stats.openAttempts.filter((ts) => ts >= cutoff).length;
}

export function estimateMinutesSaved(
  stats: AppStats,
  avgSessionMinutes: number,
): number {
  return stats.preventedCount * avgSessionMinutes;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}m`;
}

export function getTodayString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPassesUsedToday(history: DailyPassUsage[], appId?: string): number {
  const today = getTodayString();
  const todayEntry = history.find((h) => h.date === today);
  if (!todayEntry) return 0;
  if (appId && todayEntry.passesUsedByApp) {
    return todayEntry.passesUsedByApp[appId] ?? 0;
  }
  return todayEntry.passesUsed ?? 0;
}

export type AchievementEvaluationContext = {
  totalPrevented: number;
  totalBreathing?: number;
  totalMindfulChoices?: number;
  totalAttempts?: number;
  resistRate?: number;
  bestStreak?: number;
  dailyPassHistory?: DailyPassUsage[];
};

export function evaluateAchievements(
  currentAchievements: Achievement[] | undefined,
  context: AchievementEvaluationContext,
  nowTimestamp: number = Date.now()
): Achievement[] {
  const normalizedBase = normalizeAchievements(currentAchievements ?? []);
  const totalPrevented = context.totalPrevented ?? 0;
  const totalBreathing = context.totalBreathing ?? 0;
  const totalMindfulChoices = context.totalMindfulChoices ?? totalBreathing;
  const totalAttempts = context.totalAttempts ?? totalPrevented;
  const resistRate = context.resistRate ?? (totalAttempts > 0 ? totalPrevented / totalAttempts : 0);
  const bestStreak = context.bestStreak ?? 0;

  return normalizedBase.map((a) => {
    // Rule: An achievement once unlocked is NEVER re-locked.
    if (a.unlockedAt !== null && a.unlockedAt > 0) {
      return a;
    }

    let unlocked = false;
    switch (a.id) {
      case 'first_prevent':
      case 'first_day':
        unlocked = totalPrevented >= 1;
        break;
      case 'prevent_10':
        unlocked = totalPrevented >= 10;
        break;
      case 'prevent_50':
        unlocked = totalPrevented >= 50;
        break;
      case 'prevent_100':
        unlocked = totalPrevented >= 100;
        break;
      case 'prevent_500':
      case 'prevent_1000':
      case 'streak_30':
        unlocked = totalPrevented >= 500;
        break;
      case 'prevent_streak_3':
      case 'streak_3':
        unlocked = bestStreak >= 3;
        break;
      case 'prevent_streak_7':
      case 'streak_7':
        unlocked = bestStreak >= 7;
        break;
      case 'mindful_breather':
      case 'breath_50':
        unlocked = totalBreathing >= 10 || totalMindfulChoices >= 10;
        break;
      case 'no_passes_day': {
        const today = getTodayString(new Date(nowTimestamp));
        const history = context.dailyPassHistory ?? [];
        const pastDayZeroPass = history.some(
          (h) => h.date !== today && (h.preventedCount ?? 0) >= 1 && (h.passesUsed ?? 0) === 0
        );
        const todayEntry = history.find((h) => h.date === today);
        const todayZeroPass = !!todayEntry && (todayEntry.preventedCount ?? 0) >= 3 && todayEntry.passesUsed === 0;
        unlocked = pastDayZeroPass || todayZeroPass;
        break;
      }
      case 'high_resist_rate':
        unlocked = totalAttempts >= 15 && resistRate >= 0.8;
        break;
      default:
        unlocked = false;
        break;
    }

    if (unlocked) {
      return { ...a, unlockedAt: a.unlockedAt ?? nowTimestamp };
    }
    return a;
  });
}

export function getRandomAffirmation(): string {
  return AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)];
}

export function getRandomAlternatives(count: number = 3): MindfulAlternative[] {
  const shuffled = [...MINDFUL_ALTERNATIVES].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function mapAndroidCategoryToVoidCategory(androidCat?: number): AppCategory | null {
  if (androidCat === undefined || androidCat === null || androidCat < 0) return null;
  switch (androidCat) {
    case 0: // CATEGORY_GAME
      return 'games';
    case 1: // CATEGORY_AUDIO
    case 2: // CATEGORY_VIDEO
    case 3: // CATEGORY_IMAGE
      return 'entertainment';
    case 4: // CATEGORY_SOCIAL
      return 'social';
    case 5: // CATEGORY_NEWS
      return 'news';
    case 6: // CATEGORY_MAPS
    case 7: // CATEGORY_PRODUCTIVITY
      return 'productivity';
    default:
      return null;
  }
}

export function getAppCategoryFromHeuristics(packageName: string, appName: string): AppCategory | null {
  const pkgLower = (packageName || '').toLowerCase();
  const nameLower = (appName || '').toLowerCase();
  const combined = `${pkgLower} ${nameLower}`;

  // 1. Social
  if (
    /social|chat|messenger|feed|tweet|forum|community|network|status|threads|reddit|discord|telegram|whatsapp|snapchat|instagram|tiktok|wechat|line|viber|tinder|bumble|hinge|mastodon|bluesky|linkedin/i.test(
      combined,
    )
  ) {
    return 'social';
  }

  // 2. Games
  if (
    /game|play|puzzle|runner|racing|craft|rpg|arcade|casino|poker|chess|cards|ball|quest|clash|arena|battle|simulator|sudoku|solitaire|candy|roblox|minecraft|pokemon|nintendo|fortnite|pubg|league|brawl|ludo|crossword|trivia/i.test(
      combined,
    )
  ) {
    return 'games';
  }

  // 3. Entertainment (Audio, Video, Image, Streaming, Photos, Media, TV, Cinema)
  if (
    /entertainment|music|player|video|stream|movie|tv|fm|radio|podcast|cinema|media|m3u|vlc|youtube|spotify|netflix|hulu|disney|primevideo|twitch|hbomax|hbo|deezer|soundcloud|shazam|audible|gallery|photo|picture|camera|imovie|tiktok|reels/i.test(
      combined,
    )
  ) {
    return 'entertainment';
  }

  // 4. Shopping
  if (
    /shopping|shop|store|buy|cart|market|deal|discount|mall|express|ebay|amazon|aliexpress|shein|etsy|trendyol|hepsiburada|getir|gitti|walmart|target|zara|hm|nike|adidas|fashion|order|delivery|food/i.test(
      combined,
    )
  ) {
    return 'shopping';
  }

  // 5. News
  if (
    /news|article|journal|paper|times|press|daily|mag|rss|nytimes|bbc|cnn|reuters|bloomberg|medium|read|reader|magazine/i.test(
      combined,
    )
  ) {
    return 'news';
  }

  // 6. Productivity
  if (
    /office|doc|sheet|slide|pdf|reader|note|task|todo|calendar|clock|alarm|calculator|scanner|drive|cloud|mail|email|work|tool|browser|manage|file|keeper|pass|vault|key|auth|cleaner|vpn|translate|map|navigation|waze|uber|lyft|finance|bank|pay|wallet|crypto|stocks|invest/i.test(
      combined,
    )
  ) {
    return 'productivity';
  }

  return null;
}

export function getAppCategory(appOrPackage: InstalledApp | string): AppCategory {
  let packageName = '';
  let appName = '';
  let categoryField: AppCategory | undefined = undefined;
  let androidCat: number | undefined = undefined;

  if (typeof appOrPackage === 'string') {
    packageName = appOrPackage;
  } else if (appOrPackage && typeof appOrPackage === 'object') {
    packageName = appOrPackage.packageName || '';
    appName = appOrPackage.appName || '';
    categoryField = appOrPackage.category;
    androidCat = appOrPackage.androidCategory;
  }

  // 1. Explicit category set on object (if not 'other')
  if (categoryField && categoryField !== 'other') {
    return categoryField;
  }

  // 2. Direct static package mapping (Android package or iOS bundle ID)
  if (packageName && COMMON_APP_CATEGORIES[packageName]) {
    return COMMON_APP_CATEGORIES[packageName];
  }

  // 3. Android OS native category mapping (combines AUDIO, VIDEO, IMAGE -> entertainment)
  const mappedAndroid = mapAndroidCategoryToVoidCategory(androidCat);
  if (mappedAndroid) {
    return mappedAndroid;
  }

  // 4. Cross-platform heuristic pattern matching (Package Name / iOS Bundle ID & App Name)
  const heuristicCategory = getAppCategoryFromHeuristics(packageName, appName);
  if (heuristicCategory) {
    return heuristicCategory;
  }

  return 'other';
}

export function isWithinWorkSchedule(schedule: FocusSchedule, date: Date = new Date()): boolean {
  if (!schedule?.enabled) return false;
  const days = Array.isArray(schedule.days) && schedule.days.length > 0
    ? schedule.days
    : [1, 2, 3, 4, 5];

  const currentDay = date.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  const startTotal = (schedule.startHour ?? 0) * 60 + (schedule.startMinute ?? 0);
  const endTotal = (schedule.endHour ?? 0) * 60 + (schedule.endMinute ?? 0);

  if (startTotal === endTotal) return false;

  if (startTotal < endTotal) {
    return days.includes(currentDay) && currentMinutes >= startTotal && currentMinutes < endTotal;
  } else {
    // Overnight schedule (e.g., 22:00 to 04:00)
    if (currentMinutes >= startTotal) {
      return days.includes(currentDay);
    }
    if (currentMinutes < endTotal) {
      const yesterday = (currentDay + 6) % 7;
      return days.includes(yesterday);
    }
    return false;
  }
}

export function isWithinSleepSchedule(schedule: FocusSchedule, date: Date = new Date()): boolean {
  if (!schedule?.sleepEnabled) return false;

  const currentMinutes = date.getHours() * 60 + date.getMinutes();
  const startTotal = (schedule.sleepStartHour ?? 22) * 60 + (schedule.sleepStartMinute ?? 0);
  const endTotal = (schedule.sleepEndHour ?? 7) * 60 + (schedule.sleepEndMinute ?? 0);

  if (startTotal === endTotal) return false;

  if (startTotal < endTotal) {
    return currentMinutes >= startTotal && currentMinutes < endTotal;
  } else {
    // Overnight sleep schedule (e.g., 22:00 to 07:00 every night)
    return currentMinutes >= startTotal || currentMinutes < endTotal;
  }
}

export function isWithinFocusSchedule(schedule: FocusSchedule, date: Date = new Date()): boolean {
  return isWithinWorkSchedule(schedule, date) || isWithinSleepSchedule(schedule, date);
}

/** True when focus schedule is active for a specific app (strict mode applies automatically). */
export function isFocusScheduleActiveForApp(
  schedule: FocusSchedule,
  appId: string,
  date: Date = new Date(),
  allProtectedAppIds?: string[],
): boolean {
  if (!schedule || !appId) return false;
  if (!isWithinFocusSchedule(schedule, date)) return false;

  const appIds = schedule.appIds ?? [];
  if (Array.isArray(appIds) && appIds.length > 0) {
    return appIds.includes(appId);
  }
  // When no specific appIds are selected, apply schedule to all protected apps
  if (allProtectedAppIds && Array.isArray(allProtectedAppIds) && allProtectedAppIds.length > 0) {
    return allProtectedAppIds.includes(appId);
  }
  return true;
}

export function getAppIconSource(icon: string) {
  if (!icon) return undefined;
  if (icon.startsWith('file://') || icon.startsWith('content://') || icon.startsWith('http://') || icon.startsWith('https://')) {
    return { uri: icon };
  }
  return { uri: `data:image/png;base64,${icon}` };
}
