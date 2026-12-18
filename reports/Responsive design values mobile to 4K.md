# Cap the container and scale type fluidly

The app should keep Tailwind's breakpoint ladder, add 1920 and 2560 CSS-pixel steps, cap the content column near 1536px, and switch to a fluid type scale bounded between 375px and 1440px. Today the frontend has none of these: the main column is locked at **1152px** (`max-w-6xl`, `frontend/src/components/layout/AppShell.tsx:481`), so a 2560 CSS-px screen leaves about **704px of empty space on each side**. Every type size is fixed, and no breakpoint or container value above 1440px exists in code or docs. Touch targets are **28–42px**, and none reach the **44px** that the iOS and Android guidance and WCAG 2.5.5 (AAA) call for. Tables disappear below 768px and are replaced by duplicate card markup. The fixes below are mostly token changes (quick wins), followed by structural work on tables, the tablet navigation and the touch sizes. The cap, the 1920/2560 steps and the clamp values are my recommendations, not published standards; they should be checked in a browser at the widths listed in the gaps section.

## What "4K" means in CSS pixels

A 4K panel is 3840 physical pixels wide, but a browser lays out in CSS pixels, which equal physical pixels divided by the OS scale factor. At **100% scaling a 4K panel gives 3840 CSS px**, at **150% it gives 2560 CSS px**, and at **200% it gives 1920 CSS px** ([PC Gamer](https://www.pcgamer.com/the-secret-problem-with-4k-display-scaling) reports the same 2560×1440 and 1920×1080 equivalents). Windows often defaults to 200% on a 4K laptop-sized panel ([Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/6857885), per the type_spacing note). Office users on a 4K monitor most likely run 125–150%, so the **2560 CSS px** case is the realistic 4K target, with **1920** as the common desktop width. The 3840 case only arises at 100% scaling, which is rare for a desktop office app, so it should be a smoke test, not a layout target. The 150% and 100% usage rates are inferences; no enterprise or HR data was found (`research_notes/.../breakpoints.md`, "4K displays in CSS pixels").

## Proposed tokens against current values

| Token | Current (code or docs) | Proposed | Basis |
|---|---|---|---|
| Breakpoints | Tailwind defaults: sm 640, md 768, lg 1024, xl 1280, 2xl 1536; no `screens` override (`frontend/tailwind.config.js`) | Keep the five defaults; add `3xl` 1920 and `4xl` 2560 for density and spacing only | Defaults match Tailwind ([docs](https://tailwindcss.com/docs/breakpoints)); 1920/2560 are inferences |
| Main container max-width | `max-w-6xl` = 1152px at every width (`AppShell.tsx:481`) | `max-width: 96rem` (1536px), centred | Bootstrap caps at 1320px for marketing pages ([docs](https://getbootstrap.com/docs/5.3/layout/containers/)); 1440–1600 is my inference for data apps |
| Horizontal page padding | `p-4` (16px), `sm:p-6` (24px) (`AppShell.tsx:481`) | `clamp(16px, 2.5vw, 48px)` | Pattern from the notes; not sourced in code |
| Body text | `text-sm` 14px; `text-xs` 12px used 156 times (`index.css`, `Table.tsx`) | `clamp(0.875rem, 0.831rem + 0.188vw, 1rem)` (14px at 375, 16px at 1440) | Formula from [Smashing Magazine](https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp) and [web.dev](https://web.dev/articles/baseline-in-action-fluid-type); values my derivation |
| Label / eyebrow | `text-[11px]` eyebrow (`index.css:73`), 10px and 9px variants | `clamp(0.75rem, 0.728rem + 0.094vw, 0.8125rem)`; drop the 9px and 10px uses | Derived; sub-12px text is below common minimums (inference) |
| H1 | Docs: page title 20–24px semibold (`docs/DESIGN_SYSTEM.md:51`); code `text-2xl`/`text-3xl` fixed | `clamp(2rem, 1.736rem + 1.127vw, 2.75rem)` (32px to 44px) | Derived; the docs' 20–24px would need reconciling |
| Spacing grid | 4px base (`DESIGN_SYSTEM.md:52`) | Keep fixed; fluid only for page padding | Atlassian and Polaris use fixed scales ([Atlassian](https://atlassian.design/foundations/spacing), [Polaris](https://polaris-react.shopify.com/tokens/space)) |
| Sidebar | `w-64` = 256px, shown at `lg` (`AppShell.tsx:288`); docs 256px; Stitch 248px (`design/stitch/DESIGN.md:30`) | 256px at lg and up; 56–72px icon rail at md (inference) | Android window classes ([docs](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes)) suggest the model; widths are inferences |
| Drawer / modal | Drawer `max-w-xl` 576px, left `w-72` (`Drawer.tsx:11-12`); modal `max-w-lg` 512px (`Modal.tsx:26`) | Keep; modals may grow to `max-w-2xl` on lg+ | Keep current values unless tested |
| Touch targets | Icon ~32px (`Button.tsx:27`); sm 34px; default 38px (`Button.tsx:6`); select 40px; tabs 34px (`Tabs.tsx:40`) | 44px minimum on coarse pointers; 48px for primary actions; 8px gap; 32px allowed on fine pointers in dense tables | Apple 44pt ([tips](https://developer.apple.com/design/tips)); Material 48dp ([Google](https://support.google.com/accessibility/android/answer/7101858)); WCAG 2.5.8 AA floor 24px ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)) |
| Tables | Hidden below 768px (`hidden overflow-x-auto md:block`) with a separate card list (`md:hidden`) on four pages; `TableContainer` unused (`ui/Table.tsx:6-7`) | Scroll wrapper with `TableContainer` at every width, or one responsive table pattern; hide low-priority columns at md | Prevents two markups per table |

## Priority actions

The quick wins are token and class changes that touch a few lines each. The structural items change layout patterns and need page-by-page testing.

| Priority | Action | Type | Where |
|---|---|---|---|
| 1 | Raise the main cap from `max-w-6xl` to `max-w-[96rem]` and add the `3xl`/`4xl` breakpoints in `tailwind.config.js` | Quick win | `AppShell.tsx:481`, `tailwind.config.js` |
| 2 | Set minimum touch size to 44px on `pointer: coarse` for the icon button, sm and default Button sizes, Select and Tabs | Quick win | `Button.tsx:24-27`, `Select.tsx:24-25`, `Tabs.tsx:40` |
| 3 | Replace the `text-[10px]`, `text-[9px]` and `text-[11px]` uses with the label token | Quick win | 45 uses across `frontend/src` |
| 4 | Fix the docs and code conflicts: tablet navigation (`DESIGN_SYSTEM.md:56-62`), KPI grid (`AnalyticsPage.tsx:192, 350`), sidebar width (248px vs 256px) | Quick win (decision) | docs and code |
| 5 | Add the fluid type tokens (body, label, h1) in `index.css` and map Tailwind font sizes to them | Structural | `index.css:58-83` |
| 6 | Replace the mobile card-list duplicates with one scrollable table pattern, using `TableContainer` | Structural | `AdminPortalPage.tsx`, `CalibrationPage.tsx:429-436`, `CompensationPage.tsx:312-324`, `TeamGoalsPage.tsx:289-322` |
| 7 | Add an md icon rail in place of the drawer for 768–1023px, keep the lg sidebar at 256px | Structural | `AppShell.tsx:288, 306-313` |
| 8 | Make fixed grids responsive: `grid-cols-5` bell-curve labels, `lg:grid-cols-12` panels with no md step | Structural | `CalibrationPage.tsx:336, 326, 869`; `AnalyticsPage.tsx:289` |

## Gaps and unverified

Everything below was derived from class strings, not measured in a browser. **Rendered widths, touch sizes and text sizes are unverified** at any width. The notes list which pages were not checked for overflow (Feedback360, GrowthPip, SelfReview, MyGoals, ManagerReviews, Analytics; `current_audit.md`, Tables section).

The **1440–1600px container cap is an inference** from Bootstrap's pattern and the notes' reasoning about table readability. No source for enterprise or data-dense container widths was found. Similarly, the **1920 and 2560 breakpoints are recommendations**, not published standards; no authoritative source names them. The **3840 breakpoint is rejected by inference** only, and the notes found no source saying it is standard.

Several sources were not retrieved in full. Apple's HIG layout page returned only a title, and the 44pt rule comes from search snippets. The Material 3 window-size and type pages returned 404 or titles only, so the Android developer page stands in for Material. The WCAG 2.5.8 text and the Tailwind pages also came from search snippets. The Steam hardware figures are secondary and conflicting, and they describe a gaming population, so they were not used for the design target.

The type clamp values are my derivation from the two-point formula, checked at 375 and 1440 only. The heading steps (h2, h3, h4) are my choice within a 1.2 to 1.25 ratio. No source gives a body size for data-dense apps, so the 14px-to-16px range must be validated against real tables and forms. The sidebar and icon-rail widths (56–72px) and the 2.5vw padding are design inferences.

Two risks are unverified. The `min-w-[240px]` (`MyGoalsPage.tsx:516`) and `min-w-[155px]`/`[172px]` (`CalibrationPage.tsx:158, 196`) values may force horizontal overflow on a 360–390px phone if the parent does not wrap. The tab switchers on Calibration and GrowthPip (`hidden lg:block`) may be hard to use between 768 and 1023px, which the notes say was not checked.

The Tailwind version was not checked, so the default breakpoints are assumed from the docs. Local `docs/CONFLUENCE_SYNC_2026-12-14.md` was used in place of live Confluence pages, so any responsive values held only there are unverified.

Test plan: check at 375, 768, 1024, 1440, 1920 and 2560 CSS px, plus a 3840 smoke test at 100% scaling, in a real browser at 100%, 150% and 200% OS scale on a 4K display. Use the app's own screen-size analytics, if available, to confirm the 1920 and 2560 choices.

## Conclusion

The quickest way to 4K readiness is to stop treating 1152px as the ceiling: a 96rem cap and two extra breakpoints change the 2560 layout without touching any page. The larger gap is that the app has no density strategy at all, so type, tables and touch targets all assume a single phone-to-laptop scale. Making type fluid and tables scrollable fixes most of the mobile complaints, and the 44px touch rule is the one change where the current code falls below a published standard. Confirm the container and breakpoint values in a browser before treating them as settled.

## Sources

- [Tailwind CSS breakpoints](https://tailwindcss.com/docs/breakpoints) (search snippet)
- [Bootstrap 5.3 containers](https://getbootstrap.com/docs/5.3/layout/containers/) (fetched)
- [Android: Use window size classes](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes) (search snippet)
- [Apple Developer: Design tips](https://developer.apple.com/design/tips) (search snippet)
- [Google Accessibility: Touch target size](https://support.google.com/accessibility/android/answer/7101858) (search snippet)
- [W3C: Understanding SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) (search snippet)
- [W3C: Understanding SC 1.4.4](https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html) (search snippet)
- [PC Gamer: 4K display scaling](https://www.pcgamer.com/the-secret-problem-with-4k-display-scaling) (search snippet)
- [web.dev: Fluid type](https://web.dev/articles/baseline-in-action-fluid-type) and [Smashing Magazine: Fluid typography with clamp](https://www.smashingmagazine.com/2022/01/modern-fluid-typography-css-clamp)
- [Atlassian spacing](https://atlassian.design/foundations/spacing) and [Polaris space tokens](https://polaris-react.shopify.com/tokens/space)
- Code and docs cited by path and line in the notes: `frontend/tailwind.config.js`, `frontend/src/components/layout/AppShell.tsx`, `frontend/src/components/ui/Button.tsx`, `frontend/src/index.css`, `docs/DESIGN_SYSTEM.md`, `design/stitch/DESIGN.md`
