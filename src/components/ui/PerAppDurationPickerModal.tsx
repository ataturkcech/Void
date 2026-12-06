import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  FlatList,
  TextInput,
  Platform,
  Image,
  Vibration,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  cancelAnimation,
} from 'react-native-reanimated';
import { Design } from '../../theme/design';
import { CircularTimePickerModal } from './CircularTimePickerModal';
import { MorphText } from './MorphText';
import { getInstalledApps, prettifyFallbackName } from '../../services/installedApps';
import {
  InstalledApp,
  getAppIconSource,
} from '../../types/void';
import { useVoidStore } from '../../store/useVoidStore';

const INITIAL_OFFSET = 600;
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);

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

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(INITIAL_OFFSET);
  const prevVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      backdropOpacity.value = 0;
      sheetTranslateY.value = INITIAL_OFFSET;
      backdropOpacity.value = withTiming(1, { duration: 240, easing: EASY_EASE });
      sheetTranslateY.value = withTiming(0, { duration: 280, easing: EASY_EASE });
    }
    prevVisibleRef.current = visible;
  }, [visible, backdropOpacity, sheetTranslateY]);

  const handleDismiss = useCallback(() => {
    cancelAnimation(backdropOpacity);
    cancelAnimation(sheetTranslateY);
    backdropOpacity.value = withTiming(0, { duration: 180, easing: EASY_EASE });
    sheetTranslateY.value = withTiming(INITIAL_OFFSET, { duration: 200, easing: EASY_EASE });
    setTimeout(() => {
      onClose();
    }, 190);
  }, [backdropOpacity, sheetTranslateY, onClose]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetTranslateY.value }],
  }));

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

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleDismiss}>
      <View style={styles.overlay}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />
        </Animated.View>

        <Animated.View style={[styles.sheet, sheetStyle]}>
          <View style={styles.dragHandleContainer}>
            <View style={styles.dragHandle} />
          </View>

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
        </Animated.View>
      </View>

      {/* Editing Dialog for duration */}
      {editingApp && (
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
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  sheet: {
    backgroundColor: '#161616',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    maxHeight: '80%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  dragHandleContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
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
    borderColor: 'rgba(255, 255, 255, 0.08)',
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
    borderColor: 'rgba(255, 255, 255, 0.06)',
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
