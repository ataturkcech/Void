import React, { useRef } from 'react';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { StyleSheet, Easing, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { VoidNavBar, type TabKey } from '../../src/components/ui/VoidNavBar';
import { AppBackground } from '../../src/components/ui/AppBackground';

// Easy ease cubic bezier curve matching VoidNavBar and Void design system
const EASY_EASE = Easing.bezier(0.25, 0.1, 0.25, 1.0);
const ANIMATION_DURATION = 280;

export default function TabsLayout() {
  const blurTargetRef = useRef<View | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  const activeTab: TabKey =
    pathname === '/insights' || pathname.endsWith('/insights')
      ? 'insights'
      : pathname === '/settings' || pathname.endsWith('/settings')
      ? 'settings'
      : 'home';

  const handleTabPress = (tab: TabKey) => {
    if (tab === activeTab && pathname !== '/apps') return;
    if (tab === 'home') {
      router.navigate('/(tabs)');
    } else if (tab === 'insights') {
      router.navigate('/(tabs)/insights');
    } else if (tab === 'settings') {
      router.navigate('/(tabs)/settings');
    }
  };

  return (
    <View style={styles.root}>
      {/* BlurTargetView wraps the background and scrolling tab scenes so VoidNavBar can blur them in real time */}
      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <AppBackground />
        <Tabs
          initialRouteName="index"
          screenOptions={{
            headerShown: false,
            sceneStyle: styles.scene,
            animation: 'shift',
            transitionSpec: {
              animation: 'timing',
              config: {
                duration: ANIMATION_DURATION,
                easing: EASY_EASE,
              },
            },
            sceneStyleInterpolator: ({ current }) => ({
              sceneStyle: {
                opacity: current.progress.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: [0, 1, 0],
                }),
                transform: [
                  {
                    translateX: current.progress.interpolate({
                      inputRange: [-1, 0, 1],
                      outputRange: [-24, 0, 24],
                    }),
                  },
                ],
              },
            }),
          }}
          tabBar={() => null}
        >
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
        }}
      />
        {/* Hide apps from bottom navigation bar */}
        <Tabs.Screen
          name="apps"
          options={{
            href: null,
          }}
        />
        </Tabs>
      </BlurTargetView>

      <VoidNavBar
        activeTab={activeTab}
        onTabPress={handleTabPress}
        blurTarget={blurTargetRef}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  blurTarget: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scene: {
    backgroundColor: 'transparent',
  },
});
