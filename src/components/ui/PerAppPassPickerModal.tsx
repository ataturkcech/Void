import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  TextInput,
  Image,
  Vibration,
} from 'react-native';
import { Design } from '../../theme/design';
import { CircularTimePickerModal } from './CircularTimePickerModal';
import { MorphText } from './MorphText';
import { VoidBottomSheet } from './VoidBottomSheet';
import { getInstalledApps } from '../../services/installedApps';
import {
  InstalledApp,
  getAppCategory,
  APP_CATEGORY_META,
  getAppIconSource,
} from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';

type PerAppPassPickerModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function PerAppPassPickerModal({
  visible,
  onClose,
}: PerAppPassPickerModalProps) {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingApp, setEditingApp] = useState<{
    packageName: string;
    appName: string;
    currentLimit: number;
  } | null>(null);

  const selectedAppIds = useVoidStore((s) => s.selectedAppIds ?? []);
  const appPassLimits = useVoidStore((s) => s.appPassLimits ?? {});
  const defaultPassLimit = useVoidStore((s) => s.settings.dailyPassLimit);
  const setAppPassLimit = useVoidStore((s) => s.setAppPassLimit);
  const hapticFeedback = useVoidStore((s) => s.settings.hapticFeedback);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    getInstalledApps()
      .then((installed) => {
        if (cancelled) return;
        setApps(installed);
      })
      .catch(() => {
        if (!cancelled) setApps([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const triggerHaptic = useCallback(() => {
    if (hapticFeedback) {
      try {
        Vibration.vibrate(15);
      } catch {}
    }
  }, [hapticFeedback]);

  const protectedApps = useMemo(() => {
    return apps.filter((a) => selectedAppIds.includes(a.packageName));
  }, [apps, selectedAppIds]);

  const filteredApps = useMemo(() => {
    let list = protectedApps;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (a) => a.appName.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      return a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' });
    });
  }, [protectedApps, search]);

  const renderAppItem = useCallback(
    ({ item }: { item: InstalledApp }) => {
      const category = getAppCategory(item);
      const meta = APP_CATEGORY_META[category] ?? APP_CATEGORY_META.other;
      const hasIcon = !!item.icon && item.icon.length > 0;
      const customVal = appPassLimits[item.packageName];
      const isCustom = typeof customVal === 'number';
      const effectiveLimit = isCustom ? customVal : defaultPassLimit;

      return (
        <Pressable
          onPress={() => {
            triggerHaptic();
            if (editingApp?.packageName === item.packageName) {
              setEditingApp(null);
            } else {
              setEditingApp({
                packageName: item.packageName,
                appName: item.appName,
                currentLimit: effectiveLimit,
              });
            }
          }}
          style={({ pressed }) => [
            styles.appRow,
            pressed && styles.appRowPressed,
          ]}
          android_ripple={{ color: 'rgba(255,255,255,0.06)' }}
        >
          <View style={styles.appIconWrap}>
            {hasIcon ? (
              <Image
                source={getAppIconSource(item.icon!)}
                style={styles.appIcon}
                resizeMode="cover"
                fadeDuration={0}
              />
            ) : (
              <View style={[styles.fallbackIconWrap, { backgroundColor: `${meta.color}14` }]}>
                <Text style={[styles.fallbackLetter, { color: meta.color }]}>
                  {item.appName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.appName} numberOfLines={1}>
            {item.appName}
          </Text>
        </Pressable>
      );
    },
    [appPassLimits, defaultPassLimit, editingApp, triggerHaptic]
  );

  return (
    <VoidBottomSheet
      visible={visible}
      onClose={onClose}
      maxHeightRatio={0.88}
      sheetStyle={styles.sheetInner}
      overlay={
        editingApp ? (
          <CircularTimePickerModal
            visible={!!editingApp}
            title={`${editingApp.appName} Passes`}
            subtitle="Allowed intentional sessions per day"
            unit="passes"
            value={editingApp.currentLimit}
            min={0}
            max={50}
            step={1}
            presets={[0, 1, 2, 3, 5, 10, 15, 20]}
            useModal={false}
            onClose={() => setEditingApp(null)}
            onSave={(newVal) => {
              setAppPassLimit(editingApp.packageName, newVal);
              setEditingApp(null);
            }}
          />
        ) : null
      }
    >
      {({ dismiss, dragHandlers }) => {
        const handleDismiss = () => dismiss();
        return (
          <>
            <View {...dragHandlers}>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <Text style={styles.title}>Per-App Pass Limits</Text>
                  <Text style={styles.subtitle}>
                    Tap any app to set daily session passes
                  </Text>
                </View>
              </View>
            </View>

            {/* Global Default Banner */}
            <View style={styles.defaultBanner}>
              <Text style={styles.defaultBannerText}>
                Default allowance is{' '}
                <Text style={styles.defaultBannerHighlight}>{defaultPassLimit} passes/day</Text>. Tap an app to customize.
              </Text>
            </View>

            {/* Search */}
            {protectedApps.length > 0 && (
              <View style={styles.searchBar}>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search protected apps"
                  placeholderTextColor={Design.colors.textSubtle}
                  value={search}
                  onChangeText={setSearch}
                />
                {search !== '' && (
                  <Pressable onPress={() => setSearch('')} hitSlop={8} style={styles.clearSearchWrap}>
                    <Text style={styles.clearSearchText}>✕</Text>
                  </Pressable>
                )}
              </View>
            )}

            <FlatList
              data={loading ? [] : filteredApps}
              keyExtractor={(item) => item.packageName}
              renderItem={renderAppItem}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              ListEmptyComponent={
                loading ? (
                  <View style={styles.emptyContainer}>
                    <MorphText text="Loading protected apps" loadingDots style={styles.loadingText} />
                  </View>
                ) : protectedApps.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyTitle}>No Protected Apps</Text>
                    <Text style={styles.emptySubtitle}>
                      Add protected apps in the Apps tab to customize individual pass limits.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyTitle}>No Matching Apps</Text>
                    <Text style={styles.emptySubtitle}>
                      No apps match your search.
                    </Text>
                  </View>
                )
              }
            />

            <Pressable style={styles.doneBtn} onPress={handleDismiss}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </>
        );
      }}
    </VoidBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetInner: {
    paddingHorizontal: Design.spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Design.spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  defaultBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${Design.colors.accent}12`,
    borderWidth: 1,
    borderColor: `${Design.colors.accent}28`,
    borderRadius: Design.radius.md,
    paddingHorizontal: Design.spacing.md,
    paddingVertical: 9,
    marginBottom: Design.spacing.md,
  },
  defaultBannerText: {
    flex: 1,
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  defaultBannerHighlight: {
    color: Design.colors.accent,
    fontFamily: Design.fonts.semibold,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Design.spacing.sm,
    backgroundColor: Design.colors.glass,
    borderWidth: 1,
    borderColor: Design.colors.glassBorder,
    borderRadius: Design.radius.md,
    paddingHorizontal: Design.spacing.md,
    paddingVertical: 8,
    marginBottom: Design.spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: Design.colors.text,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    paddingVertical: 0,
  },
  clearSearchWrap: {
    paddingHorizontal: 4,
  },
  clearSearchText: {
    color: Design.colors.textMuted,
    fontSize: 13,
    fontFamily: Design.fonts.medium,
  },
  list: {
    maxHeight: 380,
  },
  listContent: {
    paddingVertical: 4,
  },
  separator: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 12,
    borderRadius: Design.radius.sm,
  },
  appRowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  appIconWrap: {
    width: 38,
    height: 38,
    borderRadius: Design.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  appIcon: {
    width: 38,
    height: 38,
    borderRadius: Design.radius.sm,
  },
  fallbackIconWrap: {
    width: 38,
    height: 38,
    borderRadius: Design.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLetter: {
    fontSize: 16,
    fontWeight: '700',
  },
  appName: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    flex: 1,
  },
  emptyContainer: {
    paddingVertical: 36,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
  },
  emptyTitle: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
  },
  emptySubtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    textAlign: 'center',
    maxWidth: 240,
    lineHeight: 16,
  },
  doneBtn: {
    marginTop: Design.spacing.md,
    backgroundColor: Design.colors.text,
    paddingVertical: 13,
    borderRadius: Design.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    color: Design.colors.bg,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
  },
});
