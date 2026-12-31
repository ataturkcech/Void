import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  LayoutChangeEvent,
  Platform,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView, type BlurTargetView } from 'expo-blur';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export interface ShapeBlurProps {
  /** Scale factor for the optical lens / shape field (default 0.6) */
  size?: number;
  /** Whether the interior glass volume is filled (default true) */
  fill?: boolean;
  /** Specular & rim tint hex color (default "#ffffff") */
  color?: string;
  /** Backdrop blur radius in logical px (default 16) */
  blur?: number;
  /** Optical lens meniscus thickness relative to half-height (default 0.3) */
  lensSize?: number;
  /** Softness of the lens refraction falloff (default 0.7) */
  lensSoftness?: number;
  /** Chromatic dispersion strength at the glass edge (default 0.3) */
  chroma?: number;
  /** Subtle ambient idle specular motion (default true) */
  idle?: boolean;
  /** Optional SVG/shape source identifier for API parity */
  src?: string;
  /** Target view ref for Android real-time backdrop blur (expo-blur BlurTargetView) */
  blurTarget?: React.RefObject<React.ComponentRef<typeof BlurTargetView> | View | null>;
  /** Corner radius; defaults to half of container height (pill) */
  borderRadius?: number;
  /** Translucent dark glass tint over the blurred backdrop */
  tintColor?: string;
  style?: StyleProp<ViewStyle>;
}

const SHAPE_BLUR_SKSL = `
uniform float2 u_resolution;
uniform float u_radius;
uniform float u_time;
uniform float u_size;
uniform float u_fill;
uniform float u_blur;
uniform float u_lensSize;
uniform float u_lensSoftness;
uniform float u_chroma;
uniform float3 u_color;

float sdRoundedBox(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + float2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float hash12(float2 p) {
  float3 p3 = fract(float3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

half4 main(float2 fragCoord) {
  float2 halfSize = max(u_resolution * 0.5, float2(1.0));
  float2 p = fragCoord - halfSize;
  float r = min(u_radius, min(halfSize.x, halfSize.y));

  float d = sdRoundedBox(p, halfSize, r);
  // Clip outside pill
  float insideMask = 1.0 - smoothstep(-0.75, 0.75, d);
  if (insideMask <= 0.001) {
    return half4(0.0);
  }

  float minHalf = min(halfSize.x, halfSize.y);
  float normEdge = clamp(-d / max(minHalf, 1.0), 0.0, 1.0);

  // Optical lens band driven by lensSize, lensSoftness, and size
  float lensDepth = clamp(u_lensSize * (0.65 + u_size * 0.55), 0.06, 0.95);
  float softness = clamp(u_lensSoftness, 0.05, 1.0);
  float blurSpread = clamp(u_blur / 32.0, 0.15, 1.0);

  // Smooth curved meniscus profile
  float lensProfile = 1.0 - smoothstep(0.0, lensDepth * (0.45 + softness * 0.65), normEdge);
  lensProfile = pow(lensProfile, 1.15 - softness * 0.35);

  // Normalized coordinates for top-light + idle ambient drift
  float2 uv = p / halfSize;
  float driftX = sin(u_time * 6.2831853) * 0.28;
  float driftY = cos(u_time * 6.2831853) * 0.08;
  float2 lightDir = normalize(float2(-0.18 + driftX, -1.0 + driftY));
  float directional = clamp(dot(normalize(uv + float2(0.0, 0.0001)), lightDir) * 0.5 + 0.5, 0.0, 1.0);

  // Top rim light (gentle whisper-subtle hairline, attenuated at curved corners so no bright corners form)
  float cornerSoften = 1.0 - 0.45 * smoothstep(0.55, 1.0, abs(uv.x));
  float topRim = (smoothstep(0.65, -0.95, uv.y) * 0.35 + 0.15) * cornerSoften;
  float rimSharp = 1.0 - smoothstep(0.0, 1.6 + blurSpread * 1.4, -d);

  // Chromatic dispersion along the lens perimeter (RGB channel offset in px)
  float chromaPx = u_chroma * 1.1;
  float dR = sdRoundedBox(p - float2(chromaPx * 0.6, chromaPx * 0.35), halfSize, r);
  float dB = sdRoundedBox(p + float2(chromaPx * 0.6, chromaPx * 0.35), halfSize, r);

  float bandR = (1.0 - smoothstep(0.0, 3.2, abs(dR))) * lensProfile;
  float bandG = (1.0 - smoothstep(0.0, 3.0, abs(d))) * lensProfile;
  float bandB = (1.0 - smoothstep(0.0, 3.2, abs(dB))) * lensProfile;

  float3 chromaTint = float3(
    bandR * 1.06,
    bandG * 1.0,
    bandB * 1.12
  ) * u_chroma * 0.22 * cornerSoften * (0.5 + 0.5 * directional);

  // Specular lens sheen + rim highlight
  float specular = lensProfile * (0.045 + 0.055 * directional) * topRim;
  float rimGlow = rimSharp * (0.075 * topRim + 0.02);

  // Optional filled glass volume sheen (subtle top falloff)
  float volumeSheen = 0.0;
  if (u_fill > 0.5) {
    float topGrad = smoothstep(0.95, -0.95, uv.y);
    volumeSheen = topGrad * (0.03 + 0.015 * directional) * (0.55 + 0.45 * u_size);
  }

  // Subtle anti-banding grain
  float grain = (hash12(fragCoord + fract(u_time) * 100.0) - 0.5) * 0.024;

  float3 rgb = u_color * (specular + rimGlow + volumeSheen) + chromaTint + float3(grain);
  float alpha = clamp((specular + rimGlow + volumeSheen + length(chromaTint) * 0.45) * insideMask, 0.0, 0.85);

  // Premultiplied alpha output for Skia
  return half4(rgb * alpha, alpha);
}
`;

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [isNaN(r) ? 1 : r, isNaN(g) ? 1 : g, isNaN(b) ? 1 : b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [isNaN(r) ? 1 : r, isNaN(g) ? 1 : g, isNaN(b) ? 1 : b];
  }
  return [1, 1, 1];
}

export const ShapeBlur: React.FC<ShapeBlurProps> = ({
  size = 0.6,
  fill = true,
  color = '#ffffff',
  blur = 16,
  lensSize = 0.3,
  lensSoftness = 0.7,
  chroma = 0.3,
  idle = true,
  blurTarget,
  borderRadius,
  tintColor = 'rgba(18, 18, 22, 0.32)',
  style,
}) => {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [reduceMotion, setReduceMotion] = useState(false);

  const idleProgress = useSharedValue(0);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (idle && !reduceMotion) {
      idleProgress.value = 0;
      idleProgress.value = withRepeat(
        withTiming(1, { duration: 7500, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      idleProgress.value = 0;
    }
  }, [idle, reduceMotion, idleProgress]);

  const runtimeEffect = useMemo(() => {
    try {
      return Skia.RuntimeEffect.Make(SHAPE_BLUR_SKSL);
    } catch {
      return null;
    }
  }, []);

  const rgb = useMemo(() => parseHexToRgb(color), [color]);

  const resolvedRadius =
    borderRadius ?? (dimensions.height > 0 ? dimensions.height / 2 : 34);

  const uniforms = useDerivedValue(() => {
    return {
      u_resolution: [dimensions.width || 292, dimensions.height || 68],
      u_radius: resolvedRadius,
      u_time: idleProgress.value,
      u_size: size,
      u_fill: fill ? 1.0 : 0.0,
      u_blur: blur,
      u_lensSize: lensSize,
      u_lensSoftness: lensSoftness,
      u_chroma: chroma,
      u_color: rgb,
    };
  }, [
    dimensions.width,
    dimensions.height,
    resolvedRadius,
    size,
    fill,
    blur,
    lensSize,
    lensSoftness,
    chroma,
    rgb,
  ]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (
      width > 0 &&
      height > 0 &&
      (Math.abs(width - dimensions.width) > 0.5 ||
        Math.abs(height - dimensions.height) > 0.5)
    ) {
      setDimensions({ width, height });
    }
  };

  // Map blur=16 to expo-blur intensity (scale 1..100)
  const blurIntensity = Math.min(100, Math.max(1, Math.round(blur * 2.8)));

  return (
    <View
      onLayout={handleLayout}
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        { borderRadius: resolvedRadius },
        style,
      ]}
    >
      {/* Real-time native backdrop blur so content underneath is visible through the pill */}
      <BlurView
        blurTarget={blurTarget}
        blurMethod={
          Platform.OS === 'android'
            ? blurTarget
              ? 'dimezisBlurView'
              : 'none'
            : undefined
        }
        intensity={blurIntensity}
        blurReductionFactor={3}
        tint={Platform.OS === 'ios' ? 'systemChromeMaterialDark' : 'dark'}
        style={[StyleSheet.absoluteFill, { borderRadius: resolvedRadius }]}
      />

      {/* Translucent dark glass tint to guarantee icon contrast over bright content */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: tintColor, borderRadius: resolvedRadius },
        ]}
      />

      {/* ShapeBlur optical physics layer (lens refraction, rim light, chromatic dispersion, idle drift) */}
      {runtimeEffect && dimensions.width > 0 && dimensions.height > 0 ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill>
            <Shader source={runtimeEffect} uniforms={uniforms} />
          </Fill>
        </Canvas>
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.fallbackRim,
            { borderRadius: resolvedRadius },
          ]}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  fallbackRim: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
});
