import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, TouchableOpacity, Text, Vibration, Platform, useWindowDimensions } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    withDelay,
    withSpring,
    withSequence,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { VoidIcon } from '../../src/components/ui/VoidIcon';
import { VoidSlideButton } from '../components/ui/VoidSlideButton';
import { EnjoyTheLoopOverlay, useEnjoyLoopTransition } from '../components/ui/EnjoyTheLoopOverlay';
import { Design } from '../theme/voidTheme';
import { getRandomPassExpiredMessage } from '../data/passExpiredMessages';
import { InterventionLevel } from '../types/interventionEvent';
import { getOpeningReasonRule } from '../types/void';
import { useVoidStore } from '../store/useVoidStore';

export type VoidScreenProps = {
    appName?: string;
    openCount?: number;
    opensIn30Min?: number;
    opensIn20Min?: number;
    passDurationMinutes?: number;
    breathingSeconds?: number;
    passesRemaining?: number;
    strictMode?: boolean;
    showAlternatives?: boolean;
    hapticEnabled?: boolean;
    isPassExpired?: boolean;
    isNewOpen?: boolean;
    packageName?: string;
    interventionLevel?: InterventionLevel;
    extensionCount?: number;
    randomizeButtons?: boolean;
    initialButtonsReversed?: boolean;
    onCloseApp?: (reason?: string) => void;
    onGrantPass?: (reason?: string) => boolean | Promise<boolean>;
    onExtendSession?: (extensionMinutes: number) => void;
    onBreathingComplete?: () => void;
};

const VOID_BLACK = '#080707';
const VOID_SILVER = '#FCFBFD';
const VOID_RING_SOFT = 'rgba(237, 241, 248, 0.2)';
const VOID_TEXT_MUTED = '#A6A1A1';
const VOID_TEXT_SOFT = 'rgba(166, 161, 161, 0.5)';

const easeOutLux = Easing.bezier(0.16, 1, 0.3, 1);
const easeInOutLux = Easing.bezier(0.42, 0, 0.58, 1);

export const OPEN_REASONS = [
    'Message someone',
    'Post something',
    'Check something specific',
    'Just checking',
];

function getSubheadingText(
    count: number,
    appName: string,
    level: InterventionLevel = 'GENTLE',
    opensIn30Min?: number,
    opensIn20Min?: number,
): string {
    const n = Math.max(1, Math.floor(count));

    if (level === 'HIGH') {
        const n30 = Math.max(1, Math.floor(opensIn30Min ?? 1));
        return `You keep returning to ${appName}. Your last ${n30} ${n30 === 1 ? 'opening' : 'openings'} happened within 30 minutes.`;
    }

    if (level === 'BALANCED') {
        const n20 = Math.max(1, Math.floor(opensIn20Min ?? opensIn30Min ?? 1));
        return `You've opened ${appName} ${n20} ${n20 === 1 ? 'time' : 'times'} in the last 20 minutes.`;
    }

    if (n >= 100) {
        return '100 attempts. You\'ve officially reached the Void.';
    }

    if (n >= 50) {
        return 'Heavy compulsion detected today. Step away for a moment.';
    }

    switch (n) {
        case 4: return 'Is this the best place for your attention right now?';
        case 3: return 'Small distractions compound into lost hours.';
        case 2: return 'Pause for a second. What do you need?';
        case 1:
        default: return 'Is this intentional right now?';
    }
}

const ANDROID_CUTOUT_FALLBACK = 28;

export function VoidScreen({
    appName = 'app',
    openCount = 0,
    opensIn30Min,
    opensIn20Min,
    passDurationMinutes = 5,
    breathingSeconds = 4,
    passesRemaining = 3,
    strictMode = false,
    showAlternatives = true,
    hapticEnabled = true,
    isPassExpired = false,
    isNewOpen,
    packageName,
    interventionLevel = 'GENTLE',
    extensionCount = 0,
    randomizeButtons = true,
    initialButtonsReversed,
    onCloseApp,
    onGrantPass,
    onExtendSession,
    onBreathingComplete,
}: VoidScreenProps) {
    const [isButtonsReversed, setIsButtonsReversed] = useState<boolean>(() => {
        if (typeof initialButtonsReversed === 'boolean') return initialButtonsReversed;
        return randomizeButtons ? Math.random() < 0.5 : false;
    });

    useEffect(() => {
        if (typeof initialButtonsReversed === 'boolean') {
            setIsButtonsReversed(initialButtonsReversed);
            return;
        }
        if (randomizeButtons) {
            setIsButtonsReversed(Math.random() < 0.5);
        }
    }, [appName, isPassExpired, randomizeButtons, initialButtonsReversed]);

    const effectiveOpens30Min = typeof opensIn30Min === 'number' && Number.isFinite(opensIn30Min) ? opensIn30Min : 0;
    const effectiveOpens20Min = typeof opensIn20Min === 'number' && Number.isFinite(opensIn20Min) ? opensIn20Min : effectiveOpens30Min;
    const isSelectionRequired = !isPassExpired && effectiveOpens30Min >= 4;
    const [selectedReason, setSelectedReason] = useState<string | undefined>(undefined);
    const customReasons = useVoidStore((s) => s.settings?.customOpeningReasons);
    const openingReasonRules = useVoidStore((s) => s.settings?.openingReasonRules);
    const availableReasons = (customReasons && customReasons.length > 0) ? customReasons : OPEN_REASONS;
    const selectedRule = getOpeningReasonRule(selectedReason, openingReasonRules);
    const isNonBlockingReason = selectedRule.mode === 'non_blocking';
    const isMessageSomeoneSelected = Boolean(
        !isNonBlockingReason &&
        selectedReason &&
        selectedReason.trim().toLowerCase().includes('message')
    );
    const isPassLimitExempt = isMessageSomeoneSelected || (isNonBlockingReason && selectedRule.consumePass !== true);
    const isIntentionMissing = isSelectionRequired && (!selectedReason || selectedReason.trim() === '');
    const passButtonDisabled =
        strictMode ||
        (!isPassExpired && passesRemaining <= 0 && !isPassLimitExempt) ||
        isIntentionMissing;
    const insets = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const isCompactHeight = height < 700;
    const isNarrow = width < 360;
    const heroFontSize = Math.min(35, Math.max(26, Math.round(width * 0.088)));
    const heroLineHeight = Math.round(heroFontSize * 1.24);
    const horizontalPad = isNarrow ? 18 : 26;
    const topInset = Math.max(
        insets.top,
        Platform.OS === 'android' ? ANDROID_CUTOUT_FALLBACK : 0,
    );
    const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 12 : 0);
    const [buttonsUnlocked, setButtonsUnlocked] = useState<boolean>(() => Math.max(0, Math.floor(breathingSeconds)) <= 0);

    const passExpiredMessage = useMemo(() => {
        if (extensionCount >= 2) {
            return "Repeated extensions are becoming a pattern.";
        }
        if (extensionCount === 1) {
            return "You've extended this session twice.";
        }
        return getRandomPassExpiredMessage();
    }, [extensionCount]);

    const titleOpacity = useSharedValue(0);
    const titleTranslateY = useSharedValue(8);
    const subheadingOpacity = useSharedValue(0);
    const subheadingTranslateY = useSharedValue(6);
    const reasonOpacity = useSharedValue(0);
    const reasonTranslateY = useSharedValue(6);
    const reasonShakeX = useSharedValue(0);
    const buttonsOpacity = useSharedValue(0);
    const buttonsTranslateY = useSharedValue(8);

    const passGranting = useRef(false);
    const closeClicked = useRef(false);
    const {
        isTransitioning,
        contentFadeStyle,
        loopTextStyle,
        runEnjoyLoopSequence,
    } = useEnjoyLoopTransition();

    useEffect(() => {
        if (hapticEnabled) {
            try { Vibration.vibrate(18); } catch {}
        }

        const ease = Easing.bezier(0.25, 0.1, 0.25, 1);
        const pauseMs = Math.max(0, Math.floor(breathingSeconds)) * 1000;
        const textDuration = pauseMs > 0 ? pauseMs : 280;
        const subDelay = pauseMs > 0 ? Math.min(300, Math.round(pauseMs * 0.15)) : 60;
        const subDuration = Math.max(240, textDuration - subDelay);
        const revealConfig = { duration: 280, easing: ease };

        // Text fades in over the configured pause duration
        titleOpacity.value = withTiming(1, { duration: textDuration, easing: ease });
        titleTranslateY.value = withTiming(0, { duration: Math.min(600, textDuration), easing: ease });

        subheadingOpacity.value = withDelay(subDelay, withTiming(1, { duration: subDuration, easing: ease }));
        subheadingTranslateY.value = withDelay(subDelay, withTiming(0, { duration: Math.min(600, subDuration), easing: ease }));

        if (pauseMs <= 0) {
            reasonOpacity.value = withDelay(120, withTiming(1, revealConfig));
            reasonTranslateY.value = withDelay(120, withTiming(0, revealConfig));
            buttonsOpacity.value = withDelay(180, withTiming(1, revealConfig));
            buttonsTranslateY.value = withDelay(180, withTiming(0, revealConfig));
            setButtonsUnlocked(true);
            if (onBreathingComplete) {
                try { onBreathingComplete(); } catch {}
            }
            return;
        }

        // Keep reasons & action buttons hidden until the pause duration finishes
        setButtonsUnlocked(false);
        reasonOpacity.value = withDelay(pauseMs, withTiming(1, revealConfig));
        reasonTranslateY.value = withDelay(pauseMs, withTiming(0, revealConfig));
        buttonsOpacity.value = withDelay(pauseMs, withTiming(1, revealConfig));
        buttonsTranslateY.value = withDelay(pauseMs, withTiming(0, revealConfig));

        const timer = setTimeout(() => {
            setButtonsUnlocked(true);
            if (onBreathingComplete) {
                try { onBreathingComplete(); } catch {}
            }
        }, pauseMs);

        return () => clearTimeout(timer);
    }, [breathingSeconds]);

    const titleStyle = useAnimatedStyle(() => ({
        opacity: titleOpacity.value,
        transform: [{ translateY: titleTranslateY.value }],
    }), []);

    const subheadingStyle = useAnimatedStyle(() => ({
        opacity: subheadingOpacity.value,
        transform: [{ translateY: subheadingTranslateY.value }],
    }), []);

    const reasonStyle = useAnimatedStyle(() => ({
        opacity: reasonOpacity.value,
        transform: [
            { translateY: reasonTranslateY.value },
            { translateX: reasonShakeX.value },
        ],
    }), []);

    const buttonsStyle = useAnimatedStyle(() => ({
        opacity: buttonsOpacity.value,
        transform: [{ translateY: buttonsTranslateY.value }],
    }), []);

    const handleClose = () => {
        if (!buttonsUnlocked || closeClicked.current) return;
        closeClicked.current = true;
        if (hapticEnabled) {
            try { Vibration.vibrate(25); } catch {}
        }
        if (onCloseApp) {
            onCloseApp(selectedReason ? selectedReason.trim() : undefined);
        }
    };

    const executePassAction = (): boolean | Promise<boolean> => {
        if (isPassExpired && onExtendSession) {
            onExtendSession(2);
            return true;
        }
        if (onGrantPass) {
            const reasonToPass = (selectedReason && selectedReason.trim()) ? selectedReason.trim() : undefined;
            return Promise.resolve(onGrantPass(reasonToPass))
                .then((success) => {
                    if (!success) {
                        passGranting.current = false;
                        return false;
                    }
                    return true;
                })
                .catch(() => {
                    passGranting.current = false;
                    return false;
                });
        }
        return true;
    };

    const handlePass = () => {
        if (!buttonsUnlocked || passGranting.current) return;
        if (isSelectionRequired && (!selectedReason || selectedReason.trim() === '')) {
            if (hapticEnabled) {
                try { Vibration.vibrate([0, 30, 50, 30]); } catch {}
            }
            return;
        }
        passGranting.current = true;
        if (hapticEnabled) {
            try { Vibration.vibrate(25); } catch {}
        }

        // Skip the post-drag "Enjoy the loop." sequence when messaging someone,
        // when no passes remain, or when advancing to the duration-selection step
        if (isMessageSomeoneSelected || (isPassExpired && (passesRemaining <= 0 || !onExtendSession))) {
            return executePassAction();
        }

        return runEnjoyLoopSequence(() => executePassAction());
    };

    const sliderText = useMemo(() => {
        if (isPassExpired) {
            return onExtendSession ? `Slide to extend 2 minutes` : `Slide to extend`;
        }
        if (isIntentionMissing) {
            return `Select intention to continue`;
        }
        if (isNonBlockingReason) {
            return `Slide to continue (${passDurationMinutes}m · +${selectedRule.extendMinutes}m)`;
        }
        if (passesRemaining <= 0) {
            return isMessageSomeoneSelected
                ? `Slide to message (1m)`
                : `No sessions left for ${appName}`;
        }
        if (interventionLevel === 'BALANCED' || interventionLevel === 'HIGH') {
            return `Slide to continue (${passDurationMinutes}m)`;
        }
        return `Slide to continue (${passDurationMinutes}m)`;
    }, [isPassExpired, isIntentionMissing, passesRemaining, isMessageSomeoneSelected, appName, interventionLevel, passDurationMinutes]);

    const showSubheading = isPassExpired || showAlternatives;
    const showReasonPrompt = !isPassExpired && !strictMode && (showAlternatives || effectiveOpens30Min >= 3 || passesRemaining <= 0);
    const isNew = typeof isNewOpen === 'boolean' ? isNewOpen : !isPassExpired;

    return (
        <View style={styles.container}>
            <Animated.View style={styles.root}>
                <StatusBar hidden={true} />
                <Animated.View
                    needsOffscreenAlphaCompositing
                    style={[
                        styles.content,
                        {
                            paddingHorizontal: horizontalPad,
                            paddingTop: Math.max(topInset + (isCompactHeight ? 10 : 18), isCompactHeight ? 18 : 30),
                            paddingBottom: Math.max(bottomInset + (isCompactHeight ? 12 : 20), isCompactHeight ? 16 : 26),
                        },
                        contentFadeStyle,
                    ]}
                    pointerEvents={isTransitioning ? 'none' : 'auto'}
                >
                    <View style={[styles.heroSection, isCompactHeight && { gap: 18 }]}>
                        <View style={styles.statWrap}>
                            <Animated.View style={[titleStyle, { width: '100%' }]}>
                                <Text
                                    allowFontScaling={false}
                                    maxFontSizeMultiplier={1.0}
                                    style={[
                                        styles.statText,
                                        { fontSize: heroFontSize, lineHeight: heroLineHeight },
                                    ]}
                                >
                                    {isPassExpired ? "Your session ended for " : "You're opening "}
                                    <Text allowFontScaling={false} style={styles.appNameHighlight}>{appName}</Text>
                                </Text>
                            </Animated.View>
                            {showSubheading && (
                                <Animated.View style={[subheadingStyle, { width: '100%' }]}>
                                    <Text allowFontScaling={false} maxFontSizeMultiplier={1.0} style={styles.subheadingText}>
                                        {isPassExpired
                                            ? passExpiredMessage
                                            : getSubheadingText(
                                                  openCount,
                                                  appName,
                                                  interventionLevel,
                                                  effectiveOpens30Min,
                                                  effectiveOpens20Min,
                                              )}
                                    </Text>
                                </Animated.View>
                            )}
                        </View>
                    </View>

                    <View
                        style={[
                            styles.actions,
                            { paddingBottom: Math.max(bottomInset, 10) },
                        ]}
                    >
                        {showReasonPrompt && (
                            <Animated.View style={[styles.reasonContainer, reasonStyle]}>
                                <Text allowFontScaling={false} maxFontSizeMultiplier={1.0} style={styles.reasonPromptTitle}>
                                    What are you here to do?
                                </Text>
                                <View style={styles.reasonChipsWrap}>
                                    {availableReasons.map((r) => {
                                        const isSelected = selectedReason === r;
                                        return (
                                            <Pressable
                                                key={r}
                                                onPress={() => setSelectedReason(isSelected ? undefined : r)}
                                                style={[
                                                    styles.reasonChip,
                                                    isSelected && styles.reasonChipSelected,
                                                ]}
                                            >
                                                <Text
                                                    allowFontScaling={false}
                                                    numberOfLines={1}
                                                    adjustsFontSizeToFit
                                                    minimumFontScale={0.85}
                                                    maxFontSizeMultiplier={1.0}
                                                    style={[styles.reasonChipText, isSelected && styles.reasonChipTextSelected]}
                                                >
                                                    {r}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            </Animated.View>
                        )}
                        {(() => {
                            const closeButton = (
                                <TouchableOpacity
                                    key="close-app-button"
                                    onPress={handleClose}
                                    activeOpacity={0.85}
                                    style={[styles.primaryButton, isCompactHeight && { minHeight: 52, paddingVertical: 14 }]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close the app"
                                    disabled={!buttonsUnlocked}
                                >
                                    <VoidIcon name="home" size={16} color={VOID_BLACK} />
                                    <Text
                                        allowFontScaling={false}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                        minimumFontScale={0.85}
                                        maxFontSizeMultiplier={1.0}
                                        style={styles.primaryButtonText}
                                    >
                                        Close the app
                                    </Text>
                                </TouchableOpacity>
                            );

                            const passButton = !strictMode ? (
                                <VoidSlideButton
                                    key="open-pass-slider"
                                    label={sliderText}
                                    disabled={!buttonsUnlocked || passButtonDisabled}
                                    hapticEnabled={hapticEnabled}
                                    completionHoldMs={isMessageSomeoneSelected ? 0 : undefined}
                                    onConfirm={handlePass}
                                    onDisabledPress={() => {
                                        if (isIntentionMissing) {
                                            reasonShakeX.value = withSequence(
                                                withTiming(-7, { duration: 55 }),
                                                withTiming(7, { duration: 55 }),
                                                withTiming(-5, { duration: 50 }),
                                                withTiming(5, { duration: 50 }),
                                                withTiming(0, { duration: 50 })
                                            );
                                            if (hapticEnabled) {
                                                try { Vibration.vibrate([0, 30, 50, 30]); } catch {}
                                            }
                                        }
                                    }}
                                />
                            ) : null;

                            return (
                                <Animated.View
                                    style={[styles.buttonStack, buttonsStyle]}
                                    pointerEvents={buttonsUnlocked ? 'auto' : 'none'}
                                >
                                    <View style={styles.buttonCol}>
                                        {isButtonsReversed ? (
                                            <>
                                                {passButton}
                                                {closeButton}
                                            </>
                                        ) : (
                                            <>
                                                {closeButton}
                                                {passButton}
                                            </>
                                        )}
                                    </View>

                                    {strictMode && (
                                        <View style={styles.strictModeNotice}>
                                            <VoidIcon name="lock" size={12} color={VOID_TEXT_MUTED} />
                                            <Text style={styles.strictModeText}>Strict mode: passes disabled</Text>
                                        </View>
                                    )}
                                </Animated.View>
                            );
                        })()}
                    </View>
                </Animated.View>
                <EnjoyTheLoopOverlay animatedStyle={loopTextStyle} />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: VOID_BLACK,
    },
    root: {
        flex: 1,
        backgroundColor: VOID_BLACK,
    },
    content: {
        flex: 1,
        justifyContent: 'space-between',
        paddingHorizontal: 26,
    },
    heroSection: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 32,
        minHeight: 0,
    },
    statWrap: {
        width: '100%',
        maxWidth: 340,
        alignItems: 'center',
        gap: 14,
    },
    statText: {
        width: '100%',
        color: VOID_SILVER,
        fontFamily: Design.fonts.semibold,
        fontSize: 35,
        lineHeight: 44,
        letterSpacing: -0.9,
        textAlign: 'center',
        includeFontPadding: false,
    },
    appNameHighlight: {
        color: VOID_SILVER,
        fontFamily: Design.fonts.bold,
    },
    subheadingText: {
        width: '100%',
        color: VOID_TEXT_MUTED,
        fontFamily: Design.fonts.regular,
        fontSize: 16,
        lineHeight: 24,
        letterSpacing: -0.2,
        textAlign: 'center',
        paddingHorizontal: 12,
        includeFontPadding: false,
    },
    reasonContainer: {
        width: '100%',
        maxWidth: 360,
        alignSelf: 'center',
        alignItems: 'center',
        gap: 10,
        marginBottom: 6,
    },
    reasonPromptTitle: {
        width: '100%',
        color: VOID_TEXT_MUTED,
        fontSize: 14,
        fontFamily: Design.fonts.medium,
        letterSpacing: -0.1,
        textAlign: 'center',
        includeFontPadding: false,
    },
    reasonChipsWrap: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
    },
    reasonChip: {
        maxWidth: '100%',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 18,
        backgroundColor: 'rgba(236, 240, 247, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(242, 246, 252, 0.05)',
    },
    reasonChipSelected: {
        backgroundColor: 'rgba(242, 244, 248, 0.18)',
        borderColor: 'rgba(242, 246, 252, 0.4)',
    },
    reasonChipText: {
        color: VOID_TEXT_MUTED,
        fontSize: 12,
        fontFamily: Design.fonts.medium,
        includeFontPadding: false,
    },
    reasonChipTextSelected: {
        color: VOID_SILVER,
        fontFamily: Design.fonts.semibold,
    },
    actions: {
        width: '100%',
        maxWidth: 398,
        alignSelf: 'center',
        gap: 20,
    },
    buttonStack: {
        gap: 12,
    },
    buttonCol: {
        flexDirection: 'column',
        gap: 12,
    },
    primaryButton: {
        backgroundColor: '#E6EAF1',
        minHeight: 58,
        paddingVertical: 17,
        paddingHorizontal: 28,
        borderRadius: Design.radius.pill,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        shadowColor: '#E6EBF6',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.14,
        shadowRadius: 18,
        elevation: 4,
    },
    primaryButtonPressed: {
        opacity: 0.96,
        transform: [{ scale: 0.98 }],
    },
    primaryButtonText: {
        color: VOID_BLACK,
        fontFamily: Design.fonts.semibold,
        fontSize: 16,
        letterSpacing: 0.1,
        includeFontPadding: false,
        flexShrink: 1,
    },
    secondaryButton: {
        backgroundColor: 'rgba(236, 240, 247, 0.03)',
        minHeight: 54,
        paddingVertical: 15,
        paddingHorizontal: 24,
        borderRadius: Design.radius.pill,
        borderWidth: 1,
        borderColor: VOID_RING_SOFT,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    secondaryButtonPressed: {
        opacity: 0.82,
        backgroundColor: 'rgba(240, 244, 252, 0.06)',
    },
    secondaryButtonDisabled: {
        borderColor: 'rgba(237, 241, 248, 0.045)',
    },
    secondaryButtonText: {
        color: VOID_TEXT_MUTED,
        fontFamily: Design.fonts.medium,
        fontSize: 14,
        letterSpacing: 0.2,
        textAlign: 'center',
        flexShrink: 1,
    },
    secondaryButtonTextDisabled: {
        color: VOID_TEXT_SOFT,
    },
    strictModeNotice: {
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 6,
        padding: 8,
    },
    strictModeText: {
        color: VOID_TEXT_MUTED,
        fontFamily: Design.fonts.medium,
        fontSize: 12,
    },
});
