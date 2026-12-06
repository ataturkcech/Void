import React, { useEffect } from 'react';
import {
  View,
  StyleSheet,
  ViewProps,
  ScrollView,
  RefreshControl,
  Platform,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Design } from '../../theme/design';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
const ANDROID_CUTOUT_FALLBACK = 28;

const SCREEN_TRANSITION_EASE: [number, number, number, number] = [0.25, 0.1, 0.25, 1];
const SCREEN_TRANSITION_DURATION = 280;
const SCREEN_TRANSITION_Y = 6;

const bezier = (curve: readonly [number, number, number, number]) =>
  Easing.bezier(curve[0], curve[1], curve[2], curve[3]);

type ScreenProps = ViewProps & {
  scrollable?: boolean;
  padding?: boolean;
  showHeader?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle?: number;
};

export function Screen({
  scrollable = true,
  padding = true,
  style,
  children,
  refreshing,
  onRefresh,
  onScroll,
  scrollEventThrottle,
  ...rest
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = (Platform.OS === 'ios' ? 49 : 56) + Math.max(insets.bottom, 0);
  const isFocused = true;

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? ANDROID_CUTOUT_FALLBACK : 0,
  );

  const contentStyle = {
    paddingHorizontal: padding ? Design.spacing.lg : 0,
    paddingTop: (padding ? Design.spacing.lg : 0) + topInset,
    paddingBottom: tabBarHeight + 16,
  };

  const focusOpacity = useSharedValue(1);
  const focusTranslateY = useSharedValue(0);
  const hasMounted = useSharedValue(1);

  useEffect(() => {
    if (isFocused) {
      if (hasMounted.value === 0) {
        hasMounted.value = 1;
        focusOpacity.value = withTiming(1, {
          duration: SCREEN_TRANSITION_DURATION,
          easing: bezier(SCREEN_TRANSITION_EASE),
        });
        focusTranslateY.value = withTiming(0, {
          duration: SCREEN_TRANSITION_DURATION,
          easing: bezier(SCREEN_TRANSITION_EASE),
        });
      } else {
        focusOpacity.value = withTiming(1, {
          duration: SCREEN_TRANSITION_DURATION,
          easing: bezier(SCREEN_TRANSITION_EASE),
        });
        focusTranslateY.value = withTiming(0, {
          duration: SCREEN_TRANSITION_DURATION,
          easing: bezier(SCREEN_TRANSITION_EASE),
        });
      }
    } else {
      focusOpacity.value = withTiming(0.88, {
        duration: 200,
        easing: bezier(SCREEN_TRANSITION_EASE),
      });
      focusTranslateY.value = withTiming(-2, {
        duration: 200,
        easing: bezier(SCREEN_TRANSITION_EASE),
      });
    }
  }, [isFocused, focusOpacity, focusTranslateY, hasMounted]);

  const focusAnimatedStyle = useAnimatedStyle(() => ({
    opacity: focusOpacity.value,
    transform: [{ translateY: focusTranslateY.value }],
  }), []);

  return (
    <View
      style={[
        styles.safeArea,
        { paddingLeft: insets.left, paddingRight: insets.right },
        style,
      ]}
      {...rest}
    >
      {scrollable ? (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, contentStyle]}
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={scrollEventThrottle ?? (onScroll ? 16 : undefined)}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing ?? false}
                onRefresh={onRefresh}
                tintColor={Design.colors.accent}
                colors={[Design.colors.accent]}
              />
            ) : undefined
          }
        >
          <Animated.View style={focusAnimatedStyle}>
            {children}
          </Animated.View>
        </ScrollView>
      ) : (
        <Animated.View style={[styles.fixedContent, { paddingHorizontal: padding ? Design.spacing.lg : 0 }, styles.fixedFlex, focusAnimatedStyle]}>
          {children}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  fixedContent: {
    flex: 1,
  },
  fixedFlex: {
    minHeight: 0,
  },
});
