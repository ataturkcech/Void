import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '../src/components/ui/Screen';
import { GlassCard } from '../src/components/ui/Card';
import { AppPickerRow } from '../src/components/ui/AppPickerRow';
import { VoidIcon } from '../src/components/ui/VoidIcon';
import { MorphText } from '../src/components/ui/MorphText';
import { Design } from '../src/theme/design';
import { useVoidStore } from '../src/store/useVoidStore';
import { getInstalledApps } from '../src/services/installedApps';
import {
  InstalledApp,
  APP_CATEGORY_META,
  AppCategory,
  getAppCategory,
} from '../src/types/void';
import {
  openUsageStatsSettingsDirect,
  setupAppStateListener,
  checkAllPermissions,
} from '../src/services/permissions';

const CATEGORIES: (AppCategory | 'all')[] = [
  'all',
  'social',
  'entertainment',
  'games',
  'productivity',
  'shopping',
  'news',
  'other',
];

const ANDROID_CUTOUT_FALLBACK = 28;

export default function AppPickerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const contentPaddingTop = Design.spacing.md + topInset;
  const contentPaddingBottom = Design.spacing.xl + insets.bottom + 24;

  const loadApps = useCallback(async () => {
    setLoading(true);
    try {
      const perms = await checkAllPermissions();
      updatePermissionStatus('usageStats', perms.usageStats);
      updatePermissionStatus('overlay', perms.overlay);
      updatePermissionStatus('accessibility', perms.accessibility);
      updatePermissionStatus('notifications', perms.notifications);
      if (Platform.OS === 'android' && !perms.usageStats) {
        setApps([]);
        return;
      }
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
      acc[cat] =
        cat === 'all'
          ? apps.length
          : apps.filter((app) => getAppCategory(app) === cat).length;
      return acc;
    }, {});
  }, [apps]);

  const handleSelectCategoryPreset = (cat: AppCategory) => {
    const categoryApps = apps.filter((a) => getAppCategory(a) === cat);
    if (categoryApps.length > 0) {
      selectCategoryPreset(
        cat,
        categoryApps.map((a) => a.packageName)
      );
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  };

  const listHeader = (
    <>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={handleBack}
          activeOpacity={0.7}
          style={styles.backButton}
          hitSlop={12}
        >
          <VoidIcon name="chevron-left" size={22} color={Design.colors.text} />
          <Text style={styles.backButtonText}>Settings</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroHeader}>
          <View style={styles.heroText}>
            <Text style={styles.title}>Protected Apps</Text>
            <Text style={styles.subtitle}>
              {selectedAppIds.length} protected · {apps.length} available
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
            const meta =
              cat === 'all'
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
                <Text style={[styles.catLabel, active && styles.catLabelActive]}>
                  {meta.label}
                </Text>
                <Text style={[styles.catCount, active && styles.catCountActive]}>
                  {categoryCounts[cat] || 0}
                </Text>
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
    <>
      <Stack.Screen options={{ headerShown: false }} />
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
                  locked={isSelected}
                  onPress={() => {
                    if (!isSelected) {
                      toggleApp(item.packageName);
                    }
                  }}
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
                    Search works with both app names and package names. Select an app to guard it with Void.
                  </Text>
                </View>
              </View>
            ) : null
          }
          ListEmptyComponent={
            loading ? (
              <GlassCard padded={false} style={styles.emptyCard}>
                <View style={styles.loadingContainer}>
                  <ActivityIndicator color={Design.colors.accent} size="small" />
                  <MorphText text="Loading installed apps" loadingDots style={styles.loadingText} />
                </View>
              </GlassCard>
            ) : Platform.OS === 'android' && !permissions.usageStats ? (
              <GlassCard padded={false} style={styles.emptyCard}>
                <View style={styles.permissionGate}>
                  <View style={styles.permIconWrap}>
                    <VoidIcon name="shield" size={28} color={Design.colors.warning} />
                  </View>
                  <Text style={styles.permTitle}>Usage Access Needed</Text>
                  <Text style={styles.permSubtitle}>
                    Grant usage access permission so Void can list and protect your apps.
                  </Text>
                  <TouchableOpacity
                    onPress={openUsageStatsSettingsDirect}
                    activeOpacity={0.8}
                    style={styles.permButton}
                  >
                    <Text style={styles.permButtonText}>Open Settings</Text>
                    <VoidIcon name="arrow-right" size={16} color="#000000" />
                  </TouchableOpacity>
                </View>
              </GlassCard>
            ) : (
              <GlassCard padded={false} style={styles.emptyCard}>
                <View style={styles.emptyContainer}>
                  <VoidIcon name="smartphone" size={32} color={Design.colors.textMuted} />
                  <Text style={styles.emptyTitle}>No apps found</Text>
                  <Text style={styles.emptySubtitle}>
                    {search ? 'Try a different search query' : 'No installed apps detected'}
                  </Text>
                </View>
              </GlassCard>
            )
          }
        />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: 0,
    marginBottom: Design.spacing.md,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Design.radius.pill,
    backgroundColor: Design.colors.surface,
    borderWidth: 1,
    borderColor: Design.colors.border,
    alignSelf: 'flex-start',
  },
  backButtonText: {
    color: Design.colors.text,
    fontFamily: Design.fonts.medium,
    fontSize: 14,
  },
  hero: {
    marginBottom: Design.spacing.md,
  },
  heroHeader: {
    marginBottom: Design.spacing.sm,
  },
  heroText: {
    gap: 4,
  },
  title: {
    color: Design.colors.text,
    fontFamily: Design.fonts.bold,
    fontSize: 26,
    letterSpacing: -0.5,
  },
  subtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Design.colors.surface,
    borderRadius: Design.radius.md,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Design.colors.border,
    marginBottom: Design.spacing.sm,
    height: 48,
  },
  searchInput: {
    flex: 1,
    color: Design.colors.text,
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    paddingVertical: 8,
  },
  clearSearchWrap: {
    padding: 6,
  },
  clearSearchText: {
    color: Design.colors.textMuted,
    fontSize: 14,
  },
  categoriesScroll: {
    gap: 8,
    paddingVertical: 4,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Design.radius.pill,
    backgroundColor: Design.colors.surface,
    borderWidth: 1,
    borderColor: Design.colors.border,
  },
  catChipActive: {
    backgroundColor: Design.colors.surfaceElevated,
    borderColor: Design.colors.accent,
  },
  catLabel: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  catLabelActive: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
  },
  catCount: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.regular,
    fontSize: 11,
  },
  catCountActive: {
    color: Design.colors.textMuted,
  },
  presetsRow: {
    marginBottom: Design.spacing.md,
    gap: 8,
  },
  presetsTitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.medium,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Design.radius.pill,
    borderWidth: 1,
    marginRight: 8,
  },
  presetDanger: {
    backgroundColor: 'rgba(255, 69, 58, 0.12)',
    borderColor: 'rgba(255, 69, 58, 0.3)',
  },
  presetText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 0,
  },
  listGap: {
    height: 10,
  },
  rowCard: {
    overflow: 'hidden',
    borderRadius: 16,
  },
  emptyCard: {
    marginVertical: Design.spacing.lg,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 14,
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 16,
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
    color: '#080707',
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
  },
});

