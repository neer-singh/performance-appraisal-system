# Fluid Type and Spacing Scales, 375px to 3840px

Research date: 2026-12-14. Read-only research; no project files changed.

## What clamp() should look like (min, preferred, max)

### Takeaway
Use `clamp(min, intercept + vw slope, max)` with min and max in rem, and keep the vw slope small so browser zoom still works. Derive the preferred value from the two breakpoints (for example 375px and 1440px) rather than guessing. Cap growth above about 1440px because 4K text beyond that point gains little.

### Cited Findings
- Set min and max in `em`/`rem`, not `px`, so bounds follow the user's font-size preference and respond to zoom — [Utopia-style guidance as summarized from web.dev Baseline fluid type](https://web.dev/articles/baseline-in-action-fluid-type?authuser=580); also [Smashing Magazine, Modern Fluid Typography Using CSS Clamp](https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp).
- Combine a viewport unit with a base value in `calc()`/`clamp()`, not vw alone. The web.dev example is `clamp(1em, 17px + 0.24vw, 1.125em)`, with the vw term kept small so zoom stays effective — [web.dev](https://web.dev/articles/baseline-in-action-fluid-type?authuser=580).
- A viewport-only size (`vw`, `vi`, `cqi`) removes user control and can break WCAG 1.4.4, which requires text to resize to 200% — [web.dev](https://web.dev/articles/baseline-in-action-fluid-type?authuser=580).
- Keep the max at or below about 2.5x the min to pass 1.4.4 in modern browsers; the cited source attributes this to Maxwell Barvian — [web.dev](https://web.dev/articles/baseline-in-action-fluid-type?authuser=580).
- The preferred-value line is `y = (v/100)·x + r`, with `v = 100·(y2 − y1)/(x2 − x1)` and `r = (x1·y2 − x2·y1)/(x1 − x2)`, where x is the viewport in px and y the font size in px; divide r by 16 for rem — [Smashing Magazine](https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp). Its worked example is `clamp(2.25rem, 2vw + 1.5rem, 3.25rem)` for 36px at 600px to 52px at 1400px.
- The Smashing article says JavaScript cannot reliably detect zoom (Visual Viewport `scale` returned the same value regardless of zoom), so a zoom-based fallback is not currently possible — [Smashing Magazine](https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp).
- Utopia's calculator takes a min viewport (default 360px, base 18px, scale 1.2) and max viewport (default 1240px, base 20px, scale 1.25), outputs `--step-*` custom properties on `:root`, and uses rem min/max with a vw middle term. Its page gives no guidance on user font-size settings — [Utopia calculator](https://utopia.fyi/type/calculator/). Utopia's core library is documented as incomplete — [utopia-core npm via search results](https://npmjs.com/utopia-core).
- Fluid sizing is best treated as a complement to responsive typography, not a replacement; per-element container sizing reduces page-wide consistency — [web.dev](https://web.dev/articles/baseline-in-action-fluid-type?authuser=580).

### Inferences
- For this app, use a 16px root (1rem) and a fluid range of about 375px to 1440px, then hold. Above 1440px CSS px, a larger font adds density problems without readability gains for a data app.
- Recommended tokens (derived from the formula above; my calculations, not from a cited source). Each row is min at 375px and max at 1440px.

| Token | Min (375px) | Max (1440px) | clamp() |
|---|---|---|---|
| label | 12px / 0.75rem | 13px / 0.8125rem | `clamp(0.75rem, 0.728rem + 0.094vw, 0.8125rem)` |
| body | 14px / 0.875rem | 16px / 1rem | `clamp(0.875rem, 0.831rem + 0.188vw, 1rem)` |
| h4 (small heading) | 16px | 20px | 1rem to 1.25rem |
| h3 | 20px | 24px | 1.25rem to 1.5rem |
| h2 | 24px | 30px | 1.5rem to 1.875rem |
| h1 | 32px | 44px | `clamp(2rem, 1.736rem + 1.127vw, 2.75rem)` |
| display | 40px | 56px | `clamp(2.5rem, 2.148rem + 1.502vw, 3.5rem)` |

- Check (body): at 375px, 13.3px + 0.70px = 14.0px; at 1440px, 13.3px + 2.7px = 16.0px. Heading and display values check out the same way.
- Ratio: about 1.2 (Minor Third) on mobile, 1.25 (Major Third) on desktop, matching Utopia's defaults. The heading steps above are my choice within that range, not sourced.

### Gaps
- No source confirms specific body/label sizes for a data-dense enterprise app. The values above are my recommendation and must be validated against real tables and forms.
- I did not find an authoritative statement on 4K-specific type sizes.

---

## Ratio and base size (body, label, heading, display)

### Takeaway
Base body on 16px (1rem) with a label one step smaller and a ratio of about 1.2 to 1.25 for headings. The sources here describe scale ratios as a tool (Utopia offers 1.067 to 2) but do not prescribe one value for data apps.

### Cited Findings
- Utopia's calculator offers ratios from 1.067 to 2 per viewport, with defaults of 1.2 (min) and 1.25 (max) — [Utopia calculator](https://utopia.fyi/type/calculator/).
- Material 3's typography system has five roles (display, headline, title, body, label) at large/medium/small sizes. Sources disagree on the total token count (15 baseline, 30 with expressive, 21 for Wear OS, 13 for Compose) — [Android Wear type scale tokens](https://developer.android.com/design/ui/wear/guides/styles/typography/type-scale-tokens); [Material 3 Expressive typography, third-party](https://matraic.github.io/m3e/styles/typography.html). I could not fetch the official m3.material.io type values (the page returned only a title), so the exact sp sizes are a gap.

### Inferences
- The five-role structure (display, headline, title, body, label) from Material 3 is a reasonable model for this app's token names.

### Gaps
- Official Material 3 sp values and line heights were not retrieved. Check m3.material.io/styles/typography directly before quoting numbers.

---

## Should spacing scale with the viewport?

### Takeaway
The two systems checked (Atlassian and Polaris) use fixed token scales, not viewport-scaled spacing. The fluid-spacing argument comes from Utopia, which offers fluid space scales.

### Cited Findings
- Atlassian (ADS) spacing: base unit 8px, token `space.100`, with fixed values from 0 to 80px (steps: 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80) and negatives down to -32px. The page does not describe viewport changes and says responsiveness is a future goal — [Atlassian spacing foundations](https://atlassian.design/foundations/spacing).
- Shopify Polaris spacing is exposed as `--p-space-*` CSS custom properties with fixed named steps; `--p-space-100` is 4px and `--p-space-200` is 8px. The scale is denser at small sizes and sparser as sizes grow; the guidance is to skip at least one step when pairing spaces — [Polaris space tokens](https://polaris-react.shopify.com/tokens/space); [Polaris space guidance (third-party mirror)](https://ss-polaris.vercel.app/design/space). Polaris also has primitive and semantic layout tokens — [Polaris layout tokens](https://polaris-react.shopify.com/design/layout/layout-tokens).
- Utopia provides fluid space scales alongside fluid type, using the same clamp approach — [Smashing Magazine, Meet Utopia](https://smashingmagazine.com/2021/04/designing-developing-fluid-type-space-scales/).

### Inferences
- Fixed 4px-base spacing (Polaris) or 8px-base (Atlassian) is the safer choice for a data-dense app: rows and table cells should not change size with viewport, and fixed spacing keeps density predictable.
- Where a fluid gutter helps, limit it to page or section padding. Example from the same formula: `clamp(1rem, 0.296rem + 3.005vw, 3rem)` gives 16px at 375px and 48px at 1440px (my derivation).
- Do not scale table row height, control height, or the 4px/8px internal grid with viewport. Keep those tokens fixed.

### Gaps
- Material 3 spacing guidance was not retrieved from a fetchable page; I could not confirm whether M3 scales spacing with viewport.
- No source found on how Polaris or Atlassian handle 4K specifically.

---

## Known pitfalls at 4K and high-DPI

### Takeaway
At 4K, the CSS pixel width is what matters, not the physical resolution. Text that is 16px CSS looks the same size at any DPI, but apps that do not honour the OS scale can render small. Keep the fluid range bounded and let the browser and OS scale do the rest.

### Cited Findings
- Microsoft's explanation: on a high-resolution panel, items not properly scaled for the resolution become very small — [Microsoft Q&A (learn.microsoft.com/en-us/answers/a/6857885)](https://learn.microsoft.com/en-us/answers/a/6857885). Some apps ignore Windows scaling; one Q&A reports 300% scaling with app content at 100% scale.
- Windows typically defaults to 200% on a 4K laptop-sized panel — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/6857885).
- Firefox follows the Windows text-size/scaling setting by default, and browser or per-site zoom can enlarge pages without changing system scale — [Mozilla support thread](https://support.mozilla.org/kn/questions/1200250).
- Windows 10/11 can enlarge text only (Accessibility settings) without scaling the whole display — noted in the search results, not verified in detail.
- WCAG 1.4.4 (Resize Text, AA) requires text to resize to 200% without loss of content; whole-page browser zoom is an accepted test method — [W3C Understanding SC 1.4.4](https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html). Above 200%, zoom is more effective than text resizing — same source. WCAG 2.1 SC 1.4.10 Reflow requires content at 400% without two-dimensional scrolling — [W3C Understanding SC 1.4.4 (WCAG 2.2 version)](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html?ref=til.codes).

### Inferences
- A 3840px maximum is only reached at 100% OS scaling on a 4K panel. At 150% it is about 2560 CSS px, and at 200% about 1920 CSS px (standard Windows scaling arithmetic, my inference). A max of 3840 therefore rarely applies; a hold at 1440 to 1920 CSS px matches real 4K usage.
- The main 4K risk for a data app is small text on apps or browsers that ignore OS scale, plus dense tables that stay small. Enforce a 14px body minimum at all sizes and use the rem-based clamp so user settings and browser zoom still work.
- At 200% OS scale, 1rem = 16 CSS px maps to 32 device px, so 16px body text is still legible on 4K; the risk is at 100%, where 14px text on a 4K panel is physically small. Test at 100%, 150%, and 200% on a real 4K display.

### Gaps
- No source found quantifying text legibility at 100% on 4K or the exact threshold for "too small" on high-DPI.
- Windows-specific compatibility-override steps were in search snippets only; I did not fetch the full Microsoft pages.

---

## Sources Summary
- web.dev, Responsive and fluid typography with Baseline CSS features — https://web.dev/articles/baseline-in-action-fluid-type
- Smashing Magazine, Modern Fluid Typography Using CSS Clamp — https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp
- Smashing Magazine, Meet Utopia — https://smashingmagazine.com/2021/04/designing-developing-fluid-type-space-scales/
- Utopia fluid type calculator — https://utopia.fyi/type/calculator/
- Atlassian spacing foundations — https://atlassian.design/foundations/spacing
- Polaris space tokens — https://polaris-react.shopify.com/tokens/space
- W3C Understanding SC 1.4.4 — https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html
- Microsoft Q&A on 4K scaling — https://learn.microsoft.com/en-us/answers/a/6857885
- Mozilla support on Firefox scaling — https://support.mozilla.org/kn/questions/1200250

Unfetched or unverified: Material 3 type values (m3.material.io returned only a title); Polaris full pixel table; Microsoft compatibility steps.
