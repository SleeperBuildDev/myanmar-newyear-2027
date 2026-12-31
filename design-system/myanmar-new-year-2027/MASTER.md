# Design System Master File — Myanmar New Year 2027 Beat-Drop Countdown

> **LOGIC:** Adapted from UI/UX Pro Max (`--variance 8 --motion 9 --density 4`) to the **Cryo-Breach // Obsidian Ice & Breach Crimson** visual system (`#04060D`, `#080C16`, `#FF1A35`, `#22ECFF`, `#F2F8FF`), built **Mobile-First (`390×844` Telegram WebView)** and scaling seamlessly to Desktop (`1440×900`).

---

**Project:** Myanmar New Year 2027 — 5:15 Beat-Drop Live Sync Countdown (`Jan 1, 2027 · 00:00:00 MMT`)  
**Category:** Interactive 3D Audio-Reactive Countdown & Beat-Drop Fireworks Arena  
**Design Dials:** Variance 8/10 (Cyber-Tactical Sharp Geometry) | Motion 9/10 (Audio-Reactive WebGL + GSAP) | Density 4/10 (Generous 3D Stage)

---

## Global Rules

### Color Palette (Cryo-Obsidian Ice & Breach Crimson)

> **STRICT RULE:** ZERO plain flat white or light-grey backgrounds anywhere.

| Role | Value | CSS Variable | Usage |
|------|-------|--------------|-------|
| Canvas Void | `#04060D` | `--color-void` | Root viewport, WebGL backdrop |
| Abyss Shadow | `#0A0610` | `--color-abyss` | Deep crimson-tinted cosmic depth |
| Deep Surface | `#080C16` | `--color-surface` | Modals, elevated tactical glass |
| Raised Surface | `#0E1526` | `--color-surface-raised` | Timeline rail, secondary controls |
| Frosted Glass | `rgba(8, 12, 22, 0.78)` | `--color-glass` | HeaderBar, CountdownHUD, SyncDock |
| Cryo Hairline | `rgba(34, 236, 255, 0.24)` | `--color-hairline-cyan` | Primary glass hairlines |
| Crimson Alert Hairline | `rgba(255, 26, 53, 0.50)` | `--color-hairline-crimson` | Hyperdrive, 5:15 drop marker, corner ticks |
| Breach Crimson | `#FF1A35` | `--color-crimson` | Beat-drop marker, final minute surge, CTA |
| Cryo Ice-Cyan | `#22ECFF` | `--color-cyan` | Armed sync state, active playhead, primary CTA |
| Frost Platinum | `#F2F8FF` | `--color-ink` | Primary headings & countdown numerals |
| Steel Mist | `#94A3B8` | `--color-ink-muted` | Supporting metadata (>= 7.2:1 contrast) |

---

### Typography (Strict Bilingual EN + Myanmar)

- **English:** `Chakra Petch` (600/700) + `Rajdhani` (500/600/700) + `Space Grotesk` (400/500/600) + `JetBrains Mono` (600/700, `tabular-nums`)
- **Burmese (`[data-lang="my"]`):** Self-hosted `MyanmarSquare`, `MyanmarPhetsot`, `Pyidaungsu` (`/myanmar-newyear-2027/fonts/*.woff2`) with **`letter-spacing: 0 !important`**, generous `line-height: 1.58` headings / `1.8` body, zero glyph clipping.

---

### Pre-Delivery Checklist

- [x] ZERO flat white or light-grey backgrounds
- [x] ZERO Unicode emojis as UI icons (100% Lucide SVG icons)
- [x] `cursor-pointer` + visible `#22ECFF` focus rings on all clickable controls
- [x] `min-h-[44px]` touch targets, `100dvh`, `0px` horizontal overflow on `390×844` & `1440×900`
- [x] `prefers-reduced-motion` respected across CSS, GSAP, and WebGL
