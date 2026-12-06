declare module 'react-native-vector-icons/Feather' {
  import React from 'react';
  import { TextStyle, ViewStyle } from 'react-native';

  interface FeatherIconProps {
    name: string;
    size?: number;
    color?: string;
    style?: TextStyle | ViewStyle;
  }

  const FeatherIcon: React.FC<FeatherIconProps>;
  export default FeatherIcon;
}
