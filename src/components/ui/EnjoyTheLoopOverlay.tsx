import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Design } from '../../theme/voidTheme';

const VOID_SILVER = '#FCFBFD';
const FADE_OUT_MS = 280;
const TEXT_FADE_IN_MS = 320;
const TEXT_HOLD_MS = 750;
const TEXT_FADE_OUT_MS = 280;

const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

/**
 * Manages the post-drag transition: fades screen content out while keeping the
 * background, fades in "Enjoy the loop.", fades it out, and invokes the callback.
 */
export function useEnjoyLoopTransition() {
  const contentOpacity = useSharedValue(1);
  const loopTextOpacity = useSharedValue(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const resetTransition = useCallback(() => {
    clearTimers();
    loopTextOpacity.value = withTiming(0, { duration: 180, easing: EASE });
    contentOpacity.value = withTiming(1, { duration: 240, easing: EASE });
    if (mountedRef.current) {
      setIsTransitioning(false);
    }
  }, [clearTimers, contentOpacity, loopTextOpacity]);

  const runEnjoyLoopSequence = useCallback(
    (onReadyToOpen: () => boolean | void | Promise<boolean | void>): Promise<boolean> => {
      clearTimers();
      if (mountedRef.current) {
        setIsTransitioning(true);
      }

      contentOpacity.value = withTiming(0, { duration: FADE_OUT_MS, easing: EASE });

      return new Promise<boolean>((resolve) => {
        const t1 = setTimeout(() => {
          if (!mountedRef.current) {
            resolve(false);
            return;
          }
          loopTextOpacity.value = withTiming(1, { duration: TEXT_FADE_IN_MS, easing: EASE });

          const t2 = setTimeout(() => {
            if (!mountedRef.current) {
              resolve(false);
              return;
            }
            loopTextOpacity.value = withTiming(0, { duration: TEXT_FADE_OUT_MS, easing: EASE });

            const t3 = setTimeout(() => {
              if (!mountedRef.current) {
                resolve(false);
                return;
              }
              Promise.resolve(onReadyToOpen())
                .then((res) => {
                  if (res === false) {
                    resetTransition();
                    resolve(false);
                  } else {
                    resolve(true);
                  }
                })
                .catch(() => {
                  resetTransition();
                  resolve(false);
                });
            }, TEXT_FADE_OUT_MS);
            timersRef.current.push(t3);
          }, TEXT_FADE_IN_MS + TEXT_HOLD_MS);
          timersRef.current.push(t2);
        }, FADE_OUT_MS);
        timersRef.current.push(t1);
      });
    },
    [clearTimers, contentOpacity, loopTextOpacity, resetTransition]
  );

  const contentFadeStyle = useAnimatedStyle(
    () => ({
      opacity: contentOpacity.value,
    }),
    []
  );

  const loopTextStyle = useAnimatedStyle(
    () => ({
      opacity: loopTextOpacity.value,
    }),
    []
  );

  return {
    isTransitioning,
    contentFadeStyle,
    loopTextStyle,
    runEnjoyLoopSequence,
    resetTransition,
  };
}

interface EnjoyTheLoopOverlayProps {
  animatedStyle: ReturnType<typeof useAnimatedStyle>;
}

export function EnjoyTheLoopOverlay({ animatedStyle }: EnjoyTheLoopOverlayProps) {
  const { width } = useWindowDimensions();
  const fontSize = Math.min(35, Math.max(26, Math.round(width * 0.088)));
  const lineHeight = Math.round(fontSize * 1.28);

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View style={[styles.textWrap, animatedStyle]}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.15}
          style={[styles.loopText, { fontSize, lineHeight }]}
        >
          Enjoy the loop.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 26,
    zIndex: 20,
  },
  textWrap: {
    width: '100%',
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  loopText: {
    width: '100%',
    color: VOID_SILVER,
    fontFamily: Design.fonts.semibold,
    fontSize: 35,
    lineHeight: 44,
    letterSpacing: -0.8,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
