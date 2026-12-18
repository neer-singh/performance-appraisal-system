# PeoplePulse – full app test report

Date: 2026-12-15 · Build: `28d4332` plus uncommitted rating-guide fields

## Verdict

Basic flow chalta hai: self-review → L1 → L2 → calibration bina error ke complete hua, aur kisi page par JavaScript crash nahi mila. Lekin **real users ko dene layak abhi nahi hai**: 6 critical issues hain jo galat data, gayab data ya toota screen dete hain.

| Severity | Count |
|---|---|
| Critical | 6 |
| High | 12 |
| Medium | 16 |
| Low | 8 |

## Kaise test kiya

- Admin (niraj): 10 pages, Manager (swopna): 9 pages, Employee (reshma): 4 pages – desktop 1440px aur mobile 390px.
- Automated checks: page overflow, clipped text, label-less fields, chhote touch targets, console/network errors.
- Flows (database ki **copy** par, baad mein delete): login galat/khali, goal approve, self-review, L1, L2, calibration, 360 request, galat increment, duplicate user, duplicate cycle, unsaved data, keyboard.
- Screenshots saare pages ke liye liye gaye, mukhya screens dekhi gayi (sab 46 ek-ek karke nahi).

## Critical

| # | Screen | Problem | Kaise dikha | Fix |
|---|---|---|---|---|
| C1 | Cycles | **Do Active cycles same naam se ban jaate hain.** Header mein dono "FY 2026-27 (Active)". | Duplicate banaya aur activate kiya. Reshma ko aayi 360 request "Nobody has asked" dikhne lagi; doosra cycle chunne par mili. | Ek waqt par ek Active cycle; naam unique; dropdown mein cycle ka naam dikhe. |
| C2 | Notifications | **Drawer toota hua hai:** title kata, text bahar, horizontal scroll. | Bell khola (fl-notif). | Notification text wrap ho; title upar, message neeche. |
| C3 | Calibration | **Bina review wale log 9-box mein "Low Performance" dikhte hain.** 7 mein se 5–6 log. | Composite "—", phir bhi box mein. | Sirf rated log box mein; baaki "Not rated" list mein. |
| C4 | Calibration vs Analytics | **Do alag guideline curves:** 10/15/45/20/10 aur 5/15/60/15/5. | Dono charts. | Ek hi source. |
| C5 | 360° Feedback | **Rating pehle se "3 / 5"** – bina soche submit ho sakta hai. Manager/Self review mein fix hua, yahan reh gaya. | Reshma ka task. | "Select rating" se shuru, chune bina submit band. |
| C6 | Goals | **Unsaved goals bina warning gayab.** | Add KRA → doosra page → wapas: KRA gayab. Modal mein Escape dabane par bhi typed data gayab. | "Unsaved changes" warning ya auto-save. |

## High

| # | Screen | Problem | Fix |
|---|---|---|---|
| H1 | – | ~~Page URL nahi~~ **Galat finding:** hash routing pehle se hai. | – |
| H2 | L1, L2, Finalize, Approve All | Bina confirmation turant submit, jabki wapas nahi hota. Self-review mein confirm hai – inconsistent. | Sab irreversible actions par confirm. |
| H3 | Goals – KPI row | 4 boxes par **koi heading/label nahi**. "30%" do baar dikhta hai, user ko pata nahi kaunsa target, kaunsa unit. | Column headers: Metric, Target, Unit, Measured by. |
| H4 | Goals – KPI target | Grey placeholder "99.95" asli value jaisa lagta hai. | "e.g. 99.95". |
| H5 | Calibration | Session na ho to poori list disabled; 6 disabled "Save" buttons. | Pehle sirf "Create session" state. |
| H6 | Calibration | Potential/Performance pehle se bhare (1 Low, 2 Medium) – rating di hui lagti hai. | Khali rakho. |
| H7 | Compensation | Har uncalibrated employee ka poora form (lambi page, sab disabled). | Sirf eligible dikhao; baaki ek line list. |
| H8 | Compensation | "Remaining headroom +1.5%" = cap minus average. Budget nahi hai, gumraah karta hai. | Hatao ya asli budget. |
| H9 | Mobile – Calibration, Compensation | Page 3100–3500px lambi; ek banda dhoondhna mushkil; search nahi. | Search + collapsible rows. |
| H10 | Add User | Username kahin nahi dikhta. Admin ko pata nahi naya user kis naam se login karega. | Username dikhao aur batao. |
| H11 | Create Cycle | Default dates July 2026 – beet chuki (aaj Dec 2026). | Aaj se default; past date par warning. |
| H12 | Manager Reviews | Jab review ho hi nahi sakta tab bhi poora disabled form (1600px). | Sirf status aur "kya baaki hai". |

## Medium

| # | Screen | Problem |
|---|---|---|
| M1 | Team Goals | Search icon placeholder ke upar chadha hua (alignment). |
| M2 | Team Goals, Manager Reviews | "Org" jargon reporting level mein. |
| M3 | Manager Reviews, Calibration, Compensation | Raw status "NotStarted", "SelfSubmitted", "L1Submitted", "PendingAdmin". |
| M4 | Manager Reviews | Status badge poori column width mein khinch jaata hai. |
| M5 | Manager Reviews | Employee chunne ka dropdown chhota, upar kone mein – sabse zaroori control. |
| M6 | Self-Review (approval se pehle) | Sirf ek yellow banner: na heading, na "My Goals par jao" button. |
| M7 | Goals (Locked) | Likha "ready for manager approval" jabki approve/lock ho chuka. |
| M8 | Analytics | "Data source: Live APIs" card developer ke liye hai; "Python analytics service", "SignalR", "Persisted" jaise shabd user ko dikhte hain. |
| M9 | Analytics | Department chart aadhi width par, bagal khali. |
| M10 | Analytics / Team | Counts alag: 7 users, "6 reports", "1 / 6" – samjhaya nahi ki khud ko hata kar. |
| M11 | PIP | Check-in par naam ke bajaye "Authorized participant". |
| M12 | Poora app | Date formats mix: 12/11/2026, 2026-04-01. India ke liye "11 Dec 2026". |
| M13 | 360° | Bheji hui requests ki overview nahi; employee dobara search karna padta hai. |
| M14 | Calibration chart | 4.00 ka bar kis score ka hai saaf nahi (sirf 1, 3, 5 labels). |
| M15 | Keyboard | Focus ring Tab ke baad input par nahi dikha; "Skip to content" nahi. |
| M16 | Sign in | Galat password ke baad "Contact administrator" ke alawa koi raasta nahi (shared password design). |

## Low

| # | Problem |
|---|---|
| L1 | Mobile header 3 rows (~140px) kha jaata hai. |
| L2 | Mobile nav horizontal strip – aage ke pages chhupe rehte hain (hamburger bhi hai). |
| L3 | Mobile stat cards ek-ek row mein; 2×2 behtar. |
| L4 | Mobile Goals mein delete icons 26–28px, checkbox 16px. |
| L5 | Team Goals search field par label nahi (screen reader). |
| L6 | Kai jagah 11px se chhota/halka grey text. |
| L7 | "Rating Distribution" sample 1 par 100% – chhote sample par chart mat dikhao. |
| L8 | Rating-guide ka helper sentence har criterion mein repeat. |

## Jo theek chala

- Khali/galat login ke saaf messages.
- Add User: khali fields ke errors, duplicate employee code ruka.
- Increment 25% server ne roka, saaf message ke saath.
- Employee ko `/admin` par admin page nahi mila.
- Reload par session aur page bana rehta hai.
- Saare pages par mobile mein page-level horizontal overflow nahi mila.

## Jo test NAHI hua

- Compensation recommend → approve poori chain, PIP create/acknowledge/co-sign, access requests.
- Mobile par modals aur drawers.
- Safari/Firefox, screen reader, 4K, load/performance, security testing.

## Fix ka order

1. **Pehle:** C1–C6.
2. **Phir:** H1–H4, H10, H11 (user ko sabse zyada atkayenge).
3. **Phir:** Calibration/Compensation screens dobara design (H5–H9).
4. **Aakhir:** Medium aur Low.

## Round 2 (2026-12-15) – bacha hua testing

### Naye issues

| Severity | # | Problem |
|---|---|---|
| Critical | C7 | **PIP create fail ho to koi message nahi.** Open PIP hote hue dobara banaya: server 409, modal khula raha, user ko kuch nahi dikha. |
| High | H13 | Compensation approve/reject (manager aur admin) bina confirmation. |
| High | H14 | Employee ko apna approved increment/promotion kahin nahi dikhta (product decision chahiye). |
| Medium | M17 | 1024px aur 768px par People table andar horizontal scroll karti hai. |
| Medium | M18 | Color contrast (WCAG AA) 12 jagah fail; People page par ek invalid ARIA value (axe scan). |
| Medium | M19 | JavaScript bundle ~1.9 MB. |
| Low | L9 | Login par sirf 30/minute rate limit; per-user lockout nahi, aur password shared hai. |

### Pass
- Compensation poori chain: recommend → manager approve → admin approve.
- PIP: create → employee acknowledge → Active.
- Security: bina token 401; employee ko doosre ka goal/review/PIP/comp/analytics/admin sab 403; nakli role headers 403; CSP, X-Frame-Options, nosniff maujood.
- Mobile dialogs aur drawers screen mein fit; 768–2560px par page overflow nahi.

### Abhi bhi untested
Safari/Firefox (installed nahi), asli screen reader, load testing, penetration testing. Access requests password login mein use hi nahi hote.

## Fix status (2026-12-15, uncommitted)

**Fixed:** C1–C7, H2–H8, H10–H13, M1–M9, M12, L4, L5, L8. Search added for Calibration and Compensation (H9, partly).

**Open:**
- H14 – employee ko increment/promotion dikhana hai ya nahi: product decision.
- M10 counts ka explanation, M11 PIP check-in author name, M13 360 requests overview, M14 chart labels, M15 skip link, M16.
- M17 tablet par People table ka inner scroll.
- M18 color contrast: 12 se 5 nodes; People page ka invalid ARIA value baaki.
- M19 bundle size, L1–L3, L6, L7, L9.

**Guideline curve:** Calibration ab analytics wali 5/15/60/15/5 use karta hai; HR se confirm karein.

**Verification:** backend 159/159, frontend 98/98, lint/types/build clean; unsaved warning, Back button aur discard prompt running app par check kiye.

## Fix status 2 (2026-12-15)

- H14 fixed: apna **Approved** increment/promotion Self-Review par dikhta hai (kisi bhi role ko).
- Fixed: M10, M11, M13, M14, M15, M17, M18 (contrast + ARIA), M19 (1.9 → 1.3 MB), L3, L6, L7, L9 (10 galat password par 5 minute rok).
- Same format: dates "11 Dec 2026", percent do decimal, statuses shabdon mein, page headers ek component se.
- Brand red thoda gehra (#E9292D → #E02227), accessibility contrast ke liye.
- Baaki: L1, L2 (mobile header/nav strip), M16 (shared password design). Safari/Firefox aapke kehne par chhoda.

## Mobile header (L1/L2)

Fixed: duplicate mobile tab strip removed, header fits one row at 390px. Jest 98/98, tsc/eslint/build clean, 3-role page sweep clean. Safari/Firefox not tested (skipped on request). M16 (shared password recovery) is by design.

## Version 1 final: styling move and two test rounds (2026-12-15, commit 961dc5f)

**Styling:** utility lists moved from JSX into `frontend/src/styles/*.css` with `@apply`. Computed styles compared before/after: 43 dialog states identical; 30 page states identical apart from a hidden skip link.

**Round 1 (lifecycle, permissions, UI, accessibility) - found and fixed:**
- A deactivated user's token kept working until expiry.
- An Admin could deactivate or demote themselves.
- Draft save enforced the minimum KRA count.
- A finalized review still showed rating controls with a submit button.

**Round 2 (long/invalid input, outages, real clicks) - found and fixed:**
- Unbroken long names pushed rows off screen.
- Error messages mentioned the API Gateway; failures took about 20 s to show (fewer retries now).
- Wording in submit and close-cycle messages.

**Automated:** backend 161, analytics 23, frontend 98 pass; format, lint, types, build clean; axe 0 violations.

**Still open:** production deploy (runner, domain, secrets); HR to confirm the 5/15/60/15/5 guideline; Stitch v2 mockups for Calibration and Compensation (generation timed out); Microsoft SSO (v2).
Minor: an unknown cycle or employee id returns an empty goal plan with 200 instead of 404.

**Not tested:** Safari/Firefox, real screen reader, load, penetration test.
