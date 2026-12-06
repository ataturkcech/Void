# Pass Screen Animation Specification

This document details the exact animation timing, state transitions, easings, shared values, and user experience flows recorded from the legacy Pass Expired screen before deletion.

## 1. Core Principles & UX Intent
- **Instant Readiness for Pass Expired**: Unlike the standard intervention/detox screen (which uses breathing delays and staggered text reveals to slow down the user), the Pass Expired modal renders UI elements immediately (`duration: 300ms`, no artificial breathing wait time).
- **Smooth Opacity & Translation Entry**: All visual blocks transition from `opacity: 0` to `opacity: 1` and `translateY: 24` to `translateY: 0`.

## 2. Animated Shared Values
```typescript
const REVEAL_TRANSLATE_Y = 24;

// Shared Values
const titleOpacity = useSharedValue(0);
const titleTranslateY = useSharedValue(REVEAL_TRANSLATE_Y);
const subheadingOpacity = useSharedValue(0);
const subheadingTranslateY = useSharedValue(REVEAL_TRANSLATE_Y);
const altChipsOpacity = useSharedValue(0);
const altChipsTranslateY = useSharedValue(REVEAL_TRANSLATE_Y);
const buttonsOpacity = useSharedValue(0);
const buttonsTranslateY = useSharedValue(REVEAL_TRANSLATE_Y);
```

## 3. Timing Parameters & Easings

### Easing Functions
- `easeOutGentle` = `Easing.out(Easing.quad)`
- `easeOutExpoSoft` = `Easing.out(Easing.cubic)`
- `easeInOutSine` = `Easing.inOut(Easing.quad)`

### Timing Comparison

| Screen Mode | Element | Delay | Duration | Easing |
| :--- | :--- | :--- | :--- | :--- |
| **Pass Expired** | Title | 0 ms | 300 ms | `easeOutGentle` |
| **Pass Expired** | Subheading (Message) | 0 ms | 300 ms | `easeOutGentle` |
| **Pass Expired** | Alternative Chips | 0 ms | 300 ms | `easeOutGentle` |
| **Pass Expired** | Action Buttons | 0 ms | 300 ms | `easeOutGentle` |
| *Standard Detox* | Title | 520 ms | 1280 ms | `easeOutGentle` |
| *Standard Detox* | Subheading | 1160 ms | 1120 ms | `easeInOutSine` |
| *Standard Detox* | Alternative Chips | ~2060 ms | 920 ms | `easeOutGentle` |
| *Standard Detox* | Action Buttons | ~2600 ms | 1040 ms | `easeOutGentle` |

## 4. UI Interaction & Haptics
- **Close App Button Press**: Haptic feedback `Vibration.vibrate(30)` -> triggers `handleDetoxClose(targetPackageName)`.
- **Grant Pass Button Press**: Haptic feedback `Vibration.vibrate([20, 50, 20])` -> checks `handleGrantPass(targetPackageName)`. If passes remain, grants bypass; if no passes remain, displays Alert:
  > **No passes remaining**
  > You've used all passes for today. This is part of the structure.
  > Close the app or take one of the mindful alternatives.
- **Mindful Alternative Press**: Haptic feedback `Vibration.vibrate(20)` -> closes app intervention.

## 5. Randomization Features
- **Pass Expired Message Selection**: Randomly selects 1 item from `PASS_EXPIRED_MESSAGES` (54 entries) upon screen mount (`useMemo(() => getRandomPassExpiredMessage(), [])`).
- **Button Order Inversion**: `useMemo(() => Math.random() > 0.5, [])` to swap position of Primary ("Close the app") and Secondary ("Still want in? — X left") buttons to prevent muscle-memory tapping.
