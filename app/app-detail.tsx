import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TouchableOpacity,
  StatusBar,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useVoidStore } from '../src/store/useVoidStore';
import { Design } from '../src/theme/design';
import { CircularTimePickerModal } from '../src/components/ui/CircularTimePickerModal';
import { CustomOpeningReasonsModal } from '../src/components/ui/CustomOpeningReasonsModal';
import { Toggle } from '../src/components/ui/Toggle';
import { HoldButton } from '../src/components/ui/HoldButton';

export default function AppInfoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    packageName?: string;
    appName?: string;
  }>();

  const packageName = params.packageName || 'com.instagram.android';
  const appName = params.appName || 'Application';

  // Store hooks (subscribe to both per-app overrides and global settings so changes stay in sync)
  const selectedAppIds = useVoidStore((s) => s.selectedAppIds);
  const toggleApp = useVoidStore((s) => s.toggleApp);
  const _settings = useVoidStore((s) => s.settings);
  const _appPassLimits = useVoidStore((s) => s.appPassLimits);
  const _perAppDurations = useVoidStore((s) => s.perAppDurations);
  const _perAppAntiScroll = useVoidStore((s) => s.perAppAntiScroll);
  const _perAppStrictMode = useVoidStore((s) => s.perAppStrictMode);
  const _perAppAlternatives = useVoidStore((s) => s.perAppAlternatives);
  const _perAppSleepSchedule = useVoidStore((s) => s.perAppSleepSchedule);
  const _dailyPassHistory = useVoidStore((s) => s.dailyPassHistory);
  const getDailyPassesRemaining = useVoidStore((s) => s.getDailyPassesRemaining);
  const getAppPassLimit = useVoidStore((s) => s.getAppPassLimit);
  const setAppPassLimit = useVoidStore((s) => s.setAppPassLimit);

  const getAppDuration = useVoidStore((s) => s.getAppDuration);
  const setAppDuration = useVoidStore((s) => s.setAppDuration);
  const getAppAntiScroll = useVoidStore((s) => s.getAppAntiScroll);
  const setAppAntiScroll = useVoidStore((s) => s.setAppAntiScroll);
  const getAppStrictMode = useVoidStore((s) => s.getAppStrictMode);
  const setAppStrictMode = useVoidStore((s) => s.setAppStrictMode);

  const focusSchedule = useVoidStore((s) => s.focusSchedule);
  const toggleFocusScheduleApp = useVoidStore((s) => s.toggleFocusScheduleApp);
  const getAppAlternatives = useVoidStore((s) => s.getAppAlternatives);
  const setAppAlternatives = useVoidStore((s) => s.setAppAlternatives);
  const getAppSleepSchedule = useVoidStore((s) => s.getAppSleepSchedule);
  const setAppSleepSchedule = useVoidStore((s) => s.setAppSleepSchedule);

  // Modal states
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [showPassModal, setShowPassModal] = useState(false);
  const [showAntiScrollModal, setShowAntiScrollModal] = useState(false);
  const [showReasonsModal, setShowReasonsModal] = useState(false);

  // 3-step friction for stop guarding: 0 = closed, 1 = are you sure, 2 = 3s hold, 3 = final tap button
  const [frictionStep, setFrictionStep] = useState<number>(0);

  const dailyLimit = getAppPassLimit(packageName);
  const remainingPasses = getDailyPassesRemaining(packageName);
  const durationMinutes = getAppDuration(packageName);
  const antiScrollMinutes = getAppAntiScroll(packageName);
  const isStrictMode = getAppStrictMode(packageName);
  const isFocusScheduled = (focusSchedule.appIds ?? []).includes(packageName);
  const isSleepScheduled = getAppSleepSchedule(packageName);
  const appAlternatives = getAppAlternatives(packageName);

  // Visual passes streak representation: scaled cleanly to fit container
  const ticks = useMemo(() => {
    const totalTicks = Math.max(dailyLimit, 12);
    const litCount = Math.round((remainingPasses / Math.max(1, dailyLimit)) * totalTicks);
    const arr = [];
    for (let i = 0; i < totalTicks; i++) {
      arr.push({
        id: i,
        lit: i < litCount,
      });
    }
    return arr;
  }, [dailyLimit, remainingPasses]);

  const handleRemoveApp = () => {
    if (packageName && selectedAppIds.includes(packageName)) {
      toggleApp(packageName);
    }
    router.back();
  };

  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <View style={[styles.container, { paddingTop: Math.max(insets.top, 24) }]}>
        {/* Header: Back arrow, App Name, Top right Stats Icon */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.iconButton}
            activeOpacity={0.7}
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
          >
            <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <Path
                d="M19 12H5M5 12L12 19M5 12L12 5"
                stroke="#FCFBFD"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {appName}
            </Text>
          </View>

          {/* Top-Right Stats / Analytics Button -> Navigates to App-Stats */}
          <TouchableOpacity
            style={[styles.iconButton, styles.statsButton]}
            activeOpacity={0.7}
            onPress={() =>
              router.push({
                pathname: '/app-stats' as any,
                params: { packageName, appName },
              })
            }
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="View app statistics"
          >
            <Svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <Path
                d="M18 20V10M12 20V4M6 20V14"
                stroke="#FCFBFD"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 48 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Status Hero: X passes left + streak ticks */}
          <View style={styles.statusHero}>
            <Text style={styles.passesLeftText}>
              {remainingPasses} {remainingPasses === 1 ? 'pass' : 'passes'} left
            </Text>
            <Text style={styles.passesSubtitle}>
              out of {dailyLimit} passes
            </Text>

            {/* Streak / Hash ticks bar (fits 100% inside container) */}
            <View style={styles.ticksContainer}>
              {ticks.map((t) => (
                <View
                  key={t.id}
                  style={[
                    styles.tickBar,
                    t.lit ? styles.tickBarLit : styles.tickBarUnlit,
                  ]}
                />
              ))}
            </View>
          </View>

          {/* Group 1: Protection */}
          <View style={styles.sectionWrap}>
            <Text style={styles.sectionHeader}>Protection</Text>
            <View style={styles.cardGroup}>
              <View style={styles.rowItem}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Strict mode</Text>
                  <Text style={styles.rowDesc}>Block bypass when passes run out</Text>
                </View>
                <Toggle
                  value={isStrictMode}
                  onValueChange={(val) => setAppStrictMode(packageName, val)}
                />
              </View>
            </View>
          </View>

          {/* Group 2: Pauses & Sessions */}
          <View style={styles.sectionWrap}>
            <Text style={styles.sectionHeader}>Pauses & Sessions</Text>
            <View style={styles.cardGroup}>
              {/* 1. Session duration */}
              <Pressable
                style={styles.rowItem}
                onPress={() => setShowDurationModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Session duration"
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Session duration</Text>
                  <Text style={styles.rowDesc}>Access duration per mindful pass</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>{durationMinutes} min</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </Pressable>

              <View style={styles.divider} />

              {/* 2. Bypass limit */}
              <Pressable
                style={styles.rowItem}
                onPress={() => setShowPassModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Daily pass limit"
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Daily pass limit</Text>
                  <Text style={styles.rowDesc}>Maximum passes permitted daily</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>{dailyLimit}</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </Pressable>

              <View style={styles.divider} />

              {/* 3. Custom opening reasons */}
              <Pressable
                style={styles.rowItem}
                onPress={() => setShowReasonsModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Custom opening reasons"
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Custom opening reasons</Text>
                  <Text style={styles.rowDesc}>Reasons shown before pausing</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </Pressable>

              <View style={styles.divider} />

              {/* 4. Opening details */}
              <View style={styles.rowItem}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Opening details</Text>
                  <Text style={styles.rowDesc}>Show open count & opening reasons</Text>
                </View>
                <Toggle
                  value={appAlternatives}
                  onValueChange={(val) => setAppAlternatives(packageName, val)}
                />
              </View>
            </View>
          </View>

          {/* Group 3: Automation */}
          <View style={styles.sectionWrap}>
            <Text style={styles.sectionHeader}>Automation</Text>
            <View style={styles.cardGroup}>
              {/* Anti-scroll reminder */}
              <Pressable
                style={styles.rowItem}
                onPress={() => setShowAntiScrollModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Scroll trigger threshold"
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Scroll trigger threshold</Text>
                  <Text style={styles.rowDesc}>Swipes in feed before reminder triggers</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowValue}>{antiScrollMinutes} scrolls</Text>
                  <Text style={styles.chevron}>›</Text>
                </View>
              </Pressable>

              <View style={styles.divider} />

              {/* Focus schedule */}
              <View style={styles.rowItem}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Focus schedule</Text>
                  <Text style={styles.rowDesc}>Enforce during focus hours</Text>
                </View>
                <Toggle
                  value={isFocusScheduled}
                  onValueChange={() => toggleFocusScheduleApp(packageName)}
                />
              </View>

              <View style={styles.divider} />

              {/* Sleep schedule */}
              <View style={styles.rowItem}>
                <View style={styles.rowInfo}>
                  <Text style={styles.rowTitle}>Sleep schedule</Text>
                  <Text style={styles.rowDesc}>Enforce during nightly sleep hours</Text>
                </View>
                <Toggle
                  value={isSleepScheduled}
                  onValueChange={(val) => setAppSleepSchedule(packageName, val)}
                />
              </View>
            </View>
          </View>

          {/* Remove / Unguard App Action (Multi-step friction protected) */}
          <TouchableOpacity
            style={styles.dangerButton}
            activeOpacity={0.7}
            onPress={() => setFrictionStep(1)}
            accessibilityRole="button"
            accessibilityLabel="Stop guarding this app"
          >
            <Text style={styles.dangerButtonText}>Stop guarding this app</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Opening Duration Modal: Compact dotted ring with just "x min" */}
      <CircularTimePickerModal
        visible={showDurationModal}
        title="Opening duration"
        unit="minutes"
        value={durationMinutes}
        min={1}
        max={60}
        step={1}
        presets={[5, 10, 15, 20, 30, 45, 60]}
        onClose={() => setShowDurationModal(false)}
        onSave={(newVal) => {
          setAppDuration(packageName, newVal);
          setShowDurationModal(false);
        }}
      />

      {/* Bypass Limit Modal */}
      <CircularTimePickerModal
        visible={showPassModal}
        title="Bypass limit"
        unit="passes"
        value={dailyLimit}
        min={1}
        max={30}
        step={1}
        presets={[3, 5, 6, 8, 10, 15]}
        onClose={() => setShowPassModal(false)}
        onSave={(newVal) => {
          setAppPassLimit(packageName, newVal);
          setShowPassModal(false);
        }}
      />

      {/* Anti-scroll Reminder Modal */}
      <CircularTimePickerModal
        visible={showAntiScrollModal}
        title="Scroll threshold"
        unit={'scrolls' as any}
        value={antiScrollMinutes}
        min={3}
        max={50}
        step={1}
        presets={[5, 10, 15, 20, 30]}
        onClose={() => setShowAntiScrollModal(false)}
        onSave={(newVal) => {
          setAppAntiScroll(packageName, newVal);
          setShowAntiScrollModal(false);
        }}
      />

      {/* Custom Opening Reasons Modal */}
      <CustomOpeningReasonsModal
        visible={showReasonsModal}
        onClose={() => setShowReasonsModal(false)}
      />

      {/* 3-step friction modals for Stop Guarding */}
      {frictionStep > 0 && (
        <Modal
          visible={frictionStep > 0}
          transparent
          animationType="fade"
          onRequestClose={() => setFrictionStep(0)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.frictionSheet}>
              {frictionStep === 1 && (
                <>
                  <Text style={styles.frictionTitle}>Are you sure?</Text>
                  <Text style={styles.frictionBody}>
                    Void protects your focus on {appName}. Removing guard limits makes it easy to relapse into unconscious scrolling.
                  </Text>
                  <View style={styles.frictionActions}>
                    <Pressable
                      style={styles.frictionCancelBtn}
                      onPress={() => setFrictionStep(0)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.frictionCancelText}>Keep guarding</Text>
                    </Pressable>
                    <Pressable
                      style={styles.frictionConfirmBtn}
                      onPress={() => setFrictionStep(2)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.frictionConfirmText}>Yes, continue</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {frictionStep === 2 && (
                <>
                  <Text style={styles.frictionTitle}>Second thought checkpoint</Text>
                  <Text style={styles.frictionBody}>
                    Take a mindful pause. If you still want to remove protection for {appName}, press and hold the button below for 3 seconds.
                  </Text>
                  <View style={styles.frictionActionsCol}>
                    <HoldButton
                      doneLabel="Proceeding..."
                      backgroundColor="#27272a"
                      fillColor="#f43f5e"
                      textColor="#f5f5f5"
                      fillTextColor="#ffffff"
                      size="md"
                      radius={14}
                      fillDirection="right"
                      holdTime={3000}
                      releaseTime={200}
                      pressScale={0.97}
                      wave
                      waveAmplitude={6}
                      glow
                      resetAfter={1200}
                      onHold={() => {
                        setTimeout(() => {
                          setFrictionStep((prev) => (prev === 2 ? 3 : prev));
                        }, 450);
                      }}
                    >
                      Hold 3s to proceed
                    </HoldButton>
                    <Pressable
                      style={styles.frictionCancelSecondaryBtn}
                      onPress={() => setFrictionStep(0)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.frictionCancelText}>Cancel</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {frictionStep === 3 && (
                <>
                  <Text style={styles.frictionTitle}>Final step</Text>
                  <Text style={styles.frictionBody}>
                    Tap the button below to confirm. Protection and mindful pauses for {appName} will be removed immediately.
                  </Text>
                  <View style={styles.frictionActions}>
                    <Pressable
                      style={styles.frictionCancelBtn}
                      onPress={() => setFrictionStep(0)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.frictionCancelText}>Keep guarding</Text>
                    </Pressable>
                    <Pressable
                      style={styles.frictionConfirmBtn}
                      onPress={() => {
                        setFrictionStep(0);
                        handleRemoveApp();
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.frictionConfirmText}>Stop guarding</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsButton: {
    backgroundColor: 'rgba(143, 160, 255, 0.15)',
    borderColor: 'rgba(143, 160, 255, 0.30)',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 20,
    color: '#FCFBFD',
    letterSpacing: -0.4,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 20,
    paddingTop: 12,
  },
  statusHero: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 4,
    width: '100%',
  },
  passesLeftText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 22,
    color: '#FCFBFD',
    letterSpacing: -0.4,
  },
  passesSubtitle: {
    fontFamily: Design.fonts.regular,
    fontSize: 13,
    color: '#A6A1A1',
  },
  ticksContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 8,
    marginTop: 12,
  },
  tickBar: {
    flex: 1,
    maxWidth: 6,
    minWidth: 2,
    height: 18,
    marginHorizontal: 1.5,
    borderRadius: 2,
  },
  tickBarLit: {
    backgroundColor: '#8FA0FF',
    shadowColor: '#8FA0FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 5,
    elevation: 2,
  },
  tickBarUnlit: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  sectionWrap: {
    gap: 10,
  },
  sectionHeader: {
    fontFamily: Design.fonts.semibold,
    fontSize: 17,
    color: '#FCFBFD',
    letterSpacing: -0.3,
    paddingHorizontal: 4,
  },
  cardGroup: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 22,
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 64,
  },
  rowItemPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  rowInfo: {
    flex: 1,
    gap: 2,
    paddingRight: 12,
  },
  rowTitle: {
    fontFamily: Design.fonts.medium,
    fontSize: 15,
    color: '#FCFBFD',
  },
  rowDesc: {
    fontFamily: Design.fonts.regular,
    fontSize: 12.5,
    color: '#A6A1A1',
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowValue: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FCFBFD',
  },
  chevron: {
    fontSize: 18,
    color: '#A6A1A1',
    lineHeight: 20,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginLeft: 16,
  },
  dangerButton: {
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 80, 80, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 80, 80, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  dangerButtonPressed: {
    backgroundColor: 'rgba(255, 80, 80, 0.16)',
  },
  dangerButtonText: {
    fontFamily: Design.fonts.medium,
    fontSize: 14,
    color: '#FF6B6B',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  frictionSheet: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#161616',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 22,
    gap: 14,
  },
  frictionTitle: {
    fontFamily: Design.fonts.semibold,
    fontSize: 18,
    color: '#FCFBFD',
  },
  frictionBody: {
    fontFamily: Design.fonts.regular,
    fontSize: 14,
    color: '#A6A1A1',
    lineHeight: 20,
  },
  frictionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  frictionActionsCol: {
    gap: 10,
    marginTop: 6,
  },
  frictionCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frictionCancelSecondaryBtn: {
    paddingVertical: 11,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frictionCancelText: {
    fontFamily: Design.fonts.medium,
    fontSize: 13.5,
    color: '#A6A1A1',
  },
  frictionConfirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#E05353',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frictionConfirmText: {
    fontFamily: Design.fonts.semibold,
    fontSize: 13.5,
    color: '#FCFBFD',
  },
});
