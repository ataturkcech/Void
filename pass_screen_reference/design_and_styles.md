# Pass Screen Design and Style Tokens Reference

This document catalogs all color definitions, font styles, layout measurements, component specifications, and style blocks for the Pass Expired screen.

## 1. Color Palette

```typescript
const VOID_BLACK = '#040507';         // Dark background root
const VOID_SILVER = '#F2F4F8';        // Main title typography color
const VOID_RING_SOFT = 'rgba(237, 241, 248, 0.2)'; // Secondary button border
const VOID_TEXT_MUTED = 'rgba(231, 236, 245, 0.72)'; // Subheading text color
const VOID_TEXT_SOFT = 'rgba(210, 216, 229, 0.42)'; // Disabled button text color

// Chip & Alternative Colors
const CHIP_BG = 'rgba(236, 240, 247, 0.04)';
const CHIP_BORDER = 'rgba(242, 246, 252, 0.1)';
const CHIP_PRESSED_BG = 'rgba(240, 244, 252, 0.07)';

// Primary Button Colors
const PRIMARY_BTN_BG = '#E6EAF1';
const PRIMARY_BTN_TEXT = '#040507';
```

## 2. Component Hierarchy & Layout Math

```
[Screen Root: #040507]
  ├── [StatusBar: hidden]
  └── [Content View: flex 1, paddingHorizontal 26]
        ├── [Hero Section: flex 1, justifyContent center, alignItems center, gap 28]
        │     └── [Stat Wrap: maxWidth 340, gap 14]
        │           ├── [Title Text: 35px, lineHeight 42, fontSemiBold]
        │           │     "Time's up for <AppName>"
        │           └── [Subheading Text: 16px, lineHeight 24, fontRegular]
        │                 "<Pass Expired Message>"
        │
        └── [Actions Section: maxWidth 398, alignSelf center, gap 20]
              ├── [Mindful Alternatives Section (Pyramid layout)]
              │     ├── [Featured Chip (Top center): width 74%, minWidth 190, maxWidth 252]
              │     └── [Supporting Chips Row (Bottom 2 chips): gap 10, flex 1, maxWidth 152]
              │
              └── [Button Stack: gap 12]
                    ├── [Primary Button: "Close the app" (home icon + text)]
                    │     minHeight: 58, borderRadius: pill (9999), bg: #E6EAF1
                    └── [Secondary Button: "Still want in? — X left" (arrow icon + text)]
                          minHeight: 54, borderRadius: pill (9999), border: VOID_RING_SOFT
```

## 3. Style Definitions (StyleSheet Specs)

```typescript
const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#040507',
    },
    content: {
        flex: 1,
        justifyContent: 'space-between',
        paddingHorizontal: 26,
    },
    heroSection: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 28,
    },
    statWrap: {
        width: '100%',
        maxWidth: 340,
        alignItems: 'center',
        gap: 14,
    },
    statText: {
        color: '#F2F4F8',
        fontSize: 35,
        lineHeight: 42,
        letterSpacing: -1.25,
        textAlign: 'center',
    },
    subheadingText: {
        color: 'rgba(231, 236, 245, 0.72)',
        fontSize: 16,
        lineHeight: 24,
        letterSpacing: -0.2,
        textAlign: 'center',
        paddingHorizontal: 20,
    },
    actions: {
        width: '100%',
        maxWidth: 398,
        alignSelf: 'center',
        gap: 20,
    },
    buttonStack: {
        gap: 12,
        marginTop: 6,
    },
    altChip: {
        backgroundColor: 'rgba(236, 240, 247, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(242, 246, 252, 0.1)',
        borderRadius: 9999,
        paddingHorizontal: 15,
        paddingVertical: 12,
    },
    primaryButton: {
        backgroundColor: '#E6EAF1',
        minHeight: 58,
        paddingVertical: 17,
        paddingHorizontal: 28,
        borderRadius: 9999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    secondaryButton: {
        backgroundColor: 'rgba(236, 240, 247, 0.03)',
        minHeight: 54,
        paddingVertical: 15,
        paddingHorizontal: 24,
        borderRadius: 9999,
        borderWidth: 1,
        borderColor: 'rgba(237, 241, 248, 0.2)',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
});
```
