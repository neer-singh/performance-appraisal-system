# App analysis: data, input aur flow (20 Dec 2026)

**Kaise check kiya:** frontend ke forms, API (Application Programming Interface) calls aur backend ke rules code mein padh kar. Har flow ko browser mein shuru se ant tak chala kar **nahi** dekha.

## Short mein

- Zyadatar dikhne wale data ka input maujood hai.
- Main chain chalti hai: goals → manager approval → self-review → manager → senior manager → calibration → increment.
- 5 jagah flow atakta ya ulajhta hai (neeche "Badi dikkatein").

## Screen ke hisab se data aur input

| Screen | Dikhta data | Input kahan | Halat |
|---|---|---|---|
| Goal Setting | goals, focus area, measure, progress | isi screen par | OK |
| Goal Setting | "Manager rating" column | Team Alignment | **Gadbad** (dikkat 1) |
| My Skills | skill, saal, rating | isi screen par | OK |
| Team Alignment | team ke goals, status, skills | employee ke input se | OK. Skill se filter nahi hai |
| People & Cycles: person | ID, naam, email, job title, project, manager, joining date, user type, responsibilities | add/edit form, CSV (Comma Separated Values) import | OK. Senior manager apne aap = manager ka manager |
| People & Cycles: cycle | naam, type, dates | cycle form | **Adhoora** (dikkat 2) |
| People & Cycles: competencies | competency naam | isi tab par | Description aur role/department wise set ka input nahi |
| Self-Review | ratings, achievement, evidence | isi screen par | OK |
| Manager Reviews / Review Form | ratings, strengths, improvement, plan, comments, sign | isi screen par | OK |
| 360 Feedback | request, rating, comment | isi screen par | Result review screen par nahi aata (dikkat 5) |
| Development Plan (IDP, Individual Development Plan) | goals, strengths, activities, sign | isi screen par | OK |
| Calibration | session, final rating, reason | isi screen par | OK. Target split (5/15/60/15/5) code mein fixed |
| Compensation & Promotions | increment %, promotion, reason, approval | isi screen par | Reject ke baad atakta hai (dikkat 3) |
| Improvement Plans (PIP, Performance Improvement Plan) | goal, success criteria, 30/60/90 objectives, check-in | isi screen par | OK |
| People Analytics | progress, rating split, budget used | baaki screens se | Budget guideline 8% ka input nahi (sirf server setting) |

## Flows

| Flow | Poora? | Kami |
|---|---|---|
| Goal banana → submit → approve / changes | Haan | goal-setting dates lagoo nahi hoti |
| Approve ke baad edit request / naya goal | Haan, par | review ke baad bhi naya goal jud sakta hai |
| Self-review → manager → senior manager | Haan, par | wapas bhejne ka raasta nahi |
| Calibration → final (Admin) → employee ko dikhna | Haan | |
| Review sign-off | Haan | sign hone par kisi ko notification nahi |
| Increment: manager → senior manager → Admin | Approve haan, reject **nahi** | dikkat 3 |
| PIP: banana → acknowledge → HR co-sign → check-in → close | Haan | check-in par notification nahi |
| 360: maangna → dena → dekhna | Haan | review se juda nahi |
| IDP: likhna → sign → manager sign | Haan | employee ke sign par manager ko notification nahi |
| Access request → Admin approve | Haan | |

## Badi dikkatein (priority se)

1. **Manager ki do alag rating.** Team Alignment wali goal rating Goal Setting aur Review Form mein dikhti hai. Manager Reviews wali rating se final score banta hai. Dono ek doosre ko update nahi karti. Tay rule: Team Alignment wali rating review mein pehle se bhari aani chahiye, aur manager use badal sake; app yeh nahi karta.
2. **Cycle ki settings adhoori.** "Goal setting starts/ends" li jaati hai par koi rule use nahi karta. Goals ki ginti (1 se 8) code mein fixed hai, aur "naya goal jodna" is limit ko check nahi karta.
3. **Reject hua increment dobara nahi bhej sakte.** Ek employee ke liye cycle mein ek hi recommendation ban sakti hai, chahe wo reject ho.
4. **Wapas bhejne ka raasta nahi.** Galat self-review ya manager review dobara nahi khulta. Employee self-review na de to manager review shuru hi nahi ho sakta, Admin bhi aage nahi badha sakta.
5. **360 feedback faisle tak nahi pahunchta.** Manager Reviews, Review Form aur Calibration par feedback nahi dikhta.

Iske saath: submit ho chuke self-review ya final review ke baad bhi approved plan mein naya goal jud sakta hai.

## Chhoti kamiyan

- Server par hai par screen nahi: kis user ko kya dikhe (permissions), goal ki history/timeline, competency set delete.
- Screen se badal nahi sakte: goals aur competencies ka weight (70/30), rating target split, increment budget 8%, PIP ke 30/60/90 din.
- Notification nahi: IDP sign, review sign, 360 feedback mil gaya, PIP check-in, cycle shuru.
- KPI (Key Performance Indicator) aur weightage ke purane fields code mein hain, par na input hai na screen.
- Manager skill se team filter nahi kar sakta.
- Login demo wala hai: sabka ek shared password. Asli use se pehle badalna zaroori.

## Faisle jo aapke hain

| Sawal | Meri salah |
|---|---|
| Manager ki rating | Faisla pehle se hai: Team Alignment wali rating review mein bhari aaye, badli ja sake |
| Goal dates lagoo ho? | Haan, window ke baad sirf manager/Admin ki ijazat se |
| Reject increment dobara? | Haan |
| Review wapas bhejna? | Haan, manager aur Admin ke liye, reason ke saath |
| 360 result review mein dikhe? | Haan, sirf manager aur senior manager ko |
