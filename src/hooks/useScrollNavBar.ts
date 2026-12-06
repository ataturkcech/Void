import { useRef, useCallback } from 'react';
import { NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useNavBarStore } from '../store/useNavBarStore';

export function useScrollNavBar() {
  const setNavBarVisible = useNavBarStore((s) => s.setNavBarVisible);
  const lastScrollY = useRef(0);
  const accumulatedUpScroll = useRef(0);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const currentY = event.nativeEvent.contentOffset.y;
      const diff = currentY - lastScrollY.current;

      if (currentY <= 15) {
        // At or near top of screen -> always reveal
        accumulatedUpScroll.current = 0;
        setNavBarVisible(true);
      } else if (diff > 8) {
        // Scrolling down -> hide navbar
        accumulatedUpScroll.current = 0;
        setNavBarVisible(false);
      } else if (diff < -5) {
        // Scrolling up -> accumulate upward scroll
        accumulatedUpScroll.current += Math.abs(diff);
        // User makes a bigger scroll up -> slide back in
        if (accumulatedUpScroll.current >= 30) {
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

