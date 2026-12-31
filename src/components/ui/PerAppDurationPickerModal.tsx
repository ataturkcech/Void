import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  TextInput,
  Platform,
  Image,
  Vibration,
} from 'react-native';
import { Design } from '../../theme/design';
import { CircularTimePickerModal } from './CircularTimePickerModal';
import { MorphText } from './MorphText';
import { VoidBottomSheet } from './VoidBottomSheet';
import { getInstalledApps, prettifyFallbackName } from '../../services/installedApps';
import {
  InstalledApp,
  getAppIconSource,
} from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';

type PerAppDurationPickerModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function PerAppDurationPickerModal({
  visible,
  onClose,
}: PerAppDurationPickerModalProps) {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingApp, setEditingApp] = useState<{
    packageName: string;
    appName: string;
    currentDuration: number;
  } | null>(null);

  const selectedAppIds = useVoidStore((s) => s.selectedAppIds ?? []);
  const perAppDurations = useVoidStore((s) => s.perAppDurations ?? {});
  const defaultDuration = useVoidStore((s) => s.settings.passDurationMinutes);
  const setAppDuration = useVoidStore((s) => s.setAppDuration);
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

  const appMap = useMemo(() => {
    const map = new Map<string, InstalledApp>();
    apps.forEach((a) => map.set(a.packageName, a));
    return map;
  }, [apps]);

  const protectedAppsData = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = selectedAppIds.map((pkg) => {
      const app = appMap.get(pkg);
      const appName = app?.appName || prettifyFallbackName(pkg);
      const icon = app?.icon || null;
      const customDuration = perAppDurations[pkg];
      const duration = typeof customDuration === 'number' ? customDuration : defaultDuration;
      const isCustom = typeof customDuration === 'number';
      return {
        packageName: pkg,
        appName,
        icon,
        duration,
        isCustom,
      };
    });

    if (!q) return list;
    return list.filter((item) =>
      item.appName.toLowerCase().includes(q) || item.packageName.toLowerCase().includes(q)
    );
  }, [selectedAppIds, appMap, perAppDurations, defaultDuration, search]);

  return (
    <VoidBottomSheet
      visible={visible}
      onClose={onClose}
      maxHeightRatio={0.8}
      overlay={
        editingApp ? (
          <CircularTimePickerModal
            visible={!!editingApp}
            title={`${editingApp.appName} duration`}
            unit="minutes"
            value={editingApp.currentDuration}
            min={1}
            max={60}
            step={1}
            presets={[5, 10, 15, 20, 30, 45, 60]}
            useModal={false}
            onClose={() => setEditingApp(null)}
            onSave={(newVal) => {
              setAppDuration(editingApp.packageName, newVal);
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
                <View style={styles.headerTitleWrap}>
                  <Text style={styles.title}>Session duration</Text>
                  <Text style={styles.subtitle}>
                    Custom durations per protected app (default: {defaultDuration} min)
                  </Text>
                </View>
                <Pressable
                  style={styles.closeBtn}
                  onPress={handleDismiss}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Text style={styles.closeBtnText}>✕</Text>
                </Pressable>
              </View>
            </View>

            {/* Search bar */}
            <View style={styles.searchBar}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search protected apps..."
                placeholderTextColor="#A6A1A1"
                value={search}
                onChangeText={setSearch}
                clearButtonMode="while-editing"
              />
            </View>

            {/* App list */}
            <FlatList
              data={protectedAppsData}
              keyExtractor={(item) => item.packageName}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const iconSource = item.icon ? getAppIconSource(item.icon) : undefined;
                return (
                  <Pressable
                    style={({ pressed }) => [styles.appRow, pressed && styles.appRowPressed]}
                    onPress={() => {
                      triggerHaptic();
                      setEditingApp({
                        packageName: item.packageName,
                        appName: item.appName,
                        currentDuration: item.duration,
                      });
                    }}
                    accessibilityRole="button"
                  >
                    <View style={styles.iconContainer}>
                      {iconSource ? (
                        <Image source={iconSource} style={styles.appIcon} fadeDuration={0} />
                      ) : (
                        <View style={styles.fallbackIcon}>
                          <Text style={styles.fallbackLetter}>
                            {item.appName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.appInfo}>
                      <Text style={styles.appName} numberOfLines={1}>
                        {item.appName}
                      </Text>
                      <Text style={styles.appStatus}>
                        {item.isCustom ? 'Custom' : 'Default'}
                      </Text>
                    </View>

                    <View style={styles.badgeWrap}>
                      <View style={[styles.badge, item.isCustom && styles.badgeCustom]}>
                        <Text style={[styles.badgeText, item.isCustom && styles.badgeTextCustom]}>
                          {item.duration} min
                        </Text>
                      </View>
                      <Text style={styles.chevron}>›</Text>
                    </View>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  {loading ? (
                    <MorphText text="Loading apps" loadingDots style={styles.emptyText} />
                  ) : (
                    <Text style={styles.emptyText}>
                      {selectedAppIds.length === 0
                        ? 'No apps currently protected.'
                        : 'No matching apps found.'}
                    </Text>
                  )}
                </View>
              }
            />
          </>
        );
      }}
    </VoidBottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  headerTitleWrap: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontFamily: Design.fonts.semibold,
    fontSize: 18,
    color: '#FCFBFD',
  },
  subtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#A6A1A1',
  },
  closeBtn: {
    padding: 6,
  },
  closeBtnText: {
    fontSize: 18,
    color: '#A6A1A1',
  },
  searchBar: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
  },
  searchInput: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#FCFBFD',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 8,
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  appRowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 9,
    overflow: 'hidden',
    marginRight: 12,
  },
  appIcon: {
    width: 36,
    height: 36,
  },
  fallbackIcon: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackLetter: {
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    color: '#FCFBFD',
  },
  appInfo: {
    flex: 1,
    gap: 2,
  },
  appName: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
  },
  appStatus: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#A6A1A1',
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  badgeCustom: {
    backgroundColor: 'rgba(143, 160, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 255, 0.35)',
  },
  badgeText: {
    fontFamily: Design.fonts.medium,
    fontSize: 12.5,
    color: '#A6A1A1',
  },
  badgeTextCustom: {
    color: '#8FA0FF',
    fontFamily: Design.fonts.semibold,
  },
  chevron: {
    fontSize: 18,
    color: '#A6A1A1',
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: Design.fonts.regular,
    fontSize: 13.5,
    color: '#A6A1A1',
  },
});
