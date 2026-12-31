import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  createEmptyStats,
  DEFAULT_ACHIEVEMENTS,
  DEFAULT_SCHEDULE,
  DEFAULT_SETTINGS,
  DEFAULT_STREAKS,
  getOpensInLast24Hours,
  getPassesUsedToday,
  getTodayString,
  isWithinFocusSchedule,
  isWithinWorkSchedule,
  isWithinSleepSchedule,
  isFocusScheduleActiveForApp,
  isDayStreakSuccessful,
  normalizeAchievements,
  evaluateAchievements,
  getAppCategory,
  CATEGORY_REALISTIC_MINUTES,
  type AppStats,
  type Achievement,
  type DailyPassUsage,
  type FocusSchedule,
  type PerAppScheduleConfig,
  type VoidSettings,
  type StreakData,
} from '../types/void';
import { syncProtectedApps, syncStrictMode, syncFocusSchedule, syncAntiScrollSettings, syncDetoxEnabled } from '../services/nativeVoid';

import { InterventionEvent } from '../types/interventionEvent';

const OPEN_ATTEMPTS_KEEP_DAYS = 7;
const OPEN_ATTEMPTS_KEEP_MS = OPEN_ATTEMPTS_KEEP_DAYS * 24 * 60 * 60 * 1000;
const DAILY_PASS_HISTORY_KEEP_DAYS = 30;
const ACHIEVEMENT_DEBOUNCE_MS = 2000;

let pendingAchievementCheckTimer: ReturnType<typeof setTimeout> | null = null;

function pruneOpenAttempts(timestamps: number[]): number[] {
  if (timestamps.length === 0) return timestamps;
  const cutoff = Date.now() - OPEN_ATTEMPTS_KEEP_MS;
  if (timestamps[0] >= cutoff) return timestamps;
  let i = 0;
  while (i < timestamps.length && timestamps[i] < cutoff) i++;
  return i > 0 ? timestamps.slice(i) : timestamps;
}

function pruneDailyPassHistory(history: DailyPassUsage[]): DailyPassUsage[] {
  if (history.length <= DAILY_PASS_HISTORY_KEEP_DAYS) return history;
  const cutoff = Date.now() - DAILY_PASS_HISTORY_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const cutoffStr = getTodayString(new Date(cutoff));
  const filtered = history.filter((h) => h.date >= cutoffStr);
  return filtered.length > 0 ? filtered : history.slice(-DAILY_PASS_HISTORY_KEEP_DAYS);
}

export type IntentionalSessionState = {
  startTime: number;
  expiresAt: number;
  extensionCount: number;
  reason?: string;
};

type VoidStore = {
  selectedAppIds: string[];
  statsByApp: Record<string, AppStats>;
  activePasses: Record<string, number>;
  activeIntentionalSessions: Record<string, IntentionalSessionState>;
  interventionEvents: InterventionEvent[];
  settings: VoidSettings;
  hydrated: boolean;
  interceptedApp: { packageName: string; appName: string } | null;
  permissions: { usageStats: boolean; overlay: boolean; accessibility: boolean; notifications: boolean };
  streaks: StreakData;
  achievements: Achievement[];
  dailyPassHistory: DailyPassUsage[];
  onboardingComplete: boolean;
  focusSchedule: FocusSchedule;
  lastAppIntentions: Record<string, string>;
  appPassLimits: Record<string, number>;
  perAppDurations: Record<string, number>;
  perAppAntiScroll: Record<string, number>;
  perAppStrictMode: Record<string, boolean>;
  perAppAlternatives: Record<string, boolean>;
  perAppSleepSchedule: Record<string, boolean>;
  perAppFocusSchedule: Record<string, PerAppScheduleConfig>;
  perAppSleepConfig: Record<string, PerAppScheduleConfig>;

  setHydrated: (value: boolean) => void;
  toggleApp: (appId: string) => void;
  selectCategoryPreset: (category: string, appIds: string[]) => void;
  clearAllApps: () => void;
  setAppPassLimit: (appId: string, limit: number) => void;
  removeAppPassLimit: (appId: string) => void;
  getAppPassLimit: (appId: string) => number;
  setAppDuration: (appId: string, minutes: number) => void;
  getAppDuration: (appId: string) => number;
  setAppAntiScroll: (appId: string, minutes: number) => void;
  getAppAntiScroll: (appId: string) => number;
  setAppStrictMode: (appId: string, enabled: boolean) => void;
  getAppStrictMode: (appId: string) => boolean;
  setAppAlternatives: (appId: string, enabled: boolean) => void;
  getAppAlternatives: (appId: string) => boolean;
  setAppSleepSchedule: (appId: string, enabled: boolean) => void;
  getAppSleepSchedule: (appId: string) => boolean;
  getAppFocusSchedule: (appId: string) => {
    enabled: boolean;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    days: number[];
  };
  updateAppFocusSchedule: (appId: string, patch: Partial<PerAppScheduleConfig>) => void;
  getAppSleepConfig: (appId: string) => {
    enabled: boolean;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
  };
  updateAppSleepConfig: (appId: string, patch: Partial<PerAppScheduleConfig>) => void;
  updateSettings: (patch: Partial<VoidSettings>) => void;
  updateFocusSchedule: (patch: Partial<FocusSchedule>) => void;
  toggleFocusScheduleApp: (appId: string) => void;
  setLastAppIntention: (appId: string, intention: string) => void;
  recordOpenAttempt: (appId: string) => void;
  recordPrevented: (appId: string) => void;
  recordPassed: (appId: string) => boolean;
  recordInterventionEvent: (event: Omit<InterventionEvent, 'id'>) => InterventionEvent;
  getRecentEventsForApp: (appId: string, sinceMs?: number) => InterventionEvent[];
  startIntentionalSession: (appId: string, durationMinutes: number, reason?: string) => boolean;
  extendIntentionalSession: (appId: string, extensionMinutes: number) => { success: boolean; extensionCount: number };
  getIntentionalSessionState: (appId: string) => IntentionalSessionState | null;
  recordBreathingCompleted: (appId: string) => void;
  recordMindfulChoice: (appId: string) => void;
  grantPass: (appId: string) => boolean;
  hasActivePass: (appId: string) => boolean;
  getStats: (appId: string) => AppStats;
  getOpensToday: (appId: string) => number;
  getOpensLast24h: (appId: string) => number;
  getOpensInWindow: (appId: string, windowMs: number) => number;
  getOpensLast30Min: (appId: string) => number;
  pruneExpiredPasses: () => void;
  setInterceptedApp: (packageName: string, appName: string) => void;
  clearInterceptedApp: () => void;
  updatePermissionStatus: (
    permission: 'usageStats' | 'overlay' | 'accessibility' | 'notifications',
    value: boolean
  ) => void;
  completeOnboarding: () => void;
  getTotalPrevented: () => number;
  getTotalPassed: () => number;
  getTotalMinutesSaved: () => number;
  getTotalBreathingCompleted: () => number;
  getTotalMindfulChoices: () => number;
  getDailyPassesRemaining: (appId: string) => number;
  checkAndUnlockAchievements: () => Achievement[];
  updateStreaks: () => void;
  isStrictModeActive: (appId?: string) => boolean;

  scheduleAchievementCheck: () => void;
  pruneOldData: () => void;
};

function ensureStats(
  statsByApp: Record<string, AppStats>,
  appId: string,
): Record<string, AppStats> {
  if (statsByApp[appId]) return statsByApp;
  return { ...statsByApp, [appId]: createEmptyStats() };
}

export const useVoidStore = create<VoidStore>()(
  persist(
    (set, get) => ({
      selectedAppIds: [],
      statsByApp: {},
      activePasses: {},
      activeIntentionalSessions: {},
      interventionEvents: [],
      settings: { ...DEFAULT_SETTINGS },
      appPassLimits: {},
      perAppDurations: {},
      perAppAntiScroll: {},
      perAppStrictMode: {},
      perAppAlternatives: {},
      perAppSleepSchedule: {},
      perAppFocusSchedule: {},
      perAppSleepConfig: {},
      hydrated: false,
      interceptedApp: null,
      permissions: { usageStats: false, overlay: false, accessibility: false, notifications: false },
      streaks: { ...DEFAULT_STREAKS },
      achievements: normalizeAchievements(DEFAULT_ACHIEVEMENTS.map((a) => ({ ...a }))),
      dailyPassHistory: [],
      onboardingComplete: false,
      focusSchedule: { ...DEFAULT_SCHEDULE },
      lastAppIntentions: {},

      setHydrated: (value) => set({ hydrated: value }),

      toggleApp: (appId) => {
        set((state) => {
          const isSelected = state.selectedAppIds.includes(appId);
          const newSelectedAppIds = isSelected
              ? state.selectedAppIds.filter((id) => id !== appId)
              : [...state.selectedAppIds, appId];
          setTimeout(() => { try { syncProtectedApps(newSelectedAppIds); } catch {} }, 0);
          return {
            selectedAppIds: newSelectedAppIds,
            statsByApp: ensureStats(state.statsByApp, appId),
          };
        });
      },

      selectCategoryPreset: (_category: string, appIds: string[]) => {
        set((state) => {
          const newSelected = Array.from(new Set([...state.selectedAppIds, ...appIds]));
          const newStats = appIds.reduce((acc, id) => ensureStats(acc, id), state.statsByApp);
          setTimeout(() => { try { syncProtectedApps(newSelected); } catch {} }, 0);
          return {
            selectedAppIds: newSelected,
            statsByApp: newStats,
          };
        });
      },

      clearAllApps: () => {
        setTimeout(() => { try { syncProtectedApps([]); } catch {} }, 0);
        set({ selectedAppIds: [] });
      },

      setAppPassLimit: (appId, limit) => {
        if (!appId) return;
        const safeLimit = Math.max(0, Math.min(50, Math.floor(limit)));
        set((s) => ({
          appPassLimits: {
            ...(s.appPassLimits || {}),
            [appId]: safeLimit,
          },
        }));
      },

      removeAppPassLimit: (appId) => {
        if (!appId) return;
        set((s) => {
          const next = { ...(s.appPassLimits || {}) };
          delete next[appId];
          return { appPassLimits: next };
        });
      },

      getAppPassLimit: (appId) => {
        const state = get();
        if (appId && typeof state.appPassLimits?.[appId] === 'number') {
          return Math.max(0, state.appPassLimits[appId]);
        }
        return Math.max(0, state.settings?.dailyPassLimit ?? DEFAULT_SETTINGS.dailyPassLimit);
      },

      setAppDuration: (appId, minutes) => {
        if (!appId) return;
        const safeMin = Math.max(1, Math.min(180, Math.floor(minutes)));
        set((s) => ({
          perAppDurations: {
            ...(s.perAppDurations || {}),
            [appId]: safeMin,
          },
        }));
      },

      getAppDuration: (appId) => {
        const state = get();
        if (appId && typeof state.perAppDurations?.[appId] === 'number') {
          return Math.max(1, state.perAppDurations[appId]);
        }
        return Math.max(1, state.settings?.passDurationMinutes ?? DEFAULT_SETTINGS.passDurationMinutes);
      },

      setAppAntiScroll: (appId, count) => {
        if (!appId) return;
        const safeCount = Math.max(3, Math.min(50, Math.floor(count)));
        set((s) => {
          const nextPerApp = {
            ...(s.perAppAntiScroll || {}),
            [appId]: safeCount,
          };
          setTimeout(() => {
            try {
              syncAntiScrollSettings({
                enabled: !!s.settings?.antiScrollEnabled,
                maxScrollCount: s.settings?.antiScrollMaxCount,
                defaultIntention: s.settings?.antiScrollDefaultIntention,
                sessionDurationEnabled: s.settings?.sessionDurationEnabled === true,
                dailyPassLimitEnabled: s.settings?.dailyPassLimitEnabled === true,
                dmPassesPerHour: s.settings?.dmPassesPerHour ?? 6,
                perAppMaxScrolls: nextPerApp,
              });
            } catch {}
          }, 0);
          return { perAppAntiScroll: nextPerApp };
        });
      },

      getAppAntiScroll: (appId) => {
        const state = get();
        if (appId && typeof state.perAppAntiScroll?.[appId] === 'number') {
          return Math.max(1, state.perAppAntiScroll[appId]);
        }
        return Math.max(1, state.settings?.antiScrollMaxCount ?? DEFAULT_SETTINGS.antiScrollMaxCount);
      },

      setAppStrictMode: (appId, enabled) => {
        if (!appId) return;
        set((s) => ({
          perAppStrictMode: {
            ...(s.perAppStrictMode || {}),
            [appId]: enabled,
          },
        }));
      },

      getAppStrictMode: (appId) => {
        const state = get();
        if (appId && typeof state.perAppStrictMode?.[appId] === 'boolean') {
          return state.perAppStrictMode[appId];
        }
        return state.settings?.strictMode ?? DEFAULT_SETTINGS.strictMode;
      },

      setAppAlternatives: (appId, enabled) => {
        if (!appId) return;
        set((s) => ({
          perAppAlternatives: {
            ...(s.perAppAlternatives || {}),
            [appId]: enabled,
          },
        }));
      },

      getAppAlternatives: (appId) => {
        const state = get();
        if (appId && typeof state.perAppAlternatives?.[appId] === 'boolean') {
          return state.perAppAlternatives[appId];
        }
        return state.settings?.showAlternatives ?? true;
      },

      setAppSleepSchedule: (appId, enabled) => {
        if (!appId) return;
        set((s) => ({
          perAppSleepSchedule: {
            ...(s.perAppSleepSchedule || {}),
            [appId]: enabled,
          },
        }));
      },

      getAppSleepSchedule: (appId) => {
        const state = get();
        if (appId && typeof state.perAppSleepConfig?.[appId]?.enabled === 'boolean') {
          return state.perAppSleepConfig[appId].enabled!;
        }
        if (appId && typeof state.perAppSleepSchedule?.[appId] === 'boolean') {
          return state.perAppSleepSchedule[appId];
        }
        return state.focusSchedule?.sleepEnabled ?? false;
      },

      getAppFocusSchedule: (appId) => {
        const state = get();
        const global = state.focusSchedule ?? DEFAULT_SCHEDULE;
        const override = appId ? state.perAppFocusSchedule?.[appId] : undefined;
        const enabled =
          typeof override?.enabled === 'boolean'
            ? override.enabled
            : (global.appIds ?? []).includes(appId);
        return {
          enabled,
          startHour: override?.startHour ?? global.startHour ?? 9,
          startMinute: override?.startMinute ?? global.startMinute ?? 0,
          endHour: override?.endHour ?? global.endHour ?? 17,
          endMinute: override?.endMinute ?? global.endMinute ?? 0,
          days: Array.isArray(override?.days) && override.days.length > 0
            ? override.days
            : (Array.isArray(global.days) && global.days.length > 0 ? global.days : [1, 2, 3, 4, 5]),
        };
      },

      updateAppFocusSchedule: (appId, patch) => {
        if (!appId) return;
        set((s) => {
          const prev = s.perAppFocusSchedule?.[appId] ?? {};
          const nextOverride = { ...prev, ...patch };
          let nextFocusSchedule = s.focusSchedule;
          if (typeof patch.enabled === 'boolean') {
            const currentIds = s.focusSchedule.appIds ?? [];
            const nextIds = patch.enabled
              ? (currentIds.includes(appId) ? currentIds : [...currentIds, appId])
              : currentIds.filter((id) => id !== appId);
            nextFocusSchedule = { ...s.focusSchedule, appIds: nextIds };
          }
          return {
            perAppFocusSchedule: {
              ...(s.perAppFocusSchedule || {}),
              [appId]: nextOverride,
            },
            focusSchedule: nextFocusSchedule,
          };
        });
      },

      getAppSleepConfig: (appId) => {
        const state = get();
        const global = state.focusSchedule ?? DEFAULT_SCHEDULE;
        const override = appId ? state.perAppSleepConfig?.[appId] : undefined;
        const enabled =
          typeof override?.enabled === 'boolean'
            ? override.enabled
            : (typeof state.perAppSleepSchedule?.[appId] === 'boolean'
                ? state.perAppSleepSchedule[appId]
                : (global.sleepEnabled ?? false));
        return {
          enabled,
          startHour: override?.startHour ?? global.sleepStartHour ?? 22,
          startMinute: override?.startMinute ?? global.sleepStartMinute ?? 0,
          endHour: override?.endHour ?? global.sleepEndHour ?? 7,
          endMinute: override?.endMinute ?? global.sleepEndMinute ?? 0,
        };
      },

      updateAppSleepConfig: (appId, patch) => {
        if (!appId) return;
        set((s) => {
          const prev = s.perAppSleepConfig?.[appId] ?? {};
          const nextOverride = { ...prev, ...patch };
          return {
            perAppSleepConfig: {
              ...(s.perAppSleepConfig || {}),
              [appId]: nextOverride,
            },
            ...(typeof patch.enabled === 'boolean'
              ? {
                  perAppSleepSchedule: {
                    ...(s.perAppSleepSchedule || {}),
                    [appId]: patch.enabled,
                  },
                }
              : {}),
          };
        });
      },

      updateSettings: (patch) =>
        set((state) => {
          const nextSettings = { ...state.settings, ...patch };
          if ('detoxEnabled' in patch) {
            setTimeout(() => { try { syncDetoxEnabled(!!nextSettings.detoxEnabled); } catch {} }, 0);
          }
          if ('strictMode' in patch) {
            setTimeout(() => { try { syncStrictMode(!!nextSettings.strictMode); } catch {} }, 0);
          }
          if ('antiScrollEnabled' in patch || 'antiScrollMaxCount' in patch || 'antiScrollDefaultIntention' in patch || 'sessionDurationEnabled' in patch || 'dailyPassLimitEnabled' in patch || 'dmPassesPerHour' in patch) {
            setTimeout(() => {
              try {
                syncAntiScrollSettings({
                  enabled: !!nextSettings.antiScrollEnabled,
                  maxScrollCount: nextSettings.antiScrollMaxCount,
                  defaultIntention: nextSettings.antiScrollDefaultIntention,
                  sessionDurationEnabled: nextSettings.sessionDurationEnabled === true,
                  dailyPassLimitEnabled: nextSettings.dailyPassLimitEnabled === true,
                  dmPassesPerHour: nextSettings.dmPassesPerHour ?? 6,
                  perAppMaxScrolls: state.perAppAntiScroll ?? {},
                });
              } catch {}
            }, 0);
          }
          return {
            settings: nextSettings,
          };
        }),

      updateFocusSchedule: (patch) =>
        set((state) => {
          let nextAppIds = patch.appIds ?? state.focusSchedule.appIds ?? [];
          if ((patch.enabled || patch.sleepEnabled) && nextAppIds.length === 0 && (state.selectedAppIds ?? []).length > 0) {
            nextAppIds = [...(state.selectedAppIds ?? [])];
          }
          const next = {
            ...state.focusSchedule,
            ...patch,
            appIds: nextAppIds,
          };
          setTimeout(() => { try { syncFocusSchedule(next); } catch {} }, 0);
          return { focusSchedule: next };
        }),

      toggleFocusScheduleApp: (appId) =>
        set((state) => {
          const current = state.focusSchedule.appIds ?? [];
          const isSelected = current.includes(appId);
          const nextAppIds = isSelected
            ? current.filter((id) => id !== appId)
            : [...current, appId];

          const currentSelected = state.selectedAppIds ?? [];
          const nextSelectedAppIds = (!isSelected && !currentSelected.includes(appId))
            ? [...currentSelected, appId]
            : currentSelected;

          const next = { ...state.focusSchedule, appIds: nextAppIds };

          setTimeout(() => {
            try {
              if (nextSelectedAppIds !== currentSelected) {
                syncProtectedApps(nextSelectedAppIds);
              }
              syncFocusSchedule(next);
            } catch {}
          }, 0);

          return {
            focusSchedule: next,
            selectedAppIds: nextSelectedAppIds,
          };
        }),

      recordOpenAttempt: (appId) =>
        set((state) => {
          const stats = state.statsByApp[appId] ?? createEmptyStats();
          const prunedAttempts = pruneOpenAttempts(stats.openAttempts);
          return {
            statsByApp: {
              ...ensureStats(state.statsByApp, appId),
              [appId]: {
                ...stats,
                openAttempts: [...prunedAttempts, Date.now()],
              },
            },
          };
        }),

      recordPrevented: (appId) => {
        set((state) => {
          const stats = state.statsByApp[appId] ?? createEmptyStats();
          const today = getTodayString();
          const rawHistory = [...state.dailyPassHistory];
          const newHistory = pruneDailyPassHistory(rawHistory);
          const todayIndex = newHistory.findIndex((h) => h.date === today);
          if (todayIndex >= 0) {
            const currentPreventedByApp = newHistory[todayIndex].preventedByApp || {};
            newHistory[todayIndex] = {
              ...newHistory[todayIndex],
              preventedCount: (newHistory[todayIndex].preventedCount || 0) + 1,
              preventedByApp: {
                ...currentPreventedByApp,
                [appId]: (currentPreventedByApp[appId] || 0) + 1,
              },
            };
          } else {
            newHistory.push({
              date: today,
              passesUsed: 0,
              preventedCount: 1,
              preventedByApp: { [appId]: 1 },
            });
          }
          const newStatsByApp = {
            ...ensureStats(state.statsByApp, appId),
            [appId]: {
              ...stats,
              preventedCount: stats.preventedCount + 1,
            },
          };
          return {
            statsByApp: newStatsByApp,
            dailyPassHistory: newHistory,
          };
        });
        setTimeout(() => {
          try { get().updateStreaks(); } catch {}
          try { get().scheduleAchievementCheck(); } catch {}
        }, 0);
      },

      recordPassed: (appId) => {
        const granted = get().grantPass(appId);
        if (granted) {
          set((state) => {
            const stats = state.statsByApp[appId] ?? createEmptyStats();
            const today = getTodayString();
            const rawHistory = [...state.dailyPassHistory];
            const newHistory = pruneDailyPassHistory(rawHistory);
            const todayIndex = newHistory.findIndex((h) => h.date === today);
            if (todayIndex >= 0) {
              const currentPassesUsedByApp = newHistory[todayIndex].passesUsedByApp || {};
              newHistory[todayIndex] = {
                ...newHistory[todayIndex],
                passesUsed: newHistory[todayIndex].passesUsed + 1,
                passesUsedByApp: {
                  ...currentPassesUsedByApp,
                  [appId]: (currentPassesUsedByApp[appId] || 0) + 1,
                }
              };
            } else {
              newHistory.push({ 
                date: today, 
                passesUsed: 1, 
                passesUsedByApp: { [appId]: 1 } 
              });
            }
            return {
              statsByApp: {
                ...ensureStats(state.statsByApp, appId),
                [appId]: {
                  ...stats,
                  passedCount: stats.passedCount + 1,
                },
              },
              dailyPassHistory: newHistory,
            };
          });
          setTimeout(() => {
            try { get().updateStreaks(); } catch {}
            try { get().scheduleAchievementCheck(); } catch {}
          }, 0);
          return true;
        }
        return false;
      },

      recordBreathingCompleted: (appId) =>
        set((state) => {
          const stats = state.statsByApp[appId] ?? createEmptyStats();
          return {
            statsByApp: {
              ...ensureStats(state.statsByApp, appId),
              [appId]: {
                ...stats,
                breathingCompleted: stats.breathingCompleted + 1,
              },
            },
          };
        }),

      recordMindfulChoice: (appId) =>
        set((state) => {
          const stats = state.statsByApp[appId] ?? createEmptyStats();
          return {
            statsByApp: {
              ...ensureStats(state.statsByApp, appId),
              [appId]: {
                ...stats,
                mindfulChoices: stats.mindfulChoices + 1,
              },
            },
          };
        }),

      recordInterventionEvent: (rawEvent) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const event: InterventionEvent = { ...rawEvent, id };
        set((state) => {
          const currentEvents = state.interventionEvents || [];
          // Keep up to 500 events to manage storage size safely
          const newEvents = [...currentEvents.slice(-499), event];

          let newStatsByApp = state.statsByApp;
          let newLastIntentions = state.lastAppIntentions;
          if (rawEvent.reason && rawEvent.packageName) {
            const pkg = rawEvent.packageName;
            const reasonStr = rawEvent.reason.trim();
            if (reasonStr) {
              const currentStats = state.statsByApp[pkg] ?? createEmptyStats();
              const currentIntentions = currentStats.intentionsByReason || {};
              newStatsByApp = {
                ...ensureStats(state.statsByApp, pkg),
                [pkg]: {
                  ...currentStats,
                  intentionsByReason: {
                    ...currentIntentions,
                    [reasonStr]: (currentIntentions[reasonStr] || 0) + 1,
                  },
                },
              };
              newLastIntentions = {
                ...state.lastAppIntentions,
                [pkg]: reasonStr,
              };
            }
          }

          return {
            interventionEvents: newEvents,
            statsByApp: newStatsByApp,
            lastAppIntentions: newLastIntentions,
          };
        });
        return event;
      },

      setLastAppIntention: (appId, intention) => {
        if (!appId || !intention) return;
        set((s) => ({
          lastAppIntentions: {
            ...s.lastAppIntentions,
            [appId]: intention.trim(),
          },
        }));
      },

      getRecentEventsForApp: (appId, sinceMs) => {
        const events = get().interventionEvents || [];
        const cutoff = sinceMs ?? (Date.now() - 24 * 60 * 60 * 1000);
        return events.filter((e) => e.packageName === appId && e.timestamp >= cutoff);
      },

      startIntentionalSession: (appId, durationMinutes, reason) => {
        const state = get();
        const effectiveReason = reason && reason.trim() ? reason.trim() : (state.settings.antiScrollDefaultIntention || 'Message someone');
        const isMessageSomeone = effectiveReason.toLowerCase().includes('message');

        if (!isMessageSomeone) {
          const passesUsedToday = getPassesUsedToday(state.dailyPassHistory, appId);
          const appLimit = state.getAppPassLimit(appId);
          if (passesUsedToday >= appLimit && !state.hasActivePass(appId)) {
            return false;
          }
        }
        const now = Date.now();
        const durationMs = Math.max(1, durationMinutes) * 60 * 1000;
        const expiresAt = now + durationMs;

        set((s) => ({
          activeIntentionalSessions: {
            ...s.activeIntentionalSessions,
            [appId]: {
              startTime: now,
              expiresAt,
              extensionCount: 0,
              reason: effectiveReason,
            },
          },
          lastAppIntentions: {
            ...s.lastAppIntentions,
            [appId]: effectiveReason,
          },
          activePasses: { ...s.activePasses, [appId]: expiresAt },
        }));
        return true;
      },

      extendIntentionalSession: (appId, extensionMinutes) => {
        const current = get().activeIntentionalSessions[appId];
        const now = Date.now();
        const currentExpires = current ? Math.max(now, current.expiresAt) : now;
        const extensionMs = Math.max(1, extensionMinutes) * 60 * 1000;
        const newExpiresAt = currentExpires + extensionMs;
        const newExtensionCount = (current?.extensionCount || 0) + 1;

        set((s) => ({
          activeIntentionalSessions: {
            ...s.activeIntentionalSessions,
            [appId]: {
              startTime: current?.startTime || now,
              expiresAt: newExpiresAt,
              extensionCount: newExtensionCount,
            },
          },
          activePasses: { ...s.activePasses, [appId]: newExpiresAt },
        }));

        return { success: true, extensionCount: newExtensionCount };
      },

      getIntentionalSessionState: (appId) => {
        const session = get().activeIntentionalSessions[appId];
        if (!session) return null;
        if (session.expiresAt <= Date.now()) return null;
        return session;
      },

      grantPass: (appId) => {
        const state = get();
        const limitEnabled = state.settings?.dailyPassLimitEnabled !== false;
        const passesUsedToday = getPassesUsedToday(state.dailyPassHistory, appId);
        const appLimit = state.getAppPassLimit(appId);
        if (limitEnabled && passesUsedToday >= appLimit && !state.hasActivePass(appId)) {
          return false;
        }
        const now = Date.now();
        const passDurationMs = state.settings.passDurationMinutes * 60 * 1000;

        if (Platform.OS === 'android') {
          return true;
        }
        const expiresAt = now + passDurationMs;
        let canonical = appId;
        try {
          const { resolveCanonicalAppId } = require('../services/installedApps');
          canonical = resolveCanonicalAppId(appId) || appId;
        } catch {}

        set((s) => ({
          activePasses: {
            ...s.activePasses,
            [appId]: expiresAt,
            ...(canonical !== appId ? { [canonical]: expiresAt } : {}),
          },
        }));
        return true;
      },

      hasActivePass: (appId) => {
        if (Platform.OS === 'android') {
          return false;
        }
        if (!appId) return false;
        const now = Date.now();
        const active = get().activePasses;
        const directExpiry = active[appId];
        if (typeof directExpiry === 'number' && directExpiry > now) {
          return true;
        }
        try {
          const { resolveCanonicalAppId } = require('../services/installedApps');
          const canonical = resolveCanonicalAppId(appId);
          if (canonical && typeof active[canonical] === 'number' && active[canonical] > now) {
            return true;
          }
          for (const [key, expiry] of Object.entries(active)) {
            if (typeof expiry === 'number' && expiry > now && resolveCanonicalAppId(key) === canonical) {
              return true;
            }
          }
        } catch {}
        return false;
      },

      getStats: (appId) => get().statsByApp[appId] ?? createEmptyStats(),

      getOpensToday: (appId) => {
        if (!appId) return 0;
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const stats = get().getStats(appId);
        return (stats.openAttempts || []).filter((t) => typeof t === 'number' && t >= startOfToday).length;
      },

      getOpensLast24h: (appId) =>
        getOpensInLast24Hours(get().getStats(appId)),

      getOpensInWindow: (appId, windowMs) => {
        if (!appId) return 0;
        const safeWindow = typeof windowMs === 'number' && Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 0;
        const stats = get().getStats(appId);
        const cutoff = Date.now() - safeWindow;
        const attemptsInWindow = (stats.openAttempts || []).filter((t) => typeof t === 'number' && t >= cutoff).length;
        const openingEventsInWindow = get()
          .getRecentEventsForApp(appId, cutoff)
          .filter((e) => e.result === 'CLOSED' || e.result === 'PASSED' || e.result === 'CANCELLED')
          .length;
        return Math.max(attemptsInWindow, openingEventsInWindow);
      },

      getOpensLast30Min: (appId) => get().getOpensInWindow(appId, 30 * 60 * 1000),

      pruneExpiredPasses: () => {
        const now = Date.now();
        const nextPasses = Object.fromEntries(
          Object.entries(get().activePasses).filter(([, expiry]) => expiry > now),
        );
        set({ activePasses: nextPasses });
      },

      setInterceptedApp: (packageName: string, appName: string) => {
        set({ interceptedApp: { packageName, appName } });
      },

      clearInterceptedApp: () => {
        set({ interceptedApp: null });
      },

      updatePermissionStatus: (
        permission: 'usageStats' | 'overlay' | 'accessibility' | 'notifications',
        value: boolean
      ) => {
        set((state) => ({
          permissions: { ...state.permissions, [permission]: value },
        }));
      },

      completeOnboarding: () => {
        set({ onboardingComplete: true });
      },

      getTotalPrevented: () => {
        return Object.values(get().statsByApp).reduce((sum, s) => sum + s.preventedCount, 0);
      },

      getTotalPassed: () => {
        return Object.values(get().statsByApp).reduce((sum, s) => sum + s.passedCount, 0);
      },

      getTotalMinutesSaved: () => {
        const stats = get().statsByApp;
        let total = 0;
        for (const [pkg, s] of Object.entries(stats)) {
          const cat = getAppCategory(pkg);
          const perSession = CATEGORY_REALISTIC_MINUTES[cat] ?? 8;
          total += s.preventedCount * perSession;
        }
        return total > 0 ? total : get().getTotalPrevented() * 8;
      },

      getTotalBreathingCompleted: () => {
        return Object.values(get().statsByApp).reduce((sum, s) => sum + s.breathingCompleted, 0);
      },

      getTotalMindfulChoices: () => {
        return Object.values(get().statsByApp).reduce((sum, s) => sum + (s.mindfulChoices || 0), 0);
      },

      getDailyPassesRemaining: (appId: string) => {
        if (get().settings?.dailyPassLimitEnabled === false) {
          return 999;
        }
        const limit = get().getAppPassLimit(appId);
        const passesUsed = getPassesUsedToday(get().dailyPassHistory, appId);
        return Math.max(0, limit - passesUsed);
      },

      scheduleAchievementCheck: () => {
        if (pendingAchievementCheckTimer !== null) {
          clearTimeout(pendingAchievementCheckTimer);
        }
        pendingAchievementCheckTimer = setTimeout(() => {
          pendingAchievementCheckTimer = null;
          try { get().checkAndUnlockAchievements(); } catch {}
        }, ACHIEVEMENT_DEBOUNCE_MS);
      },

      pruneOldData: () => {
        set((state) => {
          const nextStats: Record<string, AppStats> = {};
          let changed = false;
          for (const [id, s] of Object.entries(state.statsByApp)) {
            const pruned = pruneOpenAttempts(s.openAttempts);
            if (pruned.length !== s.openAttempts.length) changed = true;
            nextStats[id] = { ...s, openAttempts: pruned };
          }
          const prunedHistory = pruneDailyPassHistory(state.dailyPassHistory);
          if (prunedHistory.length !== state.dailyPassHistory.length) changed = true;
          if (!changed) return {};
          return { statsByApp: nextStats, dailyPassHistory: prunedHistory };
        });
      },

      checkAndUnlockAchievements: () => {
        const state = get();
        const totalPrevented = state.getTotalPrevented();
        const totalBreathing = state.getTotalBreathingCompleted();
        const totalMindful = state.getTotalMindfulChoices();
        const totalAttempts = totalPrevented + state.getTotalPassed();
        const resistRate = totalAttempts > 0 ? totalPrevented / totalAttempts : 0;
        const streaks = state.streaks;
        const bestStreak = Math.max(streaks.currentStreak ?? 0, streaks.longestStreak ?? 0);

        const newAchievements = evaluateAchievements(state.achievements, {
          totalPrevented,
          totalBreathing,
          totalMindfulChoices: totalBreathing + totalMindful,
          totalAttempts,
          resistRate,
          bestStreak,
          dailyPassHistory: state.dailyPassHistory,
        });

        set({ achievements: newAchievements });
        return newAchievements.filter((a) => a.unlockedAt !== null);
      },

      updateStreaks: () => {
        set((state) => {
          const todayStr = getTodayString();
          const history = state.dailyPassHistory ?? [];
          if (history.length === 0) return {};

          const historyMap = new Map(history.map((h) => [h.date, h]));

          // 1. Calculate weeklyData for current week (Sun-Sat)
          const now = new Date();
          const currentDayOfWeek = now.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
          const sunday = new Date(now);
          sunday.setDate(now.getDate() - currentDayOfWeek);

          const newWeeklyData = [false, false, false, false, false, false, false];
          for (let i = 0; i < 7; i++) {
            const d = new Date(sunday);
            d.setDate(sunday.getDate() + i);
            const dStr = getTodayString(d);
            const entry = historyMap.get(dStr);
            newWeeklyData[i] = isDayStreakSuccessful(entry);
          }

          // 2. Calculate consecutive current streak
          let streakCount = 0;
          const sortedDates = history.map((h) => h.date).sort();
          const earliestDateStr = sortedDates[0];

          let checkDate = new Date();
          const todayEntry = historyMap.get(todayStr);
          const todayTotal = (todayEntry?.preventedCount ?? 0) + (todayEntry?.passesUsed ?? 0);

          // If today has open attempts but hasn't met the 30% threshold yet, check starting from yesterday
          if (todayTotal > 0 && !isDayStreakSuccessful(todayEntry)) {
            checkDate.setDate(checkDate.getDate() - 1);
          }

          for (let i = 0; i < 365; i++) {
            const dateStr = getTodayString(checkDate);
            if (dateStr < earliestDateStr) break;
            const entry = historyMap.get(dateStr);
            if (isDayStreakSuccessful(entry)) {
              streakCount++;
              checkDate.setDate(checkDate.getDate() - 1);
            } else {
              break;
            }
          }

          const newLongest = Math.max(state.streaks.longestStreak, streakCount);

          return {
            streaks: {
              currentStreak: streakCount,
              longestStreak: newLongest,
              lastActiveDate: todayStr,
              weeklyData: newWeeklyData,
            },
          };
        });
      },

      isStrictModeActive: (appId?: string) => {
        const state = get();
        if (appId) {
          if (typeof state.perAppStrictMode?.[appId] === 'boolean') {
            if (state.perAppStrictMode[appId]) return true;
          } else if (state.settings.strictMode) {
            return true;
          }
          if (state.focusSchedule?.sleepEnabled) {
            const appSleep = state.getAppSleepConfig(appId);
            if (
              appSleep.enabled &&
              isWithinSleepSchedule({
                ...state.focusSchedule,
                sleepEnabled: true,
                sleepStartHour: appSleep.startHour,
                sleepStartMinute: appSleep.startMinute,
                sleepEndHour: appSleep.endHour,
                sleepEndMinute: appSleep.endMinute,
              })
            ) {
              return true;
            }
          }
          if (state.focusSchedule?.enabled) {
            const appFocus = state.getAppFocusSchedule(appId);
            if (
              appFocus.enabled &&
              isWithinWorkSchedule({
                enabled: true,
                startHour: appFocus.startHour,
                startMinute: appFocus.startMinute,
                endHour: appFocus.endHour,
                endMinute: appFocus.endMinute,
                days: appFocus.days,
                appIds: [appId],
              })
            ) {
              return true;
            }
          }
          return false;
        }
        if (state.settings.strictMode) return true;
        const schedule = state.focusSchedule;
        if (!isWithinFocusSchedule(schedule)) return false;
        return (schedule.appIds ?? []).length > 0 || (state.selectedAppIds ?? []).length > 0;
      },
    }),
    {
      name: 'void-storage-v1',
      version: 3,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        selectedAppIds: state.selectedAppIds,
        statsByApp: state.statsByApp,
        activePasses: state.activePasses,
        activeIntentionalSessions: state.activeIntentionalSessions,
        interventionEvents: state.interventionEvents,
        settings: state.settings,
        appPassLimits: state.appPassLimits ?? {},
        perAppDurations: state.perAppDurations ?? {},
        perAppAntiScroll: state.perAppAntiScroll ?? {},
        perAppStrictMode: state.perAppStrictMode ?? {},
        perAppAlternatives: state.perAppAlternatives ?? {},
        perAppSleepSchedule: state.perAppSleepSchedule ?? {},
        perAppFocusSchedule: state.perAppFocusSchedule ?? {},
        perAppSleepConfig: state.perAppSleepConfig ?? {},
        streaks: state.streaks,
        achievements: state.achievements,
        dailyPassHistory: state.dailyPassHistory,
        onboardingComplete: state.onboardingComplete,
        focusSchedule: state.focusSchedule,
        lastAppIntentions: state.lastAppIntentions,
      }),
      onRehydrateStorage: () => (state) => {
        try {
          state?.setHydrated(true);
        } catch {}
        try {
          if (state && (!state.appPassLimits || typeof state.appPassLimits !== 'object')) {
            state.appPassLimits = {};
          }
        } catch {}
        try {
          if (state?.achievements) {
            state.achievements = normalizeAchievements(state.achievements);
          }
        } catch {}
        try {
          if (state?.selectedAppIds) {
            syncProtectedApps(state.selectedAppIds);
          }
        } catch {}
        try {
          if (state) {
            syncDetoxEnabled(state.settings ? state.settings.detoxEnabled !== false : true);
            syncStrictMode(!!state.settings.strictMode);
            if (state.focusSchedule) {
              state.focusSchedule = {
                ...DEFAULT_SCHEDULE,
                ...state.focusSchedule,
                days: Array.isArray(state.focusSchedule.days) && state.focusSchedule.days.length > 0
                  ? state.focusSchedule.days
                  : DEFAULT_SCHEDULE.days,
              };
              syncFocusSchedule(state.focusSchedule);
            }
            if (state.settings) {
              syncAntiScrollSettings({
                enabled: !!state.settings.antiScrollEnabled,
                maxScrollCount: state.settings.antiScrollMaxCount,
                defaultIntention: state.settings.antiScrollDefaultIntention,
                sessionDurationEnabled: state.settings.sessionDurationEnabled === true,
                dailyPassLimitEnabled: state.settings.dailyPassLimitEnabled === true,
                dmPassesPerHour: state.settings.dmPassesPerHour ?? 6,
                perAppMaxScrolls: state.perAppAntiScroll ?? {},
              });
            }
          }
        } catch {}
        try {
          setTimeout(() => {
            try { state?.pruneOldData?.(); } catch {}
          }, 1500);
        } catch {}
      },
      migrate: (persistedState: any, version) => {
        try {
          if (!persistedState) return undefined;
          setTimeout(() => {
            try { useVoidStore.getState().setHydrated(true); } catch {}
          }, 100);
          const nextState = persistedState as any;

          if (!nextState.appPassLimits || typeof nextState.appPassLimits !== 'object') {
            nextState.appPassLimits = {};
          }

          if (!Array.isArray(nextState.achievements) || version < 2) {
            nextState.achievements = normalizeAchievements(
              Array.isArray(nextState.achievements)
                ? nextState.achievements
                : DEFAULT_ACHIEVEMENTS.map((achievement) => ({ ...achievement })),
            );
          }

          if (version < 3 && nextState.focusSchedule) {
            const fs = nextState.focusSchedule;
            if (!Array.isArray(fs.appIds)) {
              fs.appIds = [];
            }
            if ('strictMode' in fs) {
              delete fs.strictMode;
            }
          }

          return nextState;
        } catch {
          return undefined;
        }
      },
    },
  ),
);
