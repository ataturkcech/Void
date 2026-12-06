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
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
  cancelAnimation,
} from 'react-native-reanimated';
import { Design } from '../../theme/design';
import { VoidIcon } from './VoidIcon';
import { AppPickerRow } from './AppPickerRow';
import { getInstalledApps } from '../../services/installedApps';
import type { InstalledApp } from '../../types/void';

import { openUsageStatsSettingsDirect } from '../../services/permissions';

const INITIAL_OFFSET = 600;
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);

type FocusScheduleAppPickerModalProps = {
  visible: boolean;
  selectedAppIds: string[];
  protectedAppIds: string[];
  onClose: () => void;
  onToggleApp: (appId: string) => void;
};

export function FocusScheduleAppPickerModal({
  visible,
  selectedAppIds,
  protectedAppIds,
  onClose,
  onToggleApp,
}: FocusScheduleAppPickerModalProps) {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const backdropOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(INITIAL_OFFSET);
  const isClosingRef = useRef(false);
  const prevVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      isClosingRef.current = false;
      backdropOpacity.value = 0;
      sheetTranslateY.value = INITIAL_OFFSET;
      backdropOpacity.value = withTiming(1, { duration: 320, easing: EASY_EASE });
      sheetTranslateY.value = withTiming(0, { duration: 340, easing: EASY_EASE });
    }
    prevVisibleRef.current = visible;
  }, [visible, backdropOpacity, sheetTranslateY]);

  const handleDismiss = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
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

  useEffect(() => {
    if (!visible) setSearch('');
  }, [visible]);

  const filteredApps = useMemo(() => {
    let list = apps;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (a) => `${a.appName} ${a.packageName}`.toLowerCase().includes(q),
      );
    }
    return [...list].sort((a, b) => {
      const aScheduled = selectedAppIds.includes(a.packageName) ? 1 : 0;
      const bScheduled = selectedAppIds.includes(b.packageName) ? 1 : 0;
      if (aScheduled !== bScheduled) return bScheduled - aScheduled;
      const aProtected = protectedAppIds.includes(a.packageName) ? 1 : 0;
      const bProtected = protectedAppIds.includes(b.packageName) ? 1 : 0;
      if (aProtected !== bProtected) return bProtected - aProtected;
      return a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' });
    });
  }, [apps, protectedAppIds, search, selectedAppIds]);

  const renderItem = useCallback(
    ({ item }: { item: InstalledApp }) => (
      <AppPickerRow
        app={item}
        selected={selectedAppIds.includes(item.packageName)}
        onPress={() => onToggleApp(item.packageName)}
      />
    ),
    [selectedAppIds, onToggleApp],
  );

  return (
    <Modal visible={visible} animationType="none" transparent onRequestClose={handleDismiss}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleDismiss} />
        </Animated.View>
        <Animated.View style={[styles.sheet, sheetStyle]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>Schedule apps</Text>
              <Text style={styles.subtitle}>
                Selected apps automatically activate strict mode during schedule hours
              </Text>
            </View>
            <Pressable onPress={handleDismiss} style={styles.closeBtn} hitSlop={12}>
              <VoidIcon name="x" size={18} color={Design.colors.textMuted} />
            </Pressable>
          </View>

          <View style={styles.searchBar}>
            <VoidIcon name="search" size={16} color={Design.colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search all installed apps"
              placeholderTextColor={Design.colors.textSubtle}
              value={search}
              onChangeText={setSearch}
            />
          </View>

          <Text style={styles.countLabel}>
            {selectedAppIds.length} scheduled · {apps.length} installed apps
          </Text>

          <FlatList
            data={loading ? [] : filteredApps}
            keyExtractor={(item) => item.packageName}
            renderItem={renderItem}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              loading ? (
                <Text style={styles.loadingText}>Loading apps...</Text>
              ) : apps.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>Usage Access Required</Text>
                  <Text style={styles.emptySubtitle}>
                    Grant Usage Access permission to view and schedule installed apps.
                  </Text>
                  <Pressable
                    style={styles.permBtn}
                    onPress={async () => {
                      await openUsageStatsSettingsDirect();
                    }}
                  >
                    <Text style={styles.permBtnText}>Grant Permission</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.loadingText}>No apps match your search</Text>
              )
            }
          />

          <Pressable style={styles.doneBtn} onPress={handleDismiss}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 4, 6, 0.55)',
  },
  sheet: {
    backgroundColor: Design.colors.surfaceSolid,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: Design.colors.glassBorder,
    paddingHorizontal: Design.spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '85%',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Design.colors.borderStrong,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Design.spacing.md,
    marginBottom: Design.spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 4,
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
    lineHeight: 17,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Design.colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginBottom: Design.spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: Design.colors.text,
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    paddingVertical: 0,
  },
  countLabel: {
    color: Design.colors.textSubtle,
    fontFamily: Design.fonts.medium,
    fontSize: 11,
    marginBottom: Design.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  list: {
    flexGrow: 0,
    maxHeight: 340,
  },
  listContent: {
    paddingBottom: Design.spacing.sm,
  },
  loadingText: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  empty: {
    alignItems: 'center',
    gap: Design.spacing.sm,
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 15,
    marginTop: 4,
  },
  emptySubtitle: {
    color: Design.colors.textMuted,
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  permBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  permBtnText: {
    color: '#000000',
    fontFamily: Design.fonts.semibold,
    fontSize: 13,
  },
  doneBtn: {
    marginTop: Design.spacing.md,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${Design.colors.accent}22`,
    borderWidth: 1,
    borderColor: `${Design.colors.accent}44`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    color: Design.colors.text,
    fontFamily: Design.fonts.semibold,
    fontSize: 14,
  },
});
