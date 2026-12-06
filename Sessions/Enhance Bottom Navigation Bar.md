# Enhance Bottom Navigation Bar

> **Workspace:** c:\Users\ataka\Documents\void1

---

**User**

make the bottom navigation bar more premium-make it slightly transparent but with high volume blur-kinda glassmorphism; choose more premium icons-now they are looking too outdated; after all bound and run new version to the connected phone

**Assistant**

I’m going to trace the bottom nav implementation first so we can update the styling and icons in the right place, then I’ll wire up a fresh Android build and launch it on the connected phone.

I found the repo structure; now I’m narrowing to the actual tab navigator so we can change the visual layer instead of touching unrelated navigation code. After that I’ll patch the styling and swap in sharper icon choices.

I’ve got the right file: `app/(tabs)/_layout.tsx`. Next I’m reading the current tab styles plus the theme tokens so the glass treatment matches the rest of the app instead of feeling bolted on.

I’ve confirmed the app already has `lucide-react-native`, which is a good upgrade path for cleaner icons. To get real blur instead of just translucent tint, I’m checking whether `expo-blur` is already present or needs to be added cleanly.

Good news: Expo’s bundled native modules include `expo-blur`, so we can add it in a compatible version without improvising. I’m also checking the exact Lucide icon names so the swap is reliable before I edit the tabs file.

---

