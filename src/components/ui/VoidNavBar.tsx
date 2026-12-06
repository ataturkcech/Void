import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, Pressable, LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Path,
  Defs,
  RadialGradient,
  Stop,
  Rect,
} from 'react-native-svg';

import { useNavBarStore } from '../../store/useNavBarStore';
import { ShapeBlur } from './ShapeBlur';

export type TabKey = 'insights' | 'home' | 'settings';

export interface VoidNavBarProps {
  activeTab?: TabKey;
  onTabPress?: (tab: TabKey) => void;
  blurTarget?: React.RefObject<View | null>;
}

// Easy ease cubic bezier curve (standard easy-ease / CSS ease)
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);
const ANIMATION_DURATION = 280;

// Dimensions matching the reference capsule specifications
const PILL_WIDTH = 292;
const PILL_HEIGHT = 68;
const GLOW_WIDTH = 170;

// Exact button centers in space-evenly layout (292 width, 3 buttons of 74 width, 4 gaps of 17.5)
// Insights: 17.5 + 37 = 54.5 | Home: 109 + 37 = 146.0 | Settings: 200.5 + 37 = 237.5
const DEFAULT_TAB_CENTERS: Record<TabKey, number> = {
  insights: 54.5,
  home: 146.0,
  settings: 237.5,
};

// Individual Tab Icon Artwork using exact SVG definitions
const renderTabSvg = (tab: TabKey, isActive: boolean) => {
  const strokeColor = isActive ? '#FCFBFD' : '#A6A1A1';
  const strokeWidth = isActive ? 2.1 : 1.75;

  if (tab === 'insights') {
    // Stats SVG (statsSVG.svg)
    return (
      <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3.81372 11.1254V20.1923C3.81372 20.7211 4.2424 21.1497 4.7712 21.1497H9.5586V11.1254C9.5586 10.5966 9.12992 10.1679 8.60112 10.1679H4.7712C4.2424 10.1679 3.81372 10.5966 3.81372 11.1254Z"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <Path
          d="M20.0909 12.8321H16.2609C15.7321 12.8321 15.3035 13.2607 15.3035 13.7895V21.153H20.0909C20.6197 21.153 21.0483 20.7243 21.0483 20.1955V13.7895C21.0483 13.2607 20.6197 12.8321 20.0909 12.8321Z"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <Path
          d="M9.55859 3.8045V10.1682V21.15H15.3035V3.8045C15.3035 3.27569 14.8748 2.84702 14.346 2.84702H10.5161C9.98727 2.84702 9.55859 3.27569 9.55859 3.8045Z"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  if (tab === 'home') {
    // Home SVG (homeSVG.svg)
    return (
      <Svg width={29} height={29} viewBox="0 0 24 24" fill="none">
        <Path
          d="M17 21H7C4.79086 21 3 19.2091 3 17V10.7076C3 9.30887 3.73061 8.01175 4.92679 7.28679L9.92679 4.25649C11.2011 3.48421 12.7989 3.48421 14.0732 4.25649L19.0732 7.28679C20.2694 8.01175 21 9.30887 21 10.7076V17C21 19.2091 19.2091 21 17 21Z"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M9 17H15"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  // Settings SVG (settingsSVG.svg)
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.3499 8.92293L19.9837 8.7192C19.9269 8.68756 19.8989 8.67169 19.8714 8.65524C19.5983 8.49165 19.3682 8.26564 19.2002 7.99523C19.1833 7.96802 19.1674 7.93949 19.1348 7.8831C19.1023 7.82677 19.0858 7.79823 19.0706 7.76998C18.92 7.48866 18.8385 7.17515 18.8336 6.85606C18.8331 6.82398 18.8332 6.79121 18.8343 6.72604L18.8415 6.30078C18.8529 5.62025 18.8587 5.27894 18.763 4.97262C18.6781 4.70053 18.536 4.44993 18.3462 4.23725C18.1317 3.99685 17.8347 3.82534 17.2402 3.48276L16.7464 3.1982C16.1536 2.85658 15.8571 2.68571 15.5423 2.62057C15.2639 2.56294 14.9765 2.56561 14.6991 2.62789C14.3859 2.69819 14.0931 2.87351 13.5079 3.22396L13.5045 3.22555L13.1507 3.43741C13.0948 3.47091 13.0665 3.48779 13.0384 3.50338C12.7601 3.6581 12.4495 3.74365 12.1312 3.75387C12.0992 3.7549 12.0665 3.7549 12.0013 3.7549C11.9365 3.7549 11.9024 3.7549 11.8704 3.75387C11.5515 3.74361 11.2402 3.65759 10.9615 3.50224C10.9334 3.48658 10.9056 3.46956 10.8496 3.4359L10.4935 3.22213C9.90422 2.86836 9.60915 2.69121 9.29427 2.62057C9.0157 2.55807 8.72737 2.55634 8.44791 2.61471C8.13236 2.68062 7.83577 2.85276 7.24258 3.19703L7.23994 3.1982L6.75228 3.48124L6.74688 3.48454C6.15904 3.82572 5.86441 3.99672 5.6517 4.23614C5.46294 4.4486 5.32185 4.69881 5.2374 4.97018C5.14194 5.27691 5.14703 5.61896 5.15853 6.3027L5.16568 6.72736C5.16676 6.79166 5.16864 6.82362 5.16817 6.85525C5.16343 7.17499 5.08086 7.48914 4.92974 7.77096C4.9148 7.79883 4.8987 7.8267 4.86654 7.88237C4.83436 7.93809 4.81877 7.96579 4.80209 7.99268C4.63336 8.26452 4.40214 8.49186 4.12733 8.65572C4.10015 8.67193 4.0715 8.68752 4.01521 8.71871L3.65365 8.91908C3.05208 9.25245 2.75137 9.41928 2.53256 9.65669C2.33898 9.86672 2.19275 10.1158 2.10349 10.3872C2.00259 10.6939 2.00267 11.0378 2.00424 11.7255L2.00551 12.2877C2.00706 12.9708 2.00919 13.3122 2.11032 13.6168C2.19979 13.8863 2.34495 14.134 2.53744 14.3427C2.75502 14.5787 3.05274 14.7445 3.64974 15.0766L4.00808 15.276C4.06907 15.3099 4.09976 15.3266 4.12917 15.3444C4.40148 15.5083 4.63089 15.735 4.79818 16.0053C4.81625 16.0345 4.8336 16.0648 4.8683 16.1255C4.90256 16.1853 4.92009 16.2152 4.93594 16.2452C5.08261 16.5229 5.16114 16.8315 5.16649 17.1455C5.16707 17.1794 5.16658 17.2137 5.16541 17.2827L5.15853 17.6902C5.14695 18.3763 5.1419 18.7197 5.23792 19.0273C5.32287 19.2994 5.46484 19.55 5.65463 19.7627C5.86915 20.0031 6.16655 20.1745 6.76107 20.5171L7.25478 20.8015C7.84763 21.1432 8.14395 21.3138 8.45869 21.379C8.73714 21.4366 9.02464 21.4344 9.30209 21.3721C9.61567 21.3017 9.90948 21.1258 10.4964 20.7743L10.8502 20.5625C10.9062 20.5289 10.9346 20.5121 10.9626 20.4965C11.2409 20.3418 11.5512 20.2558 11.8695 20.2456C11.9015 20.2446 11.9342 20.2446 11.9994 20.2446C12.0648 20.2446 12.0974 20.2446 12.1295 20.2456C12.4484 20.2559 12.7607 20.3422 13.0394 20.4975C13.0639 20.5112 13.0885 20.526 13.1316 20.5519L13.5078 20.7777C14.0971 21.1315 14.3916 21.3081 14.7065 21.3788C14.985 21.4413 15.2736 21.4438 15.5531 21.3855C15.8685 21.3196 16.1657 21.1471 16.7586 20.803L17.2536 20.5157C17.8418 20.1743 18.1367 20.0031 18.3495 19.7636C18.5383 19.5512 18.6796 19.3011 18.764 19.0297C18.8588 18.7252 18.8531 18.3858 18.8417 17.7119L18.8343 17.2724C18.8332 17.2081 18.8331 17.1761 18.8336 17.1445C18.8383 16.8247 18.9195 16.5104 19.0706 16.2286C19.0856 16.2007 19.1018 16.1726 19.1338 16.1171C19.166 16.0615 19.1827 16.0337 19.1994 16.0068C19.3681 15.7349 19.5995 15.5074 19.8744 15.3435C19.9012 15.3275 19.9289 15.3122 19.9838 15.2818L19.9857 15.2809L20.3472 15.0805C20.9488 14.7472 21.2501 14.5801 21.4689 14.3427C21.6625 14.1327 21.8085 13.8839 21.8978 13.6126C21.9981 13.3077 21.9973 12.9658 21.9958 12.2861L21.9945 11.7119C21.9929 11.0287 21.9921 10.6874 21.891 10.3828C21.8015 10.1133 21.6555 9.86561 21.463 9.65685C21.2457 9.42111 20.9475 9.25526 20.3517 8.92378L20.3499 8.92293Z"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8.00033 12C8.00033 14.2091 9.79119 16 12.0003 16C14.2095 16 16.0003 14.2091 16.0003 12C16.0003 9.79082 14.2095 7.99996 12.0003 7.99996C9.79119 7.99996 8.00033 9.79082 8.00033 12Z"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

interface TabButtonProps {
  tabKey: TabKey;
  isActive: boolean;
  onPress: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}

const TabButton: React.FC<TabButtonProps> = ({ tabKey, isActive, onPress, onLayout }) => {
  const progress = useSharedValue(isActive ? 1 : 0);
  const pressProgress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(isActive ? 1 : 0, {
      duration: ANIMATION_DURATION,
      easing: EASY_EASE,
    });
  }, [isActive, progress]);

  // Selected tab moves slightly above (-5.5px) with easy-ease animation
  const animatedIconStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateY: -5.5 * progress.value },
        { scale: 1 - 0.06 * pressProgress.value },
      ],
    };
  });

  const activeOpacityStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const inactiveOpacityStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
  }));

  const iconWidth = tabKey === 'home' ? 29 : 26;
  const iconHeight = tabKey === 'home' ? 29 : 26;

  return (
    <Pressable
      style={styles.tabButton}
      onPress={onPress}
      onLayout={onLayout}
      onPressIn={() => {
        pressProgress.value = withTiming(1, { duration: 100, easing: EASY_EASE });
      }}
      onPressOut={() => {
        pressProgress.value = withTiming(0, { duration: 160, easing: EASY_EASE });
      }}
      hitSlop={12}
    >
      <Animated.View
        style={[
          { width: iconWidth, height: iconHeight },
          styles.iconRelative,
          animatedIconStyle,
        ]}
      >
        {/* Inactive Icon Layer (smooth cross-fade) */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, inactiveOpacityStyle]}>
          {renderTabSvg(tabKey, false)}
        </Animated.View>

        {/* Active Icon Layer (smooth cross-fade) */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, activeOpacityStyle]}>
          {renderTabSvg(tabKey, true)}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
};

export const VoidNavBar: React.FC<VoidNavBarProps> = ({
  activeTab = 'home',
  onTabPress,
  blurTarget,
}) => {
  const insets = useSafeAreaInsets();
  const [tabCenters, setTabCenters] = useState<Record<TabKey, number>>(DEFAULT_TAB_CENTERS);

  const isNavBarVisible = useNavBarStore((s) => s.navBarVisible);
  const navBarOpacity = useSharedValue(1);
  const navBarTranslateY = useSharedValue(0);
  const navBarScale = useSharedValue(1);

  useEffect(() => {
    if (isNavBarVisible) {
      // Reveal: smooth fade in with subtle upward settle and micro-scale
      navBarOpacity.value = withTiming(1, { duration: 280, easing: EASY_EASE });
      navBarTranslateY.value = withTiming(0, { duration: 280, easing: EASY_EASE });
      navBarScale.value = withTiming(1, { duration: 280, easing: EASY_EASE });
    } else {
      // Fade: smooth fade out with subtle downward dissolve
      navBarOpacity.value = withTiming(0, { duration: 220, easing: EASY_EASE });
      navBarTranslateY.value = withTiming(8, { duration: 220, easing: EASY_EASE });
      navBarScale.value = withTiming(0.96, { duration: 220, easing: EASY_EASE });
    }
  }, [isNavBarVisible, navBarOpacity, navBarTranslateY, navBarScale]);

  // Always reveal navbar on tab switch
  useEffect(() => {
    useNavBarStore.getState().setNavBarVisible(true);
  }, [activeTab]);

  const animatedFadeRevealStyle = useAnimatedStyle(() => ({
    opacity: navBarOpacity.value,
    transform: [
      { translateY: navBarTranslateY.value },
      { scale: navBarScale.value },
    ],
  }));

  const getTargetGlowX = useCallback(
    (tab: TabKey, centers: Record<TabKey, number>) => {
      const center = centers[tab] ?? DEFAULT_TAB_CENTERS[tab];
      return center - GLOW_WIDTH / 2;
    },
    []
  );

  const glowTranslateX = useSharedValue(getTargetGlowX(activeTab, DEFAULT_TAB_CENTERS));

  useEffect(() => {
    glowTranslateX.value = withTiming(getTargetGlowX(activeTab, tabCenters), {
      duration: ANIMATION_DURATION,
      easing: EASY_EASE,
    });
  }, [activeTab, tabCenters, getTargetGlowX, glowTranslateX]);

  const handleTabLayout = useCallback((tabKey: TabKey, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    const measuredCenter = x + width / 2;
    if (measuredCenter > 0) {
      setTabCenters((prev) => {
        if (Math.abs(prev[tabKey] - measuredCenter) > 0.5) {
          return { ...prev, [tabKey]: measuredCenter };
        }
        return prev;
      });
    }
  }, []);

  const animatedGlowStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: glowTranslateX.value }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.outerContainer,
        { bottom: Math.max(20, insets.bottom > 0 ? insets.bottom + 8 : 24) },
        animatedFadeRevealStyle,
      ]}
      pointerEvents={isNavBarVisible ? 'box-none' : 'none'}
    >
      <View style={styles.navBarPill}>
        {/* ShapeBlur optical glass backdrop so content behind the navigation bar blurs through */}
        <ShapeBlur
          size={0.6}
          fill={true}
          color="#ffffff"
          blur={16}
          lensSize={0.3}
          lensSoftness={0.7}
          chroma={0.3}
          idle={true}
          blurTarget={blurTarget}
          borderRadius={PILL_HEIGHT / 2}
        />

        {/* Faint, diffuse radial glow that slides behind the selected tab with easy ease */}
        <Animated.View
          pointerEvents="none"
          style={[styles.glowContainer, animatedGlowStyle]}
        >
          <Svg width={GLOW_WIDTH} height={PILL_HEIGHT} viewBox={`0 0 ${GLOW_WIDTH} ${PILL_HEIGHT}`}>
            <Defs>
              <RadialGradient
                id="tabHaloGlow"
                cx="50%"
                cy="42%"
                rx="48%"
                ry="55%"
              >
                {/* Subtle soft cool luminance matching Void palette */}
                <Stop offset="0%" stopColor="#8FA0FF" stopOpacity="0.14" />
                <Stop offset="35%" stopColor="#8FA0FF" stopOpacity="0.06" />
                <Stop offset="70%" stopColor="#8FA0FF" stopOpacity="0.015" />
                <Stop offset="100%" stopColor="#8FA0FF" stopOpacity="0.0" />
              </RadialGradient>
            </Defs>
            <Rect width={GLOW_WIDTH} height={PILL_HEIGHT} fill="url(#tabHaloGlow)" />
          </Svg>
        </Animated.View>

        {/* Tab 1: Stats / Insights */}
        <TabButton
          tabKey="insights"
          isActive={activeTab === 'insights'}
          onPress={() => onTabPress?.('insights')}
          onLayout={(e) => handleTabLayout('insights', e)}
        />

        {/* Tab 2: Home */}
        <TabButton
          tabKey="home"
          isActive={activeTab === 'home'}
          onPress={() => onTabPress?.('home')}
          onLayout={(e) => handleTabLayout('home', e)}
        />

        {/* Tab 3: Settings */}
        <TabButton
          tabKey="settings"
          isActive={activeTab === 'settings'}
          onPress={() => onTabPress?.('settings')}
          onLayout={(e) => handleTabLayout('settings', e)}
        />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  navBarPill: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 0,
    position: 'relative',
    overflow: 'hidden',
    // Android elevation & shadow
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
  },
  glowContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: GLOW_WIDTH,
    height: PILL_HEIGHT,
  },
  tabButton: {
    width: 74,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconRelative: {
    position: 'relative',
  },
  iconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
