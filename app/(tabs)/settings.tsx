import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TouchableOpacity,
  Platform,
  BackHandler,
  Linking,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import {
  ChevronLeft,
  ChevronRight,
  Wind,
  Clock3,
  Target,
  Package,
  MessageCircle,
  Zap,
  TrendingUp,
  Briefcase,
  Moon,
  Smartphone,
  Settings2,
  Info,
  HelpCircle,
  Calendar,
  Layers,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  Sparkles,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Screen } from '../../src/components/ui/Screen';
import { Toggle } from '../../src/components/ui/Toggle';
import { VoidDialogModal, type VoidDialogAction } from '../../src/components/ui/VoidDialogModal';
import { Design } from '../../src/theme/design';
import { useVoidStore } from '../../src/store/useVoidStore';
import {
  CircularTimePickerModal,
  PickerUnit,
} from '../../src/components/ui/CircularTimePickerModal';
import { FocusScheduleAppPickerModal } from '../../src/components/ui/FocusScheduleAppPickerModal';
import { ActiveDaysPickerModal } from '../../src/components/ui/ActiveDaysPickerModal';
import { PerAppPassPickerModal } from '../../src/components/ui/PerAppPassPickerModal';
import { PerAppDurationPickerModal } from '../../src/components/ui/PerAppDurationPickerModal';
import { CustomOpeningReasonsModal } from '../../src/components/ui/CustomOpeningReasonsModal';
import {
  DEFAULT_OPENING_REASON_RULES,
  getOpeningReasonRule,
  type OpeningReasonRule,
} from '../../src/types/void';
import { SettingsGuideModal } from '../../src/components/ui/SettingsGuideModal';
import {
  checkAllPermissions,
  setupAppStateListener,
  openUsageStatsSettingsDirect,
  openAccessibilitySettingsDirect,
  openOverlaySettingsDirect,
  openAppSettings,
} from '../../src/services/permissions';
import {
  openScreenTimeSettings,
  openShortcutsApp,
  getIOSDetoxSetupInstructions,
} from '../../src/services/iosScreenTime';
import {
  getDeviceOemInfo,
  openOemAutostartSettings,
  openBackgroundPopupSettings,
  type DeviceOemInfo,
} from '../../src/services/nativeVoid';
import { useScrollNavBar } from '../../src/hooks/useScrollNavBar';

type SubSection = 'focusSchedule' | 'sleepSchedule' | 'system' | 'openingReasons';

type PickerConfig = {
  type:
    | 'passDurationMinutes'
    | 'breathingSeconds'
    | 'dailyPassLimit'
    | 'startHour'
    | 'endHour'
    | 'sleepStartHour'
    | 'sleepEndHour'
    | 'antiScrollMaxCount'
    | 'reasonExtendMinutes';
  reason?: string;
  title: string;
  subtitle: string;
  unit: PickerUnit;
  value: number;
  initialMinute?: number;
  min: number;
  max: number;
  step: number;
  presets: number[];
} | null;

const easyEase = Easing.bezier(0.25, 0.1, 0.25, 1.0);

/* -------------------------------------------------------------------------- */
/* Grouped Card & Item Components (Matching Reference Layout)                 */
/* -------------------------------------------------------------------------- */

interface SettingsGroupProps {
  title?: string;
  children: React.ReactNode;
}

function SettingsGroup({ title, children }: SettingsGroupProps) {
  return (
    <View style={styles.groupContainer}>
      {title ? <Text style={styles.groupHeader}>{title}</Text> : null}
      <View style={styles.card}>
        <View style={styles.cardContent}>{children}</View>
      </View>
    </View>
  );
}

interface SettingsItemProps {
  icon: LucideIcon;
  label: string;
  value?: string;
  right?: React.ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  isLast?: boolean;
  danger?: boolean;
  iconColor?: string;
}

function SettingsItem({
  icon: Icon,
  label,
  value,
  right,
  chevron = false,
  onPress,
  isLast = false,
  danger = false,
  iconColor,
}: SettingsItemProps) {
  const isInteractive = !!onPress;

  const content = (
    <View style={styles.itemRow}>
      <View style={styles.iconWrap}>
        <Icon
          size={18}
          color={danger ? '#FCFBFD' : iconColor || '#A6A1A1'}
          strokeWidth={1.8}
        />
      </View>
      <Text style={[styles.itemLabel, danger && styles.itemLabelDanger]} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.rightContainer}>
        {value ? (
          <Text style={[styles.valueText, danger && styles.valueTextDanger]} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {right}
        {chevron && !right ? (
          <ChevronRight size={17} color="#A6A1A1" strokeWidth={2} />
        ) : null}
      </View>
    </View>
  );

  return (
    <View>
      {isInteractive ? (
        <TouchableOpacity
          onPress={onPress}
          activeOpacity={0.75}
          style={styles.pressableItem}
        >
          {content}
        </TouchableOpacity>
      ) : (
        content
      )}
      {!isLast && <View style={styles.rowDivider} />}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Settings Screen                                                       */
/* -------------------------------------------------------------------------- */

export default function SettingsScreen() {
  const router = useRouter();
  const scrollNavBar = useScrollNavBar();
  const settings = useVoidStore((s) => s.settings);
  const permissions = useVoidStore((s) => s.permissions);
  const focusSchedule = useVoidStore((s) => s.focusSchedule);
  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const appPassLimits = useVoidStore((s) => s.appPassLimits ?? {});
  const updateSettings = useVoidStore((s) => s.updateSettings);
  const updateFocusSchedule = useVoidStore((s) => s.updateFocusSchedule);
  const toggleFocusScheduleApp = useVoidStore((s) => s.toggleFocusScheduleApp);
  const updatePermissionStatus = useVoidStore((s) => s.updatePermissionStatus);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeSubSection, setActiveSubSection] = useState<SubSection | null>(null);
  const [activePicker, setActivePicker] = useState<PickerConfig>(null);
  const [appPickerVisible, setAppPickerVisible] = useState(false);
  const [activeDaysPickerVisible, setActiveDaysPickerVisible] = useState(false);
  const [perAppPassModalVisible, setPerAppPassModalVisible] = useState(false);
  const [perAppDurationModalVisible, setPerAppDurationModalVisible] = useState(false);
  const [reasonsModalVisible, setReasonsModalVisible] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [oemInfo, setOemInfo] = useState<DeviceOemInfo | null>(null);

  const nonBlockingReasonsCount = useMemo(() => {
    const reasons = settings.customOpeningReasons || [
      'Message someone',
      'Post something',
      'Check something specific',
      'Just checking',
    ];
    const rules = settings.openingReasonRules ?? DEFAULT_OPENING_REASON_RULES;
    return reasons.filter((r) => getOpeningReasonRule(r, rules).mode === 'non_blocking').length;
  }, [settings.customOpeningReasons, settings.openingReasonRules]);

  const perAppDurations = useVoidStore((s) => s.perAppDurations ?? {});
  const customDurationsCount = Object.keys(perAppDurations).filter((pkg) =>
    selectedAppIds.includes(pkg)
  ).length;

  const customLimitsCount = Object.keys(appPassLimits).filter((pkg) =>
    selectedAppIds.includes(pkg)
  ).length;

  // Screen transition animation
  const screenFade = useSharedValue(1);
  const screenSlide = useSharedValue(0);

  const [dialogState, setDialogState] = useState<{
    title: string;
    body: string;
    actions: VoidDialogAction[];
  } | null>(null);

  const openSubSection = useCallback((key: SubSection) => {
    screenFade.value = 0;
    screenSlide.value = 8;
    setActiveSubSection(key);
    screenFade.value = withTiming(1, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1.0) });
    screenSlide.value = withTiming(0, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1.0) });
  }, [screenFade, screenSlide]);

  const handleBackToSettings = useCallback(() => {
    screenFade.value = 0;
    screenSlide.value = -8;
    setActiveSubSection(null);
    screenFade.value = withTiming(1, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1.0) });
    screenSlide.value = withTiming(0, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1.0) });
  }, [screenFade, screenSlide]);

  // Handle Android hardware back button
  useEffect(() => {
    const onBackPress = () => {
      if (activeSubSection !== null) {
        handleBackToSettings();
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [activeSubSection, handleBackToSettings]);

  const animatedScreenStyle = useAnimatedStyle(() => ({
    opacity: screenFade.value,
    transform: [{ translateX: screenSlide.value }],
  }));

  const formatDaysSummary = (days?: number[]) => {
    if (!days || days.length === 0) return 'Weekdays';
    if (days.length === 7) return 'Every day';
    if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return 'Weekdays';
    if (days.length === 2 && [0, 6].every((d) => days.includes(d))) return 'Weekends';
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days.map((d) => dayNames[d]).join(', ');
  };

  const refreshPerms = useCallback(async () => {
    const [perms, oem] = await Promise.all([
      checkAllPermissions(),
      getDeviceOemInfo(),
    ]);
    updatePermissionStatus('usageStats', perms.usageStats);
    updatePermissionStatus('overlay', perms.overlay);
    updatePermissionStatus('accessibility', perms.accessibility);
    updatePermissionStatus('notifications', perms.notifications);
    setOemInfo(oem);
  }, [updatePermissionStatus]);

  useEffect(() => {
    refreshPerms();
    const cleanup = setupAppStateListener((perms) => {
      updatePermissionStatus('usageStats', perms.usageStats);
      updatePermissionStatus('overlay', perms.overlay);
      updatePermissionStatus('accessibility', perms.accessibility);
      updatePermissionStatus('notifications', perms.notifications);
      void getDeviceOemInfo().then((oem) => setOemInfo(oem)).catch(() => {});
    });
    return cleanup;
  }, [refreshPerms, updatePermissionStatus]);

  const handlePickerSave = (newValue: number, minuteValue?: number) => {
    if (!activePicker) return;
    const { type } = activePicker;
    setActivePicker(null);
    if (type === 'passDurationMinutes') {
      updateSettings({ passDurationMinutes: newValue });
    } else if (type === 'breathingSeconds') {
      updateSettings({ breathingSeconds: newValue });
    } else if (type === 'dailyPassLimit') {
      updateSettings({ dailyPassLimit: newValue });
    } else if (type === 'startHour') {
      updateFocusSchedule({ startHour: newValue, startMinute: minuteValue ?? 0 });
    } else if (type === 'endHour') {
      updateFocusSchedule({ endHour: newValue, endMinute: minuteValue ?? 0 });
    } else if (type === 'sleepStartHour') {
      updateFocusSchedule({ sleepStartHour: newValue, sleepStartMinute: minuteValue ?? 0 });
    } else if (type === 'sleepEndHour') {
      updateFocusSchedule({ sleepEndHour: newValue, sleepEndMinute: minuteValue ?? 0 });
    } else if (type === 'antiScrollMaxCount') {
      updateSettings({ antiScrollMaxCount: newValue });
    } else if (type === 'reasonExtendMinutes' && activePicker.reason) {
      const currentRules = settings.openingReasonRules ?? DEFAULT_OPENING_REASON_RULES;
      const current = getOpeningReasonRule(activePicker.reason, currentRules);
      updateSettings({
        openingReasonRules: {
          ...currentRules,
          [activePicker.reason]: {
            ...current,
            extendMinutes: newValue,
          },
        },
      });
    }
  };

  const formatTime = (hour: number, minute: number = 0) =>
    `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  const permStatusLabel = (enabled: boolean) => (enabled ? 'Granted' : 'Set up');

  const systemStatusSummary =
    Platform.OS === 'android'
      ? permissions.usageStats && permissions.accessibility && permissions.overlay
        ? 'Active'
        : 'Action required'
      : 'Active';

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesSearch = (text: string) => {
    if (!normalizedQuery) return true;
    return text.toLowerCase().includes(normalizedQuery);
  };

  /* -------------------------------------------------------------------------- */
  /* Sub-Screens (Focus Schedule, Sleep Schedule, System Permissions)           */
  /* -------------------------------------------------------------------------- */

  const renderSubScreen = () => {
    switch (activeSubSection) {
      case 'focusSchedule':
        return (
          <View style={styles.subScreenWrapper}>
            <View style={styles.navBar}>
              <Pressable
                onPress={handleBackToSettings}
                style={styles.backCircle}
                hitSlop={12}
                accessibilityLabel="Back to settings"
              >
                <ChevronLeft size={20} color="#D0D4DC" strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.navBarTitle}>Focus Schedule</Text>
              <View style={styles.navBarPlaceholder} />
            </View>

            <SettingsGroup title="Schedule automation">
              <SettingsItem
                icon={Briefcase}
                label="Enable schedule"
                right={
                  <Toggle
                    value={focusSchedule.enabled}
                    onValueChange={(v) => updateFocusSchedule({ enabled: v })}
                  />
                }
              />
              <SettingsItem
                icon={Calendar}
                label="Active days"
                value={formatDaysSummary(focusSchedule.days)}
                chevron
                onPress={() => setActiveDaysPickerVisible(true)}
              />
              <SettingsItem
                icon={Clock3}
                label="Start time"
                value={formatTime(focusSchedule.startHour, focusSchedule.startMinute ?? 0)}
                chevron
                onPress={() =>
                  setActivePicker({
                    type: 'startHour',
                    title: 'Focus start time',
                    subtitle: 'Focus schedule begins (24h)',
                    unit: 'time',
                    value: focusSchedule.startHour,
                    initialMinute: focusSchedule.startMinute ?? 0,
                    min: 0,
                    max: 23,
                    step: 1,
                    presets: [6, 8, 9, 10, 12, 17, 20],
                  })
                }
              />
              <SettingsItem
                icon={Clock3}
                label="End time"
                value={formatTime(focusSchedule.endHour, focusSchedule.endMinute ?? 0)}
                chevron
                onPress={() =>
                  setActivePicker({
                    type: 'endHour',
                    title: 'Focus end time',
                    subtitle: 'Focus schedule ends (24h)',
                    unit: 'time',
                    value: focusSchedule.endHour,
                    initialMinute: focusSchedule.endMinute ?? 0,
                    min: 0,
                    max: 23,
                    step: 1,
                    presets: [12, 17, 18, 20, 22, 23],
                  })
                }
                isLast
              />
            </SettingsGroup>

            <View style={styles.helperBox}>
              <Text style={styles.helperText}>
                During focus hours, scheduled apps are locked in strict mode to keep your work session unbroken.
              </Text>
            </View>
          </View>
        );

      case 'sleepSchedule':
        return (
          <View style={styles.subScreenWrapper}>
            <View style={styles.navBar}>
              <Pressable
                onPress={handleBackToSettings}
                style={styles.backCircle}
                hitSlop={12}
                accessibilityLabel="Back to settings"
              >
                <ChevronLeft size={20} color="#D0D4DC" strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.navBarTitle}>Sleep Schedule</Text>
              <View style={styles.navBarPlaceholder} />
            </View>

            <SettingsGroup title="Nightly automation">
              <SettingsItem
                icon={Moon}
                label="Enable sleep schedule"
                right={
                  <Toggle
                    value={!!focusSchedule.sleepEnabled}
                    onValueChange={(v) => updateFocusSchedule({ sleepEnabled: v })}
                  />
                }
              />
              <SettingsItem
                icon={Clock3}
                label="Bedtime (Start)"
                value={formatTime(
                  focusSchedule.sleepStartHour ?? 22,
                  focusSchedule.sleepStartMinute ?? 0
                )}
                chevron
                onPress={() =>
                  setActivePicker({
                    type: 'sleepStartHour',
                    title: 'Bedtime start',
                    subtitle: 'Sleep schedule begins (24h)',
                    unit: 'time',
                    value: focusSchedule.sleepStartHour ?? 22,
                    initialMinute: focusSchedule.sleepStartMinute ?? 0,
                    min: 0,
                    max: 23,
                    step: 1,
                    presets: [21, 22, 23, 0],
                  })
                }
              />
              <SettingsItem
                icon={Clock3}
                label="Wake time (End)"
                value={formatTime(
                  focusSchedule.sleepEndHour ?? 7,
                  focusSchedule.sleepEndMinute ?? 0
                )}
                chevron
                onPress={() =>
                  setActivePicker({
                    type: 'sleepEndHour',
                    title: 'Wake time end',
                    subtitle: 'Sleep schedule ends (24h)',
                    unit: 'time',
                    value: focusSchedule.sleepEndHour ?? 7,
                    initialMinute: focusSchedule.sleepEndMinute ?? 0,
                    min: 0,
                    max: 23,
                    step: 1,
                    presets: [5, 6, 7, 8, 9],
                  })
                }
                isLast
              />
            </SettingsGroup>

            <View style={styles.helperBox}>
              <Text style={styles.helperText}>
                Sleep schedule activates automatically every night to eliminate late-night screen compulsion.
              </Text>
            </View>
          </View>
        );

      case 'system':
        return (
          <View style={styles.subScreenWrapper}>
            <View style={styles.navBar}>
              <Pressable
                onPress={handleBackToSettings}
                style={styles.backCircle}
                hitSlop={12}
                accessibilityLabel="Back to settings"
              >
                <ChevronLeft size={20} color="#D0D4DC" strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.navBarTitle}>System & Access</Text>
              <View style={styles.navBarPlaceholder} />
            </View>

            {Platform.OS === 'android' ? (
              <SettingsGroup title="Android permissions">
                <SettingsItem
                  icon={permissions.usageStats ? CheckCircle2 : AlertTriangle}
                  iconColor={permissions.usageStats ? '#FCFBFD' : '#A6A1A1'}
                  label="Usage statistics"
                  value={permStatusLabel(permissions.usageStats)}
                  chevron
                  onPress={openUsageStatsSettingsDirect}
                />
                <SettingsItem
                  icon={permissions.accessibility ? CheckCircle2 : AlertTriangle}
                  iconColor={permissions.accessibility ? '#FCFBFD' : '#A6A1A1'}
                  label="Accessibility service"
                  value={permStatusLabel(permissions.accessibility)}
                  chevron
                  onPress={openAccessibilitySettingsDirect}
                />
                <SettingsItem
                  icon={permissions.overlay ? CheckCircle2 : AlertTriangle}
                  iconColor={permissions.overlay ? '#FCFBFD' : '#A6A1A1'}
                  label="Display over apps"
                  value={permStatusLabel(permissions.overlay)}
                  chevron
                  onPress={openOverlaySettingsDirect}
                />
                {oemInfo?.isXiaomi && (
                  <SettingsItem
                    icon={oemInfo.hasBackgroundPopupPermission ? CheckCircle2 : AlertTriangle}
                    iconColor={oemInfo.hasBackgroundPopupPermission ? '#FCFBFD' : '#A6A1A1'}
                    label="Background pop-up windows"
                    value={permStatusLabel(oemInfo.hasBackgroundPopupPermission)}
                    chevron
                    onPress={() => void openBackgroundPopupSettings()}
                  />
                )}
                <SettingsItem
                  icon={
                    oemInfo == null || oemInfo.isIgnoringBatteryOptimizations
                      ? CheckCircle2
                      : AlertTriangle
                  }
                  iconColor={
                    oemInfo == null || oemInfo.isIgnoringBatteryOptimizations
                      ? '#FCFBFD'
                      : '#A6A1A1'
                  }
                  label="Battery & autostart"
                  value={
                    oemInfo == null
                      ? 'Configure'
                      : oemInfo.isIgnoringBatteryOptimizations
                      ? 'Unrestricted'
                      : 'Restricted'
                  }
                  chevron
                  onPress={() => void openOemAutostartSettings()}
                />
                <SettingsItem
                  icon={ExternalLink}
                  label="Android app settings"
                  chevron
                  onPress={() => void openAppSettings()}
                  isLast
                />
              </SettingsGroup>
            ) : (
              <SettingsGroup title="iOS Configuration">
                <SettingsItem
                  icon={CheckCircle2}
                  label="Screen Time access"
                  value="Configured"
                  chevron
                  onPress={openScreenTimeSettings}
                />
                <SettingsItem
                  icon={ExternalLink}
                  label="Shortcuts automation guide"
                  value="View"
                  chevron
                  onPress={() => {
                    setDialogState({
                      title: 'iOS Detox Setup Guide',
                      body: getIOSDetoxSetupInstructions('your apps'),
                      actions: [
                        { label: 'Close', tone: 'cancel', onPress: () => setDialogState(null) },
                        {
                          label: 'Open Shortcuts',
                          tone: 'primary',
                          onPress: () => {
                            setDialogState(null);
                            void openShortcutsApp();
                          },
                        },
                      ],
                    });
                  }}
                />
                <SettingsItem
                  icon={ExternalLink}
                  label="Apple Shortcuts app"
                  chevron
                  onPress={() => void openShortcutsApp()}
                />
                <SettingsItem
                  icon={ExternalLink}
                  label="iOS app settings"
                  chevron
                  onPress={() => void Linking.openSettings()}
                  isLast
                />
              </SettingsGroup>
            )}

            <View style={styles.helperBox}>
              <Text style={styles.helperText}>
                Void operates 100% locally on your device. These system privileges are solely used to detect foreground app opens and display mindful pauses.
              </Text>
            </View>
          </View>
        );

      case 'openingReasons': {
        const reasonsList = settings.customOpeningReasons || [
          'Message someone',
          'Post something',
          'Check something specific',
          'Just checking',
        ];
        const rulesMap = settings.openingReasonRules ?? DEFAULT_OPENING_REASON_RULES;
        const updateReasonRule = (reason: string, patch: Partial<OpeningReasonRule>) => {
          const current = getOpeningReasonRule(reason, rulesMap);
          updateSettings({
            openingReasonRules: {
              ...rulesMap,
              [reason]: { ...current, ...patch },
            },
          });
        };

        return (
          <View style={styles.subScreenWrapper}>
            <View style={styles.navBar}>
              <Pressable
                onPress={handleBackToSettings}
                style={({ pressed }) => [styles.backCircle, pressed && styles.backCirclePressed]}
                hitSlop={12}
                accessibilityLabel="Back to settings"
              >
                <ChevronLeft size={20} color="#D0D4DC" strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.navBarTitle}>Opening reasons</Text>
              <Pressable
                onPress={() => updateSettings({ openingReasonRules: DEFAULT_OPENING_REASON_RULES })}
                style={({ pressed }) => [styles.infoCircle, pressed && styles.infoCirclePressed]}
                hitSlop={12}
                accessibilityLabel="Reset opening reason rules"
              >
                <RotateCcw size={16} color="#A6A1A1" strokeWidth={2} />
              </Pressable>
            </View>

            {reasonsList.map((reason) => {
              const rule = getOpeningReasonRule(reason, rulesMap);
              const isNonBlocking = rule.mode === 'non_blocking';
              return (
                <SettingsGroup key={reason} title={reason}>
                  <SettingsItem
                    icon={SlidersHorizontal}
                    label="Hover warning mode"
                    right={
                      <Toggle
                        value={isNonBlocking}
                        onValueChange={(enabled) =>
                          updateReasonRule(reason, {
                            mode: enabled ? 'non_blocking' : 'standard',
                            extendMinutes: rule.extendMinutes > 0 ? rule.extendMinutes : 5,
                            consumePass: enabled ? false : true,
                          })
                        }
                      />
                    }
                    isLast={!isNonBlocking}
                  />
                  {isNonBlocking && (
                    <>
                      <SettingsItem
                        icon={Clock3}
                        label="Extra time on tap"
                        value={`+${rule.extendMinutes}m`}
                        chevron
                        onPress={() =>
                          setActivePicker({
                            type: 'reasonExtendMinutes',
                            reason,
                            title: reason,
                            subtitle: 'Extra minutes added when tapping the top hover pill',
                            unit: 'minutes',
                            value: rule.extendMinutes,
                            min: 5,
                            max: 60,
                            step: 5,
                            presets: [5, 10, 15, 20, 30],
                          })
                        }
                      />
                      <SettingsItem
                        icon={Target}
                        label="Use a daily pass"
                        right={
                          <Toggle
                            value={rule.consumePass === true}
                            onValueChange={(v) => updateReasonRule(reason, { consumePass: v })}
                          />
                        }
                        isLast
                      />
                    </>
                  )}
                </SettingsGroup>
              );
            })}

            <View style={styles.helperBox}>
              <Text style={styles.helperText}>
                Hover warning mode keeps the app open without closing or blocking it, and shows a compact top pill when time expires so you can add +5m or more.
              </Text>
            </View>
          </View>
        );
      }

      default:
        return null;
    }
  };

  /* -------------------------------------------------------------------------- */
  /* Main Settings View (Matching Reference 2 Layout & Interaction)             */
  /* -------------------------------------------------------------------------- */

  const showPauses =
    matchesSearch('pause') ||
    matchesSearch('session') ||
    matchesSearch('breathing') ||
    matchesSearch('pass') ||
    matchesSearch('limit') ||
    matchesSearch('reason') ||
    matchesSearch('opening') ||
    matchesSearch('details') ||
    matchesSearch('hover') ||
    matchesSearch('post');

  const showAutomation =
    matchesSearch('automation') ||
    matchesSearch('scroll') ||
    matchesSearch('schedule') ||
    matchesSearch('focus') ||
    matchesSearch('sleep');

  const showPreferences =
    matchesSearch('preference') ||
    matchesSearch('haptic') ||
    matchesSearch('permission') ||
    matchesSearch('system') ||
    matchesSearch('guide') ||
    matchesSearch('how') ||
    matchesSearch('help') ||
    matchesSearch('about');

  return (
    <Screen onScroll={scrollNavBar.onScroll} scrollEventThrottle={scrollNavBar.scrollEventThrottle}>
      <Animated.View style={[styles.screenWrapper, animatedScreenStyle]}>
        {activeSubSection ? (
          renderSubScreen()
        ) : (
          <>
            {/* Header with Title (Info button removed per instruction) */}
            <View style={styles.navBar}>
              <Text style={styles.headerTitle}>Settings</Text>
            </View>

            {/* Instant Search Bar (Reference 2 Layout) */}
            <View style={styles.searchBar}>
              <Search size={16} color="#969BA6" strokeWidth={2} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search settings"
                placeholderTextColor="#969BA6"
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={10}>
                  <X size={16} color="#A6A1A1" strokeWidth={2} />
                </Pressable>
              )}
            </View>

            {/* 1. Pauses & Sessions */}
            {showPauses && (
              <SettingsGroup title="Pauses & Sessions">
                {matchesSearch('pause') && (
                  <SettingsItem
                    icon={Wind}
                    label="Mindful pause duration"
                    value={`${settings.breathingSeconds}s`}
                    chevron
                    onPress={() =>
                      setActivePicker({
                        type: 'breathingSeconds',
                        title: 'Pause duration',
                        subtitle: 'Seconds before choices unlock',
                        unit: 'seconds',
                        value: settings.breathingSeconds,
                        min: 3,
                        max: 60,
                        step: 1,
                        presets: [3, 4, 5, 8, 10, 15, 30],
                      })
                    }
                  />
                )}
                {matchesSearch('session') && (
                  <SettingsItem
                    icon={Clock3}
                    label="Session duration"
                    right={
                      <Toggle
                        value={settings.sessionDurationEnabled === true}
                        onValueChange={(v) => updateSettings({ sessionDurationEnabled: v })}
                      />
                    }
                  />
                )}
                {matchesSearch('limit') && (
                  <SettingsItem
                    icon={Target}
                    label="Daily pass limit"
                    right={
                      <Toggle
                        value={settings.dailyPassLimitEnabled === true}
                        onValueChange={(v) => updateSettings({ dailyPassLimitEnabled: v })}
                      />
                    }
                  />
                )}
                {matchesSearch('reason') && (
                  <SettingsItem
                    icon={MessageCircle}
                    label="Custom opening reasons"
                    value={`${(settings.customOpeningReasons || ['Message someone', 'Post something', 'Check something specific', 'Just checking']).length} reasons`}
                    chevron
                    onPress={() => setReasonsModalVisible(true)}
                  />
                )}
                {(matchesSearch('reason') || matchesSearch('opening') || matchesSearch('hover') || matchesSearch('post')) && (
                  <SettingsItem
                    icon={SlidersHorizontal}
                    label="Opening reasons settings"
                    value={nonBlockingReasonsCount > 0 ? `${nonBlockingReasonsCount} hover` : 'Standard'}
                    chevron
                    onPress={() => openSubSection('openingReasons')}
                  />
                )}
                {(matchesSearch('opening') || matchesSearch('details') || matchesSearch('reason')) && (
                  <SettingsItem
                    icon={Sparkles}
                    label="Opening details"
                    right={
                      <Toggle
                        value={settings.showAlternatives}
                        onValueChange={(v) => updateSettings({ showAlternatives: v })}
                      />
                    }
                    isLast
                  />
                )}
              </SettingsGroup>
            )}

            {/* 3. Automation & Interventions */}
            {showAutomation && (
              <SettingsGroup title="Automation">
                {matchesSearch('scroll') && (
                  <SettingsItem
                    icon={Zap}
                    label="Anti-scroll reminder"
                    right={
                      <Toggle
                        value={!!settings.antiScrollEnabled}
                        onValueChange={(v) => updateSettings({ antiScrollEnabled: v })}
                      />
                    }
                  />
                )}
                {matchesSearch('focus') && (
                  <SettingsItem
                    icon={Briefcase}
                    label="Focus schedule"
                    right={
                      <Toggle
                        value={focusSchedule.enabled}
                        onValueChange={(v) => updateFocusSchedule({ enabled: v })}
                      />
                    }
                  />
                )}
                {matchesSearch('sleep') && (
                  <SettingsItem
                    icon={Moon}
                    label="Sleep schedule"
                    right={
                      <Toggle
                        value={!!focusSchedule.sleepEnabled}
                        onValueChange={(v) => updateFocusSchedule({ sleepEnabled: v })}
                      />
                    }
                    isLast
                  />
                )}
              </SettingsGroup>
            )}

            {/* 4. Preferences & Device */}
            {showPreferences && (
              <SettingsGroup title="Preferences">
                {matchesSearch('haptic') && (
                  <SettingsItem
                    icon={Smartphone}
                    label="Haptic feedback"
                    right={
                      <Toggle
                        value={settings.hapticFeedback}
                        onValueChange={(v) => updateSettings({ hapticFeedback: v })}
                      />
                    }
                  />
                )}
                {matchesSearch('system') && (
                  <SettingsItem
                    icon={Settings2}
                    label="System permissions"
                    value={systemStatusSummary}
                    chevron
                    onPress={() => openSubSection('system')}
                  />
                )}
                {(matchesSearch('guide') || matchesSearch('how') || matchesSearch('help')) && (
                  <SettingsItem
                    icon={HelpCircle}
                    label="Settings guide"
                    value="How Void works"
                    chevron
                    onPress={() => setGuideVisible(true)}
                  />
                )}
                {matchesSearch('about') && (
                  <SettingsItem
                    icon={Info}
                    label="About Void"
                    value="v2.1.0"
                    chevron
                    onPress={() =>
                      setDialogState({
                        title: 'Void',
                        body: 'Version 2.1.0\n\nPure on-device mindful digital boundary engine.\nOpen counts and usage patterns are analyzed locally on your phone — zero cloud data transfer.',
                        actions: [
                          { label: 'Done', tone: 'primary', onPress: () => setDialogState(null) },
                        ],
                      })
                    }
                    isLast
                  />
                )}
              </SettingsGroup>
            )}

            {/* Footer */}
            <View style={styles.footer}>
              <Text style={styles.footerBrand}>VOID</Text>
              <Text style={styles.footerSub}>Your attention belongs to you.</Text>
            </View>
          </>
        )}
      </Animated.View>

      {/* Shared Modals */}
      {activePicker && (
        <CircularTimePickerModal
          visible={!!activePicker}
          title={activePicker.title}
          subtitle={activePicker.subtitle}
          value={activePicker.value}
          initialMinute={activePicker.initialMinute}
          unit={activePicker.unit}
          min={activePicker.min}
          max={activePicker.max}
          step={activePicker.step}
          presets={activePicker.presets}
          onClose={() => setActivePicker(null)}
          onSave={handlePickerSave}
        />
      )}

      <FocusScheduleAppPickerModal
        visible={appPickerVisible}
        selectedAppIds={focusSchedule.appIds ?? []}
        protectedAppIds={selectedAppIds}
        onClose={() => setAppPickerVisible(false)}
        onToggleApp={toggleFocusScheduleApp}
      />

      <ActiveDaysPickerModal
        visible={activeDaysPickerVisible}
        selectedDays={focusSchedule.days ?? [1, 2, 3, 4, 5]}
        onClose={() => setActiveDaysPickerVisible(false)}
        onSave={(newDays) => {
          updateFocusSchedule({ days: newDays });
        }}
      />

      <PerAppPassPickerModal
        visible={perAppPassModalVisible}
        onClose={() => setPerAppPassModalVisible(false)}
      />

      <PerAppDurationPickerModal
        visible={perAppDurationModalVisible}
        onClose={() => setPerAppDurationModalVisible(false)}
      />

      <CustomOpeningReasonsModal
        visible={reasonsModalVisible}
        onClose={() => setReasonsModalVisible(false)}
      />

      <SettingsGuideModal
        visible={guideVisible}
        onClose={() => setGuideVisible(false)}
      />

      <VoidDialogModal
        visible={!!dialogState}
        title={dialogState?.title ?? ''}
        body={dialogState?.body ?? ''}
        actions={dialogState?.actions ?? []}
        onDismiss={() => setDialogState(null)}
      />
    </Screen>
  );
}

/* -------------------------------------------------------------------------- */
/* Stylesheet                                                                 */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  screenWrapper: {
    paddingBottom: 28,
  },
  subScreenWrapper: {
    flex: 1,
  },

  /* Navigation Bar (Reference Layout) */
  navBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: Design.fonts.semibold,
    color: '#FCFBFD',
    letterSpacing: -0.5,
  },
  navBarTitle: {
    fontSize: 17,
    fontFamily: Design.fonts.semibold,
    color: '#FCFBFD',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  navBarPlaceholder: {
    width: 36,
    height: 36,
  },
  infoCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCirclePressed: {
    backgroundColor: '#262626',
  },
  backCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.055)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backCirclePressed: {
    backgroundColor: '#262626',
  },

  /* Search Input (Clean Silver Pill) */
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161616',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 20,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#FCFBFD',
    paddingVertical: 0,
  },

  /* Section Groups */
  groupContainer: {
    marginBottom: 20,
  },
  groupHeader: {
    fontSize: 12,
    fontFamily: Design.fonts.medium,
    color: '#A6A1A1',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  /* Inset Card */
  card: {
    backgroundColor: '#161616',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(242, 244, 248, 0.045)',
    overflow: 'hidden',
    position: 'relative',
  },
  cardContent: {
    position: 'relative',
    zIndex: 1,
  },

  /* Row Item */
  pressableItem: {
    width: '100%',
  },
  pressablePressed: {
    backgroundColor: 'rgba(242, 244, 248, 0.04)',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 52,
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  itemLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: Design.fonts.medium,
    color: '#FCFBFD',
    letterSpacing: -0.15,
  },
  itemLabelDanger: {
    color: '#FCFBFD',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'flex-end',
  },
  valueText: {
    fontSize: 14,
    fontFamily: Design.fonts.regular,
    color: '#A6A1A1',
    letterSpacing: -0.1,
  },
  valueTextDanger: {
    color: '#FCFBFD',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(242, 244, 248, 0.06)',
    marginLeft: 56, // Inset from icon matching Reference Image 2
  },

  /* Helper Explanation Box */
  helperBox: {
    paddingHorizontal: 8,
    marginTop: 4,
  },
  helperText: {
    fontSize: 12,
    fontFamily: Design.fonts.regular,
    color: '#A6A1A1',
    lineHeight: 18,
  },

  /* Footer */
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingBottom: 24,
    gap: 4,
  },
  footerBrand: {
    fontSize: 11,
    fontFamily: Design.fonts.bold,
    color: '#707075',
    letterSpacing: 3,
  },
  footerSub: {
    fontSize: 12,
    fontFamily: Design.fonts.regular,
    color: '#A6A1A1',
  },
});
