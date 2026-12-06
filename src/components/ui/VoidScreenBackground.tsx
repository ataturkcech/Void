import React from 'react';
import { View, StyleSheet, StatusBar } from 'react-native';
import { AppBackground } from './AppBackground';

interface VoidScreenBackgroundProps {
  children: React.ReactNode;
}

export const VoidScreenBackground: React.FC<VoidScreenBackgroundProps> = ({ children }) => {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <AppBackground />
      <View style={styles.content}>
        {children}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
});
