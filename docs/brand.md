# TOWEL PRO brand guide

**Idea:** the weave of intelligence. **Line:** Every thread. Every process. In control.
**Symbol:** the Interlocking TP (Concept A, chosen 18 Dec 2026). The T's crossbar is one thread that runs **over** the P's stem and ends inside the P's eye: the letters are threaded together, as every process in the factory is.
Visual boards (concepts, logo suite, colour and type, applications): the "TOWEL PRO logo concepts" design canvas.

## Logo files (`public/brand/`, all SVG, no fonts needed)

| # | Version | File | Use |
|---|---|---|---|
| 1 | Primary logo | `logo-primary.svg` | Default on white and light grounds |
| 2 | Compact (symbol only) | `symbol.svg` | Where the name is already present; avatars |
| 3 | Horizontal, tight | `logo-horizontal-tight.svg` | Narrow spaces: report headers, website menu bar (no stitch line) |
| 4 | Stacked | `logo-stacked.svg` | Square spaces: sign-in, cover centre, merchandise |
| 5 | Monochrome | `logo-mono-navy.svg`, `logo-mono-white.svg` | One-colour printing, stamps, embroidery |
| 6 | Light background | `logo-primary.svg` | Same artwork as 1 |
| 7 | Dark background | `logo-primary-dark.svg`, `symbol-dark.svg` | On Midnight Navy; the tile steps up to Navy 600 so the square stays visible |
| 8 | Mobile app icon | `app-icon.svg`, `app-icon-512.png`, `app-icon-192.png`, `apple-touch-icon.png` | Phone home screens. Full-bleed square: phones round the corners |
| 9 | Favicon | `favicon.svg`, `favicon-32.png` | Browser tab. Heavier threads so it reads at 16 px |
| 10 | Small header logo | `logo-header.svg`; in the apps `src/shared/Brand.jsx` | App headers |

**Clear space:** half the symbol's height on every side. **Smallest:** symbol 16 px; lockup 96 px wide.
**Do not:** recolour the threads, rotate, stretch, outline, add shadows or gradients, or place the colour logo on busy photos.

## Colour (tokens in `src/shared/brand.css`)

| Role | Name | Hex | Contrast |
|---|---|---|---|
| Primary | Midnight Navy | `#102747` | White text 15.0 : 1 |
| Primary | Textile Blue | `#1769C2` | White text 5.5 : 1; as text on white 5.5 : 1 |
| Primary | Weave Amber | `#E8A735` | Navy text 7.1 : 1. **Not for text on white** (2.1 : 1): graphic use only |
| Primary | White | `#FFFFFF` | |
| Secondary | Navy 600 | `#1F3D6B` | Tile on dark grounds; white text 10.8 : 1 |
| Secondary | Blue 700 | `#12549E` | Pressed actions; white text 7.5 : 1 |
| Secondary | Amber Text | `#8A5A0A` | Amber-family text on light grounds 5.9 : 1 |
| Secondary | Amber 050 / Blue 050 | `#FBF0DA` / `#E8F1FB` | Soft fills |
| Neutral | Slate | `#4D5A75` | Secondary text 6.9 : 1 |
| Neutral | Line / Wash / Ground | `#D6DDEA` / `#EEF2F8` / `#F3F5F9` | Borders, quiet fills, page background |
| Status | OK green / Repair red | `#1E7A4E` / `#B83A28` | 5.3 : 1 / 5.7 : 1 on white |

**Meaning:** amber = "now" and "needs you" (current hour, missed entry, the thread under the name). Blue = "you can act". Red only for repairs and returns. Green only for approved and OK.
Colours that must be told apart also differ in lightness, not only hue (for colour-blind users).

**Weave pattern** (from Concept B): a quiet plain weave in navy tones, for covers, reports and the website. Never behind body text.

## Type

| Use | Font | Weight | Size and spacing |
|---|---|---|---|
| Wordmark | Sora | Bold 700, +6% tracking | Outlined in the logo files; never typed |
| App headings | Manrope | Bold 700 | 24–40 px, line height 1.2, −1% tracking |
| Section headings | Manrope | Semibold 600 | 16–18 px |
| Body | Manrope | Regular 400 | 16 px, line height 1.5 |
| Buttons | Manrope | Semibold 600 | 16–18 px |
| KPI numbers | Manrope | Bold 700 | 26–64 px, tabular figures (numbers don't jump as they change) |
| Tamil | Hind Madurai | 400 / 600 / 700 | 17 px body, line height 1.55, no negative tracking |

**Wordmark weight, evaluated:** Sora Bold and ExtraBold were compared at 48, 22 and 13 px on navy and white. Bold was chosen: ExtraBold's letters crowd at display sizes and glow heavier on navy on low-cost phone screens, while Bold's stroke matches the symbol's thread width. Switching to ExtraBold is a one-line change in the brand build.
**Tamil:** when the screen is in Tamil, Hind Madurai comes first, so Tamil words and the numbers beside them share one design. Language switching is unchanged.
**Fonts are bundled** (no internet needed): Manrope 400/600/700 (Latin only) and Hind Madurai 400/600/700. Browsers download only the files a screen uses. Sora is not loaded by the apps at all.

## In the apps
- Header: logo, a thin divider, then who is signed in (role, or name and employee ID). Phones under 600 px put the logo at the right of the second header line.
- Sign-in: the symbol above the wordmark.
- Browser tab and home-screen icons from `public/brand/`.
- Admin will use the same header and tokens when it is built. The old prototype (`index.html`) is unchanged.
