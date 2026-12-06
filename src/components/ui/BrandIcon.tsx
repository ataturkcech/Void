import React from 'react';
import Svg, { Defs, LinearGradient, Stop, Rect, G, Polygon } from 'react-native-svg';

type BrandIconProps = {
  size?: number;
};

export function BrandIcon({ size = 20 }: BrandIconProps) {
  return (
    <Svg viewBox="0 0 512 512" width={size} height={size}>
      <Defs>
        <LinearGradient id="sharpSilver" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="45%" stopColor="#F1F5F9" />
          <Stop offset="70%" stopColor="#94A3B8" />
          <Stop offset="100%" stopColor="#64748B" />
        </LinearGradient>
        <LinearGradient id="darkFacet" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#CBD5E1" />
          <Stop offset="100%" stopColor="#475569" />
        </LinearGradient>
      </Defs>

      <Rect width="512" height="512" rx="112" fill="#000000" />

      <G transform="translate(0, 10)">
        <Polygon points="256,40 350,115 315,145 197,145 162,115" fill="url(#sharpSilver)" />
        <Polygon points="256,40 350,115 256,145" fill="#000000" opacity="0.25" />
        <Polygon points="190,145 322,145 310,165 202,165" fill="#FFFFFF" />
        <Polygon points="256,165 175,200 155,265 150,335 180,435 212,355 248,345 248,415 256,425" fill="url(#sharpSilver)" />
        <Polygon points="256,165 337,200 357,265 362,335 332,435 300,355 264,345 264,415 256,425" fill="url(#darkFacet)" />
        <Polygon points="256,230 337,260 327,272 256,245 185,272 175,260" fill="#FFFFFF" />
        <Polygon points="185,282 248,290 248,318 192,318" fill="#000000" />
        <Polygon points="327,282 264,290 264,318 320,318" fill="#000000" />
        <Polygon points="248,290 264,290 264,345 248,345" fill="#000000" />
      </G>
    </Svg>
  );
}
