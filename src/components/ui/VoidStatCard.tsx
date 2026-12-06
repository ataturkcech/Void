import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { VoidGlassCard } from './VoidGlassCard';
import { Design } from '../../theme/design';

interface VoidStatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
}

export const VoidStatCard: React.FC<VoidStatCardProps> = ({
  label,
  value,
  icon,
}) => {
  return (
    <VoidGlassCard style={styles.card} borderRadius={20}>
      <View style={styles.container}>
        <View style={styles.leftCol}>
          <View style={styles.iconWrap}>{icon}</View>
          <Text style={styles.label}>{label}</Text>
        </View>
        <View style={styles.rightCol}>
          <Text style={styles.value}>{value}</Text>
        </View>
      </View>
    </VoidGlassCard>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    height: 78,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    height: 78,
  },
  leftCol: {
    justifyContent: 'space-between',
    height: '100%',
  },
  iconWrap: {
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  label: {
    fontFamily: Design.fonts.regular,
    fontSize: 12,
    color: '#8A8A93',
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  rightCol: {
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  value: {
    fontFamily: Design.fonts.light,
    fontSize: 34,
    fontWeight: '200',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
});

