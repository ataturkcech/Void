# Void

Premium digital detox app with visual friction, built with Expo SDK 54.

## Features

- **Overview tab** — per-app stats, focus score, prevented sessions, estimated time saved
- **Settings tab** — pick protected apps, pass duration, session estimates, toggles
- **Detox card** — cinematic intervention screen before opening a protected app
- **Persistent storage** — stats and settings saved locally via AsyncStorage + Zustand

## App flow

1. Select apps to protect in **Settings**
2. Tap **Open app** on Overview (or trigger via `void://intercept?appId=instagram`)
3. Void shows the detox card unless a temporary pass is active
4. **Thanks, close the app** → records a prevented session
5. **I want to waste my time** → grants a pass, then opens the target app

## Run

```bash
npm install
npx expo start -c
```

## Project structure

```
app/
  (tabs)/index.tsx      Overview
  (tabs)/settings.tsx   Settings
  detox.tsx             Full-screen intervention modal
src/
  store/useVoidStore.ts Persistent app state
  services/detoxFlow.ts Launch + intervention logic
  screens/VoidScreen.tsx Detox card UI
```

## System-wide interception (next step)

This build fully works inside Void's ecosystem. True device-wide blocking (intercepting Instagram/TikTok from the home screen) requires a **native module**:

- **Android** — Accessibility Service or Usage Stats overlay
- **iOS** — Shortcuts automations or Screen Time API (entitlements)

The app is already wired for native hooks via `void://intercept?appId=<id>` deep links in `src/services/appShield.ts`.
