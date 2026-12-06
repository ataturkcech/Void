import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TouchableOpacity, TextInput, FlatList, Platform } from 'react-native';
import { Screen } from '../../src/components/ui/Screen';
import { GlassCard } from '../../src/components/ui/Card';
import { AppPickerRow } from '../../src/components/ui/AppPickerRow';
import { Design } from '../../src/theme/design';
import { useVoidStore } from '../../src/store/useVoidStore';
import { getInstalledApps } from '../../src/services/installedApps';
import { InstalledApp, APP_CATEGORY_META, AppCategory, getAppCategory } from '../../src/types/void';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  openUsageStatsSettingsDirect,
  setupAppStateListener,
  checkAllPermissions,
} from '../../src/services/permissions';

const CATEGORIES: (AppCategory | 'all')[] = ['all', 'social', 'entertainment', 'games', 'productivity', 'shopping', 'news', 'other'];

const ANDROID_CUTOUT_FALLBACK = 28;

export default function AppsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = (Platform.OS === 'ios' ? 49 : 56) + Math.max(insets.bottom, 0);
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<AppCategory | 'all'>('all');

  const selectedAppIds = useVoidStore((s) => s.selectedAppIds ?? []);
  const permissions = useVoidStore((s) => s.permissions);
  const updatePermissionStatus = useVoidStore((s) => s.updatePermissionStatus);
  const toggleApp = useVoidStore((s) => s.toggleApp);
  const clearAllApps = useVoidStore((s) => s.clearAllApps);
  const selectCategoryPreset = useVoidStore((s) => s.selectCategoryPreset);

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? ANDROID_CUTOUT_FALLBACK : 0,
  );
  const contentPaddingTop = Design.spacing.lg + topInset;
  const contentPaddingBottom = Design.spacing.lg + tabBarHeight + 16;

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const perms = await checkAllPermissions();
      updatePermissionStatus('usageStats', perms.usageStats);
      updatePermissionStatus('overlay', perms.overlay);
      updatePermissionStatus('accessibility', perms.accessibility);
      updatePermissionStatus('notifications', perms.notifications);
      const installedApps = await getInstalledApps();
      setApps(installedApps);
    } catch (error) {
      console.error('Failed to load installed apps:', error);
    } finally {
      setLoading(false);
    }
  }, [updatePermissionStatus]);

  useEffect(() => {
    loadApps();
    const cleanup = setupAppStateListener((perms) => {
      updatePermissionStatus('usageStats', perms.usageStats);
      updatePermissionStatus('overlay', perms.overlay);
      updatePermissionStatus('accessibility', perms.accessibility);
      updatePermissionStatus('notifications', perms.notifications);
      void loadApps();
    });
    return cleanup;
  }, [loadApps, updatePermissionStatus]);

  const filteredApps = useMemo(() => {
    let filtered = apps;
    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (a) => `${a.appName} ${a.packageName}`.toLowerCase().includes(q)
      );
    }
    if (activeCategory !== 'all') {
      filtered = filtered.filter((a) => getAppCategory(a) === activeCategory);
    }
    return [...filtered].sort((a, b) => {
      const aSelected = selectedAppIds.includes(a.packageName) ? 1 : 0;
      const bSelected = selectedAppIds.includes(b.packageName) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      return a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' });
    });
  }, [activeCategory, apps, search, selectedAppIds]);

  const categoryCounts = useMemo(() => {
    return CATEGORIES.reduce<Record<string, number>>((acc, cat) => {
      acc[cat] = cat === 'all'
        ? apps.length
        : apps.filter((app) => getAppCategory(app) === cat).length;
      return acc;
    }, {});
  }, [apps]);

  const handleSelectCategoryPreset = (cat: AppCategory) => {
    const categoryApps = apps.filter((a) => getAppCategory(a) === cat);
    if (categoryApps.length > 0) {
      selectCategoryPreset(cat, categoryApps.map((a) => a.packageName));
    }
  };

  const listHeader = (
    <>
      <View style={styles.hero}>
        <View style={styles.heroHeader}>
          <View style={styles.heroText}>
            <Text style={styles.title}>Your Apps</Text>
            <Text style={styles.subtitle}>
              {selectedAppIds.length} protected · {apps.length} installed
            </Text>
          </View>
        </View>

        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search apps or package name"
            placeholderTextColor={Design.colors.textSubtle}
            value={search}
            onChangeText={setSearch}
          />
          {search !== '' && (
            <Pressable onPress={() => setSearch('')} style={styles.clearSearchWrap}>
              <Text style={styles.clearSearchText}>✕</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesScroll}
        >
          {CATEGORIES.map((cat) => {
            const meta = cat === 'all'
              ? { label: 'All', icon: 'grid', color: Design.colors.textMuted }
              : APP_CATEGORY_META[cat as AppCategory];
            const active = activeCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setActiveCategory(cat)}
                activeOpacity={0.7}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catLabel, active && styles.catLabelActive]}>{meta.label}</Text>
                <Text style={[styles.catCount, active && styles.catCountActive]}>{categoryCounts[cat]}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.presetsRow}>
        <Text style={styles.presetsTitle}>Quick select</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {(['social', 'games', 'entertainment'] as AppCategory[]).map((cat) => {
            const meta = APP_CATEGORY_META[cat];
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => handleSelectCategoryPreset(cat)}
                activeOpacity={0.7}
                style={[
                  styles.presetChip,
                  { backgroundColor: `${meta.color}15`, borderColor: `${meta.color}35` },
                ]}
              >
                <Text style={[styles.presetText, { color: meta.color }]}>
                  All {meta.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          {selectedAppIds.length > 0 && (
            <TouchableOpacity
              onPress={() => clearAllApps()}
              activeOpacity={0.7}
              style={[styles.presetChip, styles.presetDanger]}
            >
              <Text style={[styles.presetText, { color: Design.colors.danger }]}>
                Clear
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>
    </>
  );

  return (
    <Screen scrollable={false}>
      <FlatList
        data={loading ? [] : filteredApps}
        style={styles.list}
        keyExtractor={(item) => item.packageName}
        renderItem={({ item }) => {
          const isSelected = selectedAppIds.includes(item.packageName);

          return (
            <GlassCard padded={false} style={styles.rowCard}>
              <AppPickerRow
                app={item}
                selected={isSelected}
                onPress={() => toggleApp(item.packageName)}
              />
            </GlassCard>
          );
        }}
        ListHeaderComponent={listHeader}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.listContent,
          { paddingTop: contentPaddingTop, paddingBottom: contentPaddingBottom },
        ]}
        ItemSeparatorComponent={() => <View style={styles.listGap} />}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={50}
        windowSize={11}
        removeClippedSubviews={Platform.OS === 'android'}
        ListFooterComponent={
          !loading && filteredApps.length > 0 ? (
            <View style={styles.footerHint}>
              <View style={styles.footerHintInner}>
                <Text style={styles.footerText}>
                  Search works with both app names and package names, so harder-to-label apps are easier to find.
                </Text>
              </View>
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <GlassCard padded={false} style={styles.emptyCard}>
              <View style={styles.loading}>
                <Text style={styles.loadingText}>Loading apps...</Text>
              </View>
            </GlassCard>
          ) : !permissions.usageStats && Platform.OS === 'android' ? (
            <GlassCard padded={false} style={styles.emptyCard}>
              <View style={styles.permissionGate}>
                <Text style={styles.permTitle}>Usage Access Required</Text>
                <Text style={styles.permSubtitle}>
                  Void needs permission to view installed apps on your device to protect your screen time. Everything stays 100% on device.
                </Text>
                <TouchableOpacity
                  onPress={async () => {
                    await openUsageStatsSettingsDirect();
                  }}
                  activeOpacity={0.8}
                  style={styles.permButton}
                >
                  <Text style={styles.permButtonText}>Grant Usage Access</Text>
                </TouchableOpacity>
              </View>
            </GlassCard>
          ) : (
            <GlassCard padded={false} style={styles.emptyCard}>
              <View style={styles.emptyList}>
                <Text style={styles.emptyTitle}>No apps found</Text>
                <Text style={styles.emptySubtitle}>
                  {search ? 'Try another search term' : 'Install some apps to get started'}
                </Text>
              </View>
            </GlassCard>
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: Design.spacing.lg,
  },
  hero: {
    gap: Design.spacing.lg,
    marginBottom: Design.spacing.md,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Design.spacing.md,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: Design.radius.lg,
    backgroundColor: `${Design.colors.accent}18`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    gap: 2,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 24,
    letterSpacing: -0.6,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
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
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    color: Design.colors.text,
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    paddingVertical: 0,
  },
  clearSearchWrap: {
    paddingHorizontal: 6,
  },
  clearSearchText: {
    color: Design.colors.textMuted,
    fontSize: 13,
    fontFamily: Design.fonts.medium,
  },
  categoriesScroll: {
    gap: Design.spacing.sm,
    paddingVertical: 2,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Design.spacing.md,
    paddingVertical: 8,
    borderRadius: Design.radius.pill,
    backgroundColor: Design.colors.glass,
    borderWidth: 1,
    borderColor: Design.colors.glassBorder,
  },
  catChipActive: {
    backgroundColor: `${Design.colors.accent}18`,
    borderColor: `${Design.colors.accent}40`,
  },
  catLabel: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
  },
  catLabelActive: {
    color: Design.colors.accent,
  },
  catCount: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.regular,
    fontSize: 11,
    backgroundColor: Design.colors.glassStrong,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: Design.radius.pill,
  },
  catCountActive: {
    backgroundColor: `${Design.colors.accent}25`,
    color: Design.colors.accent,
  },
  presetsRow: {
    gap: Design.spacing.sm,
    marginBottom: Design.spacing.md,
  },
  presetsTitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Design.radius.pill,
    borderWidth: 1,
    marginRight: 8,
  },
  presetDanger: {
    backgroundColor: `${Design.colors.danger}10`,
    borderColor: `${Design.colors.danger}25`,
  },
  presetText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 12,
  },
  rowCard: {
    marginHorizontal: 0,
    borderRadius: 16,
    overflow: 'hidden',
  },
  listGap: {
    height: 10,
  },
  loading: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
  },
  emptyCard: {
    marginTop: Design.spacing.sm,
  },
  emptyList: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: Design.spacing.sm,
  },
  emptyTitle: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
    marginTop: 8,
  },
  emptySubtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  permissionGate: {
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 12,
  },
  permIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#1E1E1E',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permTitle: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 18,
    textAlign: 'center',
  },
  permSubtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 280,
  },
  permButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FCFBFD',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 8,
  },
  permButtonText: {
    color: '#010101',
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
  },
  footerHint: {
    marginTop: Design.spacing.lg,
  },
  footerHintInner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  footerText: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    flex: 1,
  },
});
