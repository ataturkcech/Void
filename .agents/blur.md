---
name: senior-blur-glass
description: Use whenever a UI needs blur, glass, frosted, translucent, backdrop-filter, depth-of-field, or "premium / high-end / liquid glass" surfaces. Produces senior-level, restrained, physically believable blur, not generic AI glassmorphism.
---

# Senior-Level Blur & Glass

Goal: every blurred surface looks like it was crafted by a senior product designer at a top studio. It feels like real frosted glass sitting over real content: calm, legible, quiet, expensive.

If you are about to write `backdrop-filter: blur(20px); background: rgba(255,255,255,0.2);` and stop, STOP. That is the junior version. Follow this entire skill.

---

## 0. Core philosophy (read first)

1. **Blur is a material, not an effect.** Glass has thickness, tint, edges, light and shadow. Blur alone is 20% of the material.
2. **Blur must have something to blur.** A glass panel over a flat color is just a gray rectangle. Always guarantee rich content behind it (photo, gradient mesh, shapes, imagery, other UI).
3. **Restraint = luxury.** One glass hierarchy per screen. Maximum 2 glass layers stacked. Most of the screen stays solid and calm.
4. **Glass serves hierarchy.** Glass = floating, temporary, interactive layer (sheets, menus, nav, segmented controls, cards over imagery). Never glass for the main content body or every card.
5. **Legibility is non-negotiable.** Text on glass must pass contrast (WCAG AA minimum: 4.5:1 body, 3:1 large). Fix with tint and scrim, never by making text bolder or by adding random shadows.
6. **Tint from the environment.** The glass takes the hue of what is behind it (teal glass over teal, warm taupe glass over a warm room). Never default to white/gray glass on everything.
7. **Details decide seniority:** edge highlight, inner shadow, noise grain, saturation boost, concentric radii, soft layered shadows.

---

## 1. The anatomy of believable glass (the 8 layers)

Build every glass surface from these layers, in this order:

| # | Layer | Purpose | Implementation |
|---|-------|---------|----------------|
| 1 | Backdrop blur | Defocus what's behind | `backdrop-filter: blur(Xpx)` |
| 2 | Saturation/brightness lift | Glass is never dull; blurred colors desaturate and look muddy | `saturate(140-180%)` and optionally `brightness(1.05)` in the same backdrop-filter |
| 3 | Tint fill | Sets mood and guarantees contrast | semi-transparent color sampled from the backdrop hue |
| 4 | Top-light gradient | Light falls from the top; surface is slightly brighter at top-left | `linear-gradient(160deg, rgba(255,255,255,.14), rgba(255,255,255,.02) 40%, rgba(0,0,0,.04))` layered over the tint |
| 5 | Edge highlight (rim light) | Defines the glass edge, the single biggest realism cue | 1px inner border, brighter at top, fading to near-transparent at bottom (see recipe) |
| 6 | Inner shadow / inner glow | Gives thickness | `inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px 0 rgba(0,0,0,.08)` |
| 7 | Outer shadow | Separates from background; soft, layered, tinted, never harsh black | 2 to 3 stacked shadows (see tokens) |
| 8 | Grain | Kills banding, adds tactility | 2 to 4% opacity noise overlay (SVG feTurbulence or tiny PNG) |

Missing layers 4 to 8 is what makes glass look "AI-generated."

---

## 2. Blur radius scale (use tokens, never random numbers)

Blur values are a system. Pick from this scale only.

```
--blur-xs:   6px    /* tiny chips, tooltips on busy imagery */
--blur-sm:  12px    /* segmented controls, pills, small buttons */
--blur-md:  20px    /* cards, popovers, menus */
--blur-lg:  32px    /* sheets, dialogs, nav bars over photos */
--blur-xl:  48px    /* full-screen overlays, modal scrims */
--blur-2xl: 72px    /* ambient background orbs (not UI surfaces) */
```

Rules:
- Small surfaces get smaller blur; large surfaces get larger blur. A 40px-tall pill with `blur(48px)` looks wrong (the edge sample bleeds).
- Over detailed photos, go higher (24 to 40px). Over soft gradients, go lower (12 to 20px) so the glass doesn't turn into flat paint.
- Never exceed 48px on a UI surface unless it is a full-screen scrim.
- Saturation boost scales opposite: more blur → slightly more saturate (150 to 180%).

---

## 3. Design tokens (drop-in)

```css
:root {
  /* Blur */
  --blur-sm: 12px;
  --blur-md: 20px;
  --blur-lg: 32px;

  /* Saturation */
  --glass-sat: 160%;

  /* Radii (concentric rule: inner = outer - padding) */
  --r-pill: 999px;
  --r-card: 32px;
  --r-sheet: 40px;

  /* Light glass (on light backgrounds) */
  --glass-light-tint: rgba(255, 255, 255, 0.38);
  --glass-light-border-top: rgba(255, 255, 255, 0.75);
  --glass-light-border-bottom: rgba(255, 255, 255, 0.12);

  /* Dark glass (on dark / photographic backgrounds) */
  --glass-dark-tint: rgba(24, 24, 28, 0.32);
  --glass-dark-border-top: rgba(255, 255, 255, 0.28);
  --glass-dark-border-bottom: rgba(255, 255, 255, 0.04);

  /* Shadows (layered, soft) */
  --shadow-glass-sm:
    0 1px 2px rgba(0,0,0,.06),
    0 4px 12px rgba(0,0,0,.08);
  --shadow-glass-md:
    0 2px 4px rgba(0,0,0,.05),
    0 8px 24px rgba(0,0,0,.10),
    0 24px 48px -12px rgba(0,0,0,.18);
  --shadow-glass-lg:
    0 4px 8px rgba(0,0,0,.05),
    0 16px 40px rgba(0,0,0,.14),
    0 40px 80px -16px rgba(0,0,0,.28);
}
```

---

## 4. The master recipe (CSS)

### 4.1 Base glass surface

```css
.glass {
  position: relative;
  isolation: isolate;                       /* contains blend + pseudo layers */
  border-radius: var(--r-card);
  background:
    linear-gradient(160deg, rgba(255,255,255,.16) 0%, rgba(255,255,255,.03) 45%, rgba(0,0,0,.04) 100%),
    var(--glass-tint, var(--glass-dark-tint));
  -webkit-backdrop-filter: blur(var(--blur-md)) saturate(var(--glass-sat));
          backdrop-filter: blur(var(--blur-md)) saturate(var(--glass-sat));
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.30),     /* top rim light */
    inset 0 -1px 0 rgba(0,0,0,.10),          /* bottom thickness */
    var(--shadow-glass-md);
}

/* Gradient rim: bright top, fades out toward bottom. This is the signature detail. */
.glass::before {
  content: "";
  position: absolute; inset: 0;
  border-radius: inherit;
  padding: 1px;                               /* rim thickness */
  background: linear-gradient(
    180deg,
    var(--rim-top, rgba(255,255,255,.55)) 0%,
    rgba(255,255,255,.10) 35%,
    rgba(255,255,255,.04) 65%,
    var(--rim-bottom, rgba(255,255,255,.18)) 100%
  );
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
          mask-composite: exclude;
  pointer-events: none;
}

/* Grain: prevents banding, adds material feel */
.glass::after {
  content: "";
  position: absolute; inset: 0;
  border-radius: inherit;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .5 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  opacity: .05;
  mix-blend-mode: overlay;
  pointer-events: none;
}
```

### 4.2 Tinting from the environment (critical)

Glass hue follows the backdrop. Never leave it neutral gray by default.

```css
/* Teal environment (like an "Insight" screen on a deep teal gradient) */
.glass--teal {
  --glass-tint: rgba(120, 190, 190, 0.18);
  --rim-top: rgba(200, 255, 250, .55);
}

/* Warm taupe environment (like a "Do Not Disturb" card over a warm interior) */
.glass--warm {
  --glass-tint: rgba(170, 140, 105, 0.34);
  --rim-top: rgba(255, 240, 220, .50);
}

/* Cool neutral on light UI */
.glass--frost {
  --glass-tint: rgba(255, 255, 255, 0.42);
  --rim-top: rgba(255, 255, 255, .85);
  --rim-bottom: rgba(255,255,255,.25);
}
```

Method for choosing tint: take the dominant midtone of the backdrop, desaturate slightly, set alpha 0.18 to 0.40. Darker backdrop → lower alpha. Busier backdrop → higher alpha.

### 4.3 Tailwind equivalent (when the builder uses Tailwind)

Tailwind utilities alone cannot do the rim and grain. Define a component class in global CSS using the recipe above, then use Tailwind only for layout:

```html
<div class="glass glass--warm p-6 w-[360px]"> ... </div>
```

Never rely on `bg-white/20 backdrop-blur-xl` alone.

---

## 5. Component patterns (match the reference quality)

### 5.1 Glass segmented control (Week / Month)
- Track: very subtle glass, `blur-sm`, tint alpha 0.10 to 0.16, pill radius, 1px low-contrast rim.
- Selected thumb: a second, brighter glass pill inside the track. Higher tint alpha (0.22 to 0.30), brighter top rim, small soft shadow `0 2px 8px rgba(0,0,0,.18)`.
- Inactive label: 65 to 70% white. Active label: 100% white, weight 500 to 600.
- Thumb radius = track radius minus padding (concentric). Padding 4px.
- Animate the thumb with a spring or `cubic-bezier(.3,.9,.3,1)` at 280 to 360ms. Never linear.

```css
.seg { padding: 4px; border-radius: 999px; --glass-tint: rgba(255,255,255,.10); backdrop-filter: blur(12px) saturate(150%); }
.seg__thumb { border-radius: 999px; background: rgba(255,255,255,.22); box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 2px 8px rgba(0,0,0,.18); transition: transform .32s cubic-bezier(.3,.9,.3,1), width .32s cubic-bezier(.3,.9,.3,1); }
```

### 5.2 Glass mode card / bottom sheet (Do Not Disturb)
- Large radius (32 to 44px), `blur-lg`, warm/neutral tint matching the scene, `shadow-glass-lg`.
- Header icon row: circular glass buttons (`blur-sm`, alpha .14). Active one flips to solid near-white with a dark glyph (strong state contrast, no glow).
- Eyebrow label ("Mode"): 12 to 13px, 60% white, normal case.
- Title: 34 to 40px, weight 500 to 600, tight tracking (-0.02em), 100% white.
- Divider: 1px hairline, `rgba(255,255,255,.18)`.
- List rows: 56 to 64px tall, 17 to 20px type. Selected row = filled glass pill (`rgba(255,255,255,.16)`, rim light) with a checkmark on the left. Unselected rows have no container.
- Row inner padding aligns to the same left edge as the title (shared optical margin).

### 5.3 Glass navigation / tab bars
- Floating, inset from edges by 12 to 16px, pill or large radius.
- `blur-lg`, tint alpha .28 to .40, shadow-glass-md.
- Content scrolls underneath. Add safe-area padding to the scroll content so nothing hides behind the bar.

### 5.4 Modal scrim
- Not black. Use `backdrop-filter: blur(var(--blur-xl)) saturate(120%)` plus `rgba(10,10,14,.35)`. Page behind should still read as a color field.

### 5.5 Progressive (variable) blur, the senior move
Blur that ramps from sharp to blurred, used for headers/footers over scrolling content. Eliminates the hard "glass band" edge.

```css
.progressive-blur { position: absolute; inset: 0 0 auto 0; height: 120px; pointer-events: none; }
.progressive-blur > i { position: absolute; inset: 0; }
/* stack 5 layers, each with increasing blur and a shifting mask */
.progressive-blur > i:nth-child(1){ backdrop-filter: blur(1px);  mask: linear-gradient(to bottom, #000 0%,  #000 20%, transparent 40%); }
.progressive-blur > i:nth-child(2){ backdrop-filter: blur(2px);  mask: linear-gradient(to bottom, #000 10%, #000 35%, transparent 55%); }
.progressive-blur > i:nth-child(3){ backdrop-filter: blur(4px);  mask: linear-gradient(to bottom, #000 25%, #000 50%, transparent 70%); }
.progressive-blur > i:nth-child(4){ backdrop-filter: blur(8px);  mask: linear-gradient(to bottom, #000 40%, #000 65%, transparent 85%); }
.progressive-blur > i:nth-child(5){ backdrop-filter: blur(16px); mask: linear-gradient(to bottom, #000 55%, #000 80%, transparent 100%); }
```
Reverse the gradient direction for bottom bars. Add a faint tint gradient (bg color 0 → 60% alpha) on top for legibility.

### 5.6 Depth-of-field blur (focus pulls)
The Insight reference uses an off-axis, shallow depth-of-field look: sharp header, blurred hero number. Use this for lock states, locked/premium content, transitions and onboarding reveals.
- Use `filter: blur()` (NOT backdrop-filter) on the element itself.
- Scale: 2 to 4px = soft, 6 to 10px = out of focus, 12 to 20px = hidden/placeholder.
- Pair with slight `opacity: .85` and `transform: scale(1.02)` to feel like focus plane movement.
- Animate focus pulls over 500 to 700ms with `cubic-bezier(.2,.7,.2,1)`; blur 12px → 0px, opacity .6 → 1.
- Blurred text must be decorative or locked. Never blur content users need to read.

---

## 6. Backgrounds that make blur work

Glass needs a rich source. Provide at least one:
1. **Mesh gradient**: 3 to 5 radial gradients of analogous hues (e.g., deep teal #0F3A3F → #1E6B70 → #2F8F8A), slightly desaturated, with one lighter bloom at ~70% x, 80% y.
2. **Photography**: real, soft interiors or landscapes (like a warm living room). Darken with a 10 to 25% overlay so white text holds contrast.
3. **Ambient orbs**: 2 to 3 large blurred circles (`filter: blur(72px)`, 40 to 60% opacity) drifting slowly (30 to 60s loops) behind content.
4. **Layered UI**: other cards or content scrolling beneath.

Never place glass over a flat solid color or a pure white page. If the page is flat, add a gradient mesh or hide the glass.

Palette discipline: 1 hue family + 1 accent. Keep chroma low in backgrounds so glass and text lead.

---

## 7. Typography on glass

- Use a refined neutral sans (SF Pro / Inter / Geist / General Sans). Weight 400 to 600. Avoid thin (<300) on blur.
- White text on dark/mid glass: `#fff` for primary, `rgba(255,255,255,.65)` secondary, `.45` tertiary (must still pass contrast; verify).
- Dark text on frosted-light glass: `rgba(10,10,14,.92)` primary, `.60` secondary.
- Tight tracking on large titles (-0.02 to -0.03em), neutral on body.
- Subtle text shadow only if needed: `0 1px 12px rgba(0,0,0,.25)`; never hard drop shadows.
- Numerals: use tabular figures (`font-variant-numeric: tabular-nums`) for stats like "84".

---

## 8. Geometry and spacing rules

- **Concentric radii:** inner radius = outer radius − padding. Never equal radii on nested shapes.
- **Spacing grid:** 4px base. Card padding 20 to 28px. Row gaps 4 to 8px. Icon-button circles 56 to 64px with 12 to 16px gaps.
- **Optical alignment:** left edge of eyebrow, title, divider and row labels share one margin.
- **Hairlines:** 1px (0.5px on retina when supported) at 14 to 22% white.
- **Superellipse corners** (`corner-shape: squircle` where supported, otherwise generous radius) feel more Apple-grade than tight circular corners.

---

## 9. Motion

- Glass elements enter with opacity + translateY(8 to 16px) + blur 8px → 0 over 360 to 480ms, `cubic-bezier(.2,.8,.2,1)`.
- Hover (desktop): rim brightens (+10% alpha), shadow lifts 2px. No scale bounce.
- Press: scale .98, 120ms.
- Parallax: backdrop content may drift 4 to 8px with scroll or device tilt; glass itself stays put. This sells the depth.
- Respect `prefers-reduced-motion`: remove drift and blur-in; keep simple fades.
- Never animate `backdrop-filter` blur radius on large surfaces (expensive, jittery). Animate opacity or transform instead; swap between two pre-blurred layers if needed.

---

## 10. Performance rules

- `backdrop-filter` is GPU heavy. Limit to ≤ 3 simultaneous glass surfaces in view, and keep them small. Avoid on full-screen scrolling lists.
- Do not put `backdrop-filter` on an element whose ancestor also has `filter`, `transform` with `will-change`, `overflow:hidden` + border-radius bugs in Safari. Test. If glass renders flat, restructure: put the blur on a sibling absolutely-positioned layer.
- Add `will-change: transform` only to animated glass, never globally.
- Static glass over a static image: consider pre-blurring the image region (cheaper, pixel-perfect).
- Mobile: reduce blur radius by ~25% and avoid progressive blur stacks of more than 4 layers.
- Always include `-webkit-backdrop-filter` for Safari.

---

## 11. Accessibility and fallbacks (required)

```css
/* No backdrop-filter support → opaque-ish fallback */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass { background: rgba(30, 34, 38, 0.88); }
}

/* User asked for less transparency */
@media (prefers-reduced-transparency: reduce) {
  .glass { backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(28, 32, 36, 0.94); }
  .glass::after { display: none; }
}

/* Forced colors / high contrast */
@media (forced-colors: active) {
  .glass { background: Canvas; border: 1px solid CanvasText; backdrop-filter: none; }
}

@media (prefers-reduced-motion: reduce) {
  * { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

Also:
- Focus rings stay visible on glass: 2px solid `rgba(255,255,255,.9)` + 4px offset ring `rgba(0,0,0,.35)`.
- Touch targets ≥ 44×44px.
- Test text contrast against the *brightest* region behind the glass, not the average.

---

## 12. Native / other stacks

**SwiftUI (iOS 26+ Liquid Glass):** prefer `.glassEffect()` and `GlassEffectContainer`; for earlier: `.background(.ultraThinMaterial)` / `.regularMaterial`, then add the rim via `.overlay(RoundedRectangle(...).strokeBorder(LinearGradient(...), lineWidth: 1))` and layered `.shadow`. Use `.clipShape(.rect(cornerRadius: 32, style: .continuous))` for squircle corners.

**React Native:** `expo-blur` `<BlurView intensity={40} tint="dark" />`, wrap with a gradient border (`expo-linear-gradient`) and an overlay tint View. Keep intensity 25 to 60.

**Flutter:** `BackdropFilter(filter: ImageFilter.blur(sigmaX: 20, sigmaY: 20))` inside `ClipRRect`, plus `DecoratedBox` for tint and gradient border.

**Canvas/WebGL:** use dual-Kawase or Gaussian two-pass blur; add chromatic dispersion at edges (≤1px) for true refraction. Only when asked for "liquid glass" realism.

---

## 13. Advanced: liquid-glass refraction (optional, use sparingly)

For hero moments only (one element per screen), add edge refraction using an SVG displacement filter on the backdrop (Chromium only; provide fallback):

```html
<svg width="0" height="0"><filter id="refract">
  <feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" seed="3" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="G"/>
</filter></svg>
```
```css
.glass--refract { backdrop-filter: url(#refract) blur(8px) saturate(160%); }
```
Keep scale low (≤ 24). If it makes text wobble or hurts legibility, remove it.

---

## 14. Anti-patterns (never do these)

- ❌ Glass on every card, button, and section.
- ❌ `bg-white/10 backdrop-blur-md` and nothing else.
- ❌ Glass over a flat or white background.
- ❌ Blur radius above 48px on UI surfaces, or random values like 17px / 23px.
- ❌ Rainbow gradients, neon glows, or purple-blue "AI gradient" behind glass.
- ❌ Heavy black drop shadows; single-layer shadows.
- ❌ Thin low-contrast gray text on glass.
- ❌ Equal radii on nested elements.
- ❌ Hard 1px solid white borders with uniform opacity (use the gradient rim).
- ❌ Glass cards with a colored left-border accent, emoji icons, or gradient-text headings.
- ❌ Animating blur radius on large areas; bouncy overshoot on glass panels.
- ❌ Blurred text that users must read.
- ❌ Ignoring `prefers-reduced-transparency` and no-support fallbacks.

---

## 15. Build procedure (follow every time)

1. **Decide where glass belongs.** Identify the 1 to 3 floating/interactive surfaces. Everything else is solid.
2. **Create the environment.** Choose/construct the backdrop (mesh, photo, orbs). Verify it has tonal variation.
3. **Sample and set tint.** Pick the hue family from the backdrop; choose alpha by backdrop darkness and busyness.
4. **Pick tokens.** Blur from the scale by surface size; radius from the radius tokens; shadow level by elevation.
5. **Build the 8 layers** (blur+saturate, tint, top-light gradient, rim, inner shadows, outer shadows, grain).
6. **Set typography** with verified contrast against the brightest backdrop region.
7. **Apply concentric geometry and optical alignment.**
8. **Add motion** (enter, press, thumb spring), then reduced-motion variants.
9. **Add fallbacks** (no backdrop-filter, reduced transparency, forced colors).
10. **Run the self-review below.** Fix before shipping.

---

## 16. Senior self-review checklist

Squint at the screen at 50% zoom, then answer:

- [ ] Is the glass obviously glass (edge, thickness, light) and not a gray rectangle?
- [ ] Does the tint belong to the environment?
- [ ] Is there a visible rim highlight that fades toward the bottom?
- [ ] Are shadows soft, layered, and tinted rather than a single dark blob?
- [ ] Is there grain (no visible banding on gradients)?
- [ ] Are blur values from the token scale and sized to the surface?
- [ ] Is there rich content behind each glass surface?
- [ ] Are there at most 2 stacked glass layers and 3 glass surfaces in view?
- [ ] Is every text/background pair AA-compliant on the brightest region?
- [ ] Are radii concentric and edges optically aligned?
- [ ] Do active states have clear contrast (e.g., white pill with dark glyph vs. translucent inactive)?
- [ ] Does it degrade gracefully (no backdrop-filter, reduced transparency, reduced motion)?
- [ ] Is it fast (no animated big blurs, no stacked heavy filters)?
- [ ] Would a senior designer call this restrained and expensive, or "AI glassmorphism"? If the latter, remove effects until it reads calm.

If any box fails, fix it. Quality bar: the result should be indistinguishable from a polished first-party OS or top-tier product studio interface.