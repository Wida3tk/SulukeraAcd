# Ethraa (graduates' membership)

Ethraa replaces the Basecamp "Ethraa إثراء" office with an "إثراء" tab inside the student portal, in the same dark "cinema" design as the trainee pages. Administration uses the shared white panels.

## Who sees it
- Automatic: a student whose graduation-project group has a grade (`graduation_project_grades`).
- Manual: administration → الطلاب → إثراء للخريجين → الأعضاء. "إضافة لإثراء" adds graduates who finished before the project feature existed, "إيقاف" closes access, "تلقائي" drops the override. Progress is kept when access is closed.
- Every member accepts the agreement before any content opens. Editing the agreement text creates a new version and asks everyone again.
- The Worker already rejects inactive student accounts, so a suspended or withdrawn graduate loses access too.

## What members get
- **Member card**: name, batch, member since, streak, mock exams, mastered cards, and a level with points (active days 10, timed exams 30, mastered cards 5, completed items 5, correct daily questions 5).
- **Licence exam countdown**: the graduate sets their own exam date and licence type.
- **Readiness**: last three timed mock exams (60%), mastered cards (25%), watched sessions (15%), against an 85% target; missing parts are left out of the weighting. Domain bars show the weakest area.
- **Daily dose** (about 5–8 minutes): the daily question (fixed per student per Riyadh day, first answer counts), up to five due cards with stumbles first, two practice questions from the weakest domain, and a tip (announcements in the "نصيحة" category). Practice answers are revealed only for questions in that day's dose.
- **Mock exams**: timed or untimed, question map, flags, keys 1–6 / arrows / F. Answers never leave the server before submission. The result compares with the previous attempt and the cohort average (shown, in the list as well as the result, only once three other graduates have sat that exam), and every wrong question can be saved as a personal card.
- **Cards**: flip with space or tap, grade with 1 «أعدها اليوم» (back in 10 minutes), 2 «عرفتها» (next box), 3 «سهلة جدًا» (two boxes). Boxes are 1, 3, 7, 14, 30 days.
- **Journey map** of the roadmap steps, **sessions** with in-page YouTube / Drive / Vimeo playback, **announcements** with read state, **resources**.
- **Success wall**: a graduate submits licence, year and a tip; it appears only after administration approves, showing first name and last initial.

## Content
Administration adds exams, cards (with an optional example), sessions, roadmap steps, announcements and resources. Each is a draft until published, and can be scheduled with a Riyadh-time publish date. Exams accept pasted questions (blank line between questions, `*` before the correct option, optional `التفسير:` and `المجال:` lines). Cards accept bulk lines `المصطلح | التعريف | المجال`. Every link must be HTTPS. The overview shows members, weekly actives, today's dose completions, licensed graduates and the hardest questions.

## Deploy
1. Apply `exam-worker/ethraa.sql` to D1 (additive; no existing table changes).
2. Deploy the Worker.
3. Publish `ethraa-model.js`, `ethraa-kit.js` (icons and confirmation dialog), `ethraa-ui.js`, `ethraa-admin.js`, `ethraa.css`, `ethraa-admin.css` with `index.html`, `student.html` and `student-cinema.*`. No outside icon library is loaded.

Tests: `npm run test:ethraa` in `exam-worker`.
