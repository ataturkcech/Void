import React from 'react';
import { Switch, Platform, StyleSheet } from 'react-native';
import { Design } from '../../theme/design';

type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

export function Toggle({ value, onValueChange, disabled = false }: ToggleProps) {
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{
        false: '#262626',
        true: '#FCFBFD',
      }}
      thumbColor={value ? '#080707' : '#A6A1A1'}
      style={styles.switch}
      ios_backgroundColor="#262626"
    />
  );
}

const styles = StyleSheet.create({
  switch: {
    transform: [{ scaleX: 0.9 }, { scaleY: 0.9 }],
  },
});
