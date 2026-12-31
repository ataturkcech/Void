import { useRef, useCallback } from 'react';
import { NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useNavBarStore } from '../store/useNavBarStore';

export function useScrollNavBar() {
  const setNavBarVisible = useNavBarStore((s) => s.setNavBarVisible);
  const lastScrollY = useRef(0);
  const accumulatedUpScroll = useRef(0);
  const accumulatedDownScroll = useRef(0);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const currentY = event.nativeEvent.contentOffset.y;
      const diff = currentY - lastScrollY.current;

      if (currentY <= 15) {
        // At or near top of screen -> always reveal
        accumulatedUpScroll.current = 0;
        accumulatedDownScroll.current = 0;
        setNavBarVisible(true);
      } else if (diff > 2) {
        // Scrolling down -> accumulate before hiding so micro-scrolls don't twitch
        accumulatedUpScroll.current = 0;
        accumulatedDownScroll.current += diff;
        if (accumulatedDownScroll.current >= 34) {
          setNavBarVisible(false);
        }
      } else if (diff < -2) {
        // Scrolling up -> accumulate upward scroll
        accumulatedDownScroll.current = 0;
        accumulatedUpScroll.current += Math.abs(diff);
        if (accumulatedUpScroll.current >= 44) {
          setNavBarVisible(true);
        }
      }

      lastScrollY.current = currentY;
    },
    [setNavBarVisible]
  );

  return {
    onScroll,
    scrollEventThrottle: 16,
  };
}

