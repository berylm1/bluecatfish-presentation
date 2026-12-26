# Blue Catfish project guide

Last updated December 24, 2026. The original README for the first Blue Catfish version is kept at [`docs/README-original.md`](docs/README-original.md).

## What the project is

Blue Catfish is a website where an AI teacher narrates lessons to children aged 8–17, with AI classmates who ask questions, hands-on activities, and answers to whatever the learner asks. It started as one lesson about the invasive blue catfish in the Chesapeake Bay for a master's thesis study, and now hosts lessons on any subject.

- **Live site:** [blue-catfish.org](https://blue-catfish.org), deployed from the `main` branch.
- **Repository:** [berylm1/bluecatfish-presentation](https://github.com/berylm1/bluecatfish-presentation).
- **Two audiences:** learners take lessons at `/presentation`; teachers (editors) make and change lessons at `/slideEditor`, behind a password.
- **The study:** the original Blue Catfish lesson and its study version are kept exactly as they were, so the thesis data stays comparable. New features are switched off for them.

## Tech stack and services

The site is one Next.js app on Vercel; lessons live in Redis (fast copy) and Supabase (lasting copy), and every AI feature calls OpenAI.

| Piece | What it does here | Where it's set up |
| --- | --- | --- |
| Next.js 16 (React, TypeScript, Tailwind) | The whole website: pages and API routes. This version differs from older Next.js; read `node_modules/next/dist/docs` before changing Next-specific code (see `AGENTS.md`) | `app/`, `next.config.js`, `proxy.ts` |
| Vercel | Hosting. Every push to a branch gets its own preview site; `main` is the live site | Vercel project `bluecatfish-presentation` |
| Redis | Fast store for lesson decks (draft, live, AI-made), saved AI answers, rate limits | `REDIS_URL`, `src/redisClient.ts` |
| Supabase (Postgres + storage) | Lasting copy of lessons and their history, learner events, study data, knowledge bases (searchable text and pictures), slide audio and pictures | `SUPABASE_URL`, keys; `supabase/migrations/` |
| OpenAI | Chat models for narration, answers, classmates, checks; `text-embedding-3-small` for search; `gpt-4o-mini-tts` for voices | `OPENAI_API_KEY`; models in `lib/canvas/ai.ts` |
| Wikimedia Commons, Openverse | Free, credited pictures for lessons | `lib/canvas/openPictures.ts` |
| GitHub Actions | Type check, lint and unit tests on every pull request; a whole-lesson run on each preview | `.github/workflows/` |

Editors sign in with a password from `EDITOR_PASSWORDS`; that gate is in `lib/editorAuth.ts` and `proxy.ts`.

## Repo map

Most work happens in four folders: `app/` (pages and API routes), `components/` (the screens' building blocks), `lib/` (the logic, mostly `lib/canvas/`) and `tests/`.

| Folder or file | What's in it |
| --- | --- |
| `app/page.tsx` | The Presentations home page: the list of published lessons (`components/home/`, `lib/canvas/publishedLessons.ts`) |
| `app/presentation/` | The lesson a learner takes: loads the deck and lays out the page |
| `components/lesson/`, `lib/lesson/` | How that lesson behaves, one file per part (see The learner side) |
| `app/slideEditor/` | The editor teachers use to make and change lessons |
| `app/study/`, `app/study2/`, `app/studyResults/`, `app/start/` | The thesis studies: the participant flow and the results pages |
| `app/api/` | Server routes. `app/api/editor/*` are editor-only; the rest serve the lesson page |
| `app/unlock/`, `app/login/` | The editor password page and Supabase sign-in |
| `app/sources/`, `app/lessonReview/`, `app/lessonBackup/`, `app/instructor-view/` | A lesson's sources page and smaller admin pages |
| `app/textIngest/`, `app/imageIngest/` | The knowledge-base upload pages (text, pictures) |
| `components/canvas/` | What draws and plays a slide: slide canvas, class chat, hands-on activities, quiz, visuals, voice |
| `components/editor/` | The editor's parts: canvas, slide list, inspector, Lesson panel, new-lesson wizard, slide import, learner stats, image library |
| `components/study/` | The study flow and results views |
| `lib/canvas/` | Lesson logic: deck types, sanitizing, storage, the save-time AI pipeline, profiles, AI helpers, quiz, pictures, import |
| `lib/settings.ts` | Every on/off switch and timing for the lesson page, in one place |
| `lib/uiText.ts` | The lesson page's fixed words, translated for lessons in other languages |
| `lib/study/`, `lib/confusion.ts`, `lib/signals.ts` | Study content, versions and the confusion meter |
| `lib/editorAuth.ts`, `lib/rateLimit*.ts`, `lib/supabase/` | Editor password, rate limits, database clients |
| `proxy.ts` | Runs before every request: the editor password gate and Supabase sessions (Next.js 16's name for middleware) |
| `supabase/migrations/` | Database setup, `000` to `024`, run in order |
| `tests/` | Unit tests (vitest) and a sample PowerPoint in `tests/fixtures/` |
| `scripts/` | `lesson-run.mjs` plays published lessons end to end in a browser; `preview-check.mjs` checks a preview site |
| `public/` | Pictures, avatars, badges, QR codes, the sample deck |
| `docs/`, `DEPLOY_CHECKLIST.md` | Older notes. `docs/README-original.md` is the README from the first Blue Catfish version |

## How a lesson works

A lesson is one JSON "deck" of slides. The editor saves a draft, a save-time AI pass fills in everything spoken and extra, and Publish copies the draft to the live deck that learners see.

Learners only ever see what Publish made live:

```mermaid
flowchart LR
    editor["Editor<br/>/slideEditor"] --> draft["Draft deck<br/>autosaved"]
    draft --> save["Save fills the gaps<br/>voices, helpers, quiz"]
    save --> draft
    draft --> publish["Publish<br/>draft becomes live"]
    publish --> live["Live deck<br/>what learners get"]
    live --> lesson["Lesson page<br/>/presentation"]
    ai["AI-made deck<br/>if no live deck"] -.-> lesson
    lesson --> events["Learner events<br/>stored in Supabase"]
    events --> stats["Learner stats<br/>back in the editor"]
    stats --> editor
```

Save can run several times before Publish; learners get the AI-made deck only when nothing has been published.

**The deck** (`lib/canvas/types.ts`): a title, a list of slides, and the lesson's extras: its profile, cover, quiz, classmates' question bank, concept map, checks and translated words. Each slide has a topic and elements placed in percent of the slide: `text`, `image`, `chart`, `diagram` and `activity` (a hands-on box). Text elements carry `say` (what the teacher says) and `plain` (simpler words). Every deck goes through `sanitizeDeck` (`lib/canvas/sanitize.ts`) before it's stored, which keeps only known fields and caps sizes.

**Three copies per lesson**, keyed by lesson id (`lib/canvas/store.ts`):

| Copy | What it is |
| --- | --- |
| `draft` | What the editor is working on; autosaved |
| `live` | What learners get; written only by Publish (`app/api/editor/publish`) |
| `ai` | An AI-made version of the lesson; learners get it when there's no live deck |

**Saving fills the gaps** (`lib/canvas/prepare.ts`, called by `app/api/editor/prepare` until nothing is left): spoken words, plain versions, topic names, the voice clips, "another way" helper slides, the classmates' question bank, the end-of-lesson quiz, the concept map, and the lesson page's words in the lesson's language. Each AI-filled field remembers a fingerprint of what it was made from (`lib/canvas/aiFields.ts`), so it's only redone when that changes, and anything a person typed is never overwritten.

**The profile** (`lib/canvas/profile.ts`) says what makes a lesson its own: subject, ages, language, teacher name, picture and voice, sources, knowledge bases, and the per-lesson feature settings. `profileOf(deck)` gives the profile with defaults filled in. Server code wraps each request in `enterProfile(...)` (`lib/canvas/lessonContext.ts`) so every AI prompt is written for that lesson.

**Knowledge bases** hold a lesson's source text and pictures in Supabase, searchable by meaning. The professor's answers and fact checks come from them (`lib/canvas/kb.ts`, `kbIngest.ts`).

## The learner side

Learners open a lesson at `/presentation?lesson=<id>`. `app/presentation/page.tsx` loads the lesson and lays out the page. How the lesson behaves is split into parts, one file each:

- `components/lesson/useLesson.ts` puts the parts together. Start there: it lists them in order, with what each one uses.
- `components/lesson/hooks/` has the parts. Each file starts with what it's for, and says which part every name it uses comes from.
- `components/lesson/*.tsx` are the pieces of the screen (the start screen, the controls, the Options menu, the end screen and so on).
- `lib/lesson/` has the plain helpers: ready-made lines, timings, the ending, saved progress.
- `components/canvas/` has what draws and plays a slide. The editor uses these too.

| Something's wrong with… | Look in `components/lesson/` |
| --- | --- |
| The start screen, Start, Continue, Start over | `StartScreen.tsx`, `hooks/useStartLesson.ts`, `hooks/useProgress.ts` |
| Back, Next, Pause, the keyboard | `LessonControls.tsx`, `hooks/useMoves.ts`, `hooks/usePlayback.ts` |
| Typing or saying something, Hold to ask | `hooks/useAsking.ts` |
| The professor's answer, "Show another way" | `hooks/useAnswers.ts`; "Anything else?" is `hooks/useAnythingElse.ts` |
| Questions answered from the question bank, or several at once | `hooks/useQuestionBank.ts`, `hooks/useClassQuestions.ts` |
| When Maya, Finn or Leo speak up, and what they ask | `hooks/useClassmates.ts` |
| Finn's mix-ups and the class discussion at a topic's end | `hooks/useTopicEnd.ts`, `AnswerCards.tsx`, `DiscussionRoom.tsx` |
| Explain it to Finn | `hooks/useExplainToFinn.ts`, `AnswerCards.tsx` |
| Hands-on boxes in a lesson | `hooks/useHandsOn.ts` (the boxes themselves: `components/canvas/Activity.tsx`) |
| "That part seems tricky", the camera | `hooks/useCheckIns.ts`, `hooks/useCamera.ts`, `hooks/useConfusion.ts` |
| The Options menu | `OptionsMenu.tsx`, `hooks/useLessonSettings.ts` |
| The quiz, the ending, the end screen | `hooks/useLessonEnd.ts`, `EndScreen.tsx`, `lib/lesson/ending.ts` |
| Where things sit on a phone or a wide screen | `hooks/useLessonLayout.tsx` |

What the learner sees, and what's behind it (files without a folder are in `components/canvas/`):

| What the learner sees | Where it lives |
| --- | --- |
| Slides that draw themselves in while the teacher talks | `SlideCanvas.tsx`, `useDeckPlayer.ts`, `useCues.ts`; visuals in `Visuals.tsx`, `MathVisuals.tsx`, `MoreVisuals.tsx` |
| The class chat: the teacher, the learner and three AI classmates (Maya, Finn, Leo) | `ClassChat.tsx`; `app/api/classmate`, `app/api/conversational/respond` |
| Asking a question by typing or speaking | `useListener.ts`, `app/api/transcribe`; matched to the question bank first (`app/api/bank/match`), else answered live |
| Hands-on boxes: sort, order, cards, hotspots, slider, type the answer, fill the blank, match | `Activity.tsx`; drafted by `lib/canvas/activityDraft.ts` |
| "Show another way" and "Simpler words" | Helper slides and `plain` text made at save time; `app/api/tutor/*` for live help |
| Explain it to Finn, guiding questions, own-language answers, simpler words that stick, worked examples | In the lesson's parts, with `app/api/classmate`, `app/api/tutor/guide` and `lib/canvas/stuck.ts`; switched in `lib/settings.ts` and per lesson |
| End-of-lesson quiz, then the end screen with a badge and "3 things to tell your family" | `Quiz.tsx`; quiz questions made at save time (`lib/canvas/quiz.ts`) |
| Options: voice speed, larger text, high contrast, camera hand-raise | `components/lesson/OptionsMenu.tsx`; the camera in `components/hooks/` |
| Continue where you left off | Kept in the browser's storage by the lesson page (`lib/lesson/progress.ts`) |

What learners do (questions, answers, confusion signals, quiz results) is sent to `app/api/signals` and stored in Supabase. That feeds the confusion meter (`lib/confusion.ts`) and the editor's learner stats.

## The editor side

Teachers work at `/slideEditor?lesson=<id>` after unlocking with the editor password. The page is `app/slideEditor/page.tsx`; its parts are in `components/editor/`.

| What the editor does | Where it lives |
| --- | --- |
| Holds the draft, autosaves it, keeps undo | `useEditorDeck.ts` |
| Slide list, slide grid, the canvas you drag boxes on | `SlideList.tsx`, `SlideGrid.tsx`, `EditCanvas.tsx` |
| The side panel: a box's settings, or the slide's | `Inspector.tsx`, `BoxFields.tsx`, `SlideInspector.tsx`; how fields look: `ui.ts`, `GrowText.tsx` |
| Row 1, the top bar: the lesson, Save, Preview, Publish, the six lesson settings, the ⋯ menu | `TopBar.tsx`, `AiStatus.tsx`, `MoreMenu.tsx`, `Menu.tsx` |
| Row 2, add to the slide; row 3, the selected box's settings | `ToolRow.tsx`, `BoxRow.tsx` (which settings a box has: `lib/canvas/boxParts.ts`) |
| The lesson settings, one part at a time: subject, ages, language, teacher, sources, the per-lesson feature switches, the ending and its quiz | `lessonParts.ts`, `LessonPanel.tsx`, `LessonEnding.tsx` |
| A new lesson from a topic, your own material, or a PowerPoint | `NewLessonWizard.tsx`, `ImportSlides.tsx`; `app/api/editor/create-lesson`, `outline`, `ai-deck`, `import-slides` |
| Rewrite a slide, ask the assistant, add a hands-on box | `app/api/editor/rewrite-slide`, `AssistantBox.tsx`, `app/api/editor/activity` |
| Pictures: the lesson's library, free credited pictures, uploads | `ImageLibrary.tsx`; `app/api/editor/open-pictures`, `app/api/image-Ingest` |
| Checks: facts against the knowledge base, repeated content, slide order, the idea map | `CheckPanel.tsx`, `RepeatsPanel.tsx`, `ConceptsPanel.tsx` |
| Learner stats: time per slide, wrong answers, what learners asked, quiz results by idea | `LearnerStats.tsx`; `app/api/editor/slide-stats`, `questions`, `quiz-ideas` |
| Saved versions, copy or translate a lesson, share link and QR code, PDF export | `SavedVersions.tsx`, `CopyLesson.tsx`, `ShareLesson.tsx`, `exportPdf.tsx` |

Save runs the fill-the-gaps pass (see How a lesson works) and shows how much is left. Publish then makes the draft live and keeps a named copy. Taking a lesson down hides it from the Presentations page without touching the draft.

## API routes

Every route is a `route.ts` under `app/api/`, and most start with a comment saying what it takes and returns. The editor-only routes are listed in `PROTECTED_APIS` in `lib/editorAuth.ts`: everything under `editor/` and `study/results/`, plus `image-Ingest`, `embed` and `instructor`. The rest are public, and the ones that call the AI are rate-limited (`lib/rateLimits.ts`).

| Area | Routes | What they do |
| --- | --- | --- |
| Lessons for learners | `lessons`, `deck`, `deck/info`, `deck/search`, `cues` | The published lesson list, a lesson's live deck (or the AI-made one), the home page's lesson card, "go to" search, the fixed spoken cues |
| The professor | `conversational/respond`, `bank/match`, `bank/picture`, `tutor/compose`, `tutor/board`, `tutor/guide`, `tutor/practice`, `tutor/variant` | Answers from the knowledge base, ready-made answers from the question bank, a slide or drawing made for a question, guiding questions, hints, helper versions |
| Classmates and voice | `classmate`, `tts`, `transcribe` | Maya, Finn and Leo's questions and Explain it to Finn; speech in each speaker's voice; speech to text |
| Learner data | `signals/events`, `signals/state`, `log-error` | Learner events, each learner's running state, errors from the browser |
| Study | `study`, `study/results/*`, `instructor/overview` | Study sign-up and data, the researcher's results pages and checks |
| Editor | `editor/*` (34 routes) | Saving, preparing and publishing decks; making lessons; pictures; checks; learner stats; locks and versions |
| Setup and other | `health`, `embed`, `image-Ingest`, `auth/callback` | A setup check (open `/api/health`), embeddings, picture upload, sign-in |

## Settings, feature switches and Blue Catfish

Site-wide switches are constants in `lib/settings.ts`: change a value and redeploy. A feature that's switched off is kept in the code, not deleted. The Christmas look (snow and presents around the lessons, never in one) is `CHRISTMAS` there. Rate limits are in `lib/rateLimits.ts` and the AI models in `lib/canvas/ai.ts`.

Eleven learner features can also be set per lesson in the editor's Lesson settings, as Automatic, On or Off: Explain it to Finn, guiding questions, answers in the learner's own language, worked examples, hints in steps (`lib/canvas/hintLadder.ts`: a small hint, a bigger one, then the teacher explains it), a guess before a topic (`lib/canvas/guess.ts`: the AI writes one question a topic on save, and the teacher comes back to it when the answer has been said), laser that follows lines (`lib/canvas/trace.ts`: on a drawing it runs along the line to the part being named, on a picture along a line drawn in the editor), a "Where am I?" map (`lib/canvas/lessonMap.ts`: the ideas done, the one being taught, and a tap to go back), better conversation (how the AI talks: `lib/lesson/talkRules.ts`), saying it's a computer, and the quiz's question before its choices. The rule is `featureOn()` in `lib/canvas/profile.ts`: Automatic means on for every lesson except Blue Catfish. Learners also have two switches of their own in Options (not in Blue Catfish): Calm mode (no classmates, sounds, check-ins or movement) and Easier reading (more space in the words, a softer page).

**Blue Catfish is kept as it was** because the thesis study depends on it. Any lesson whose id starts with `blue-catfish` (the main lesson and `blue-catfish-study`) gets:

- its own fixed profile, `BLUE_CATFISH` in `lib/canvas/profile.ts` (Sensei Marine, its sources, its knowledge base);
- its saved AI answers under the original keys, not shared with other lessons (`cacheTag` in `lib/canvas/lessonProfiles.ts`);
- no end-of-lesson quiz and no "simpler words that stick", both switched off in the code;
- no Larger text or High contrast options, no automatic idea map, and fish-themed picture descriptions;
- protection: it can't be taken off the site or deleted, no new lesson can take a `blue-catfish` id, and the study version stays off the Presentations page.

When you add a learner-facing feature, follow the same pattern: check `featureOn(...)` or `/^blue-catfish/` so the study lesson doesn't change.

## Running, testing and deploying

Work happens on the `EXPANSION` branch; a pull request into `main` puts it on the live site once it's merged.

**Run it on your computer**

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase, Redis and OpenAI settings. `EDITOR_PASSWORDS` takes `Name:password` pairs separated by commas.
3. `npm run dev`, then open `http://localhost:3000`. `/api/health` shows which services the site can reach.
4. New database? Run the files in `supabase/migrations/` in order (`supabase/migrations/README.md`).

**Checks before a pull request**

| Command | What it checks |
| --- | --- |
| `npm test` | Unit tests in `tests/` (vitest) |
| `npm run typecheck` | TypeScript types |
| `npm run lint` | ESLint (warnings are allowed, errors are not) |
| `BASE_URL=<site> LESSON=all node scripts/lesson-run.mjs` | Plays every published lesson to its end screen in a real browser (needs Playwright) |

**What runs by itself**

- On every pull request and push to `main`: the Tests workflow (types, lint, unit tests).
- On every Vercel preview: the Preview check, which opens the home page, starts a lesson, checks the editor is locked, and plays every lesson to its end.
- Every push to a branch gets its own preview site; merging to `main` updates blue-catfish.org.

**House rules**

- `next dev` rewrites `next-env.d.ts`, `tsconfig.json` and `AGENTS.md`; don't commit those changes by accident.
- A feature that's no longer wanted is switched off in `lib/settings.ts`, not deleted.
- Don't change Blue Catfish's behaviour while the study is running (see the section above).
- Code comments say why in plain words; most files start with a comment saying what they're for.

## Where to start for common tasks

| I want to… | Start here |
| --- | --- |
| Turn a feature on or off, or change a timing | `lib/settings.ts` |
| Change how the teacher answers questions | `app/api/conversational/respond/route.ts`, prompts in `lib/canvas/ai.ts` |
| Change what the classmates say | `lib/classmates.ts`, `app/api/classmate/route.ts` |
| Add or change a hands-on activity kind | `components/canvas/Activity.tsx`, the format in `lib/canvas/visualGuide.ts`, `lib/canvas/activityDraft.ts`, and `sanitize.ts` |
| Add a field to a slide or lesson | `lib/canvas/types.ts`, then `lib/canvas/sanitize.ts` (or it's dropped on save) |
| Change what Save fills in | `lib/canvas/prepare.ts`, `lib/canvas/aiFields.ts` |
| Add words to the lesson page | `lib/uiText.ts` (they're translated for other-language lessons on the next save) |
| Change the editor's Lesson settings | `components/editor/LessonPanel.tsx`, `lib/canvas/profile.ts` |
| Change how a new lesson or a PowerPoint import is made | `components/editor/NewLessonWizard.tsx`, `ImportSlides.tsx`, `lib/canvas/generate.ts`, `app/api/editor/import-slides/route.ts` |
| Change how free pictures are found | `lib/canvas/openPictures.ts` |
| Give an editor access | Add `Name:password` to `EDITOR_PASSWORDS` in Vercel's settings, then redeploy |
| See why something fails on a deployed site | Open `/api/health`; browser errors are stored by `app/api/log-error` (table `client_errors`) |
| Change the study | `lib/study/`, `components/study/`, `app/study*`. Check with the researchers first |

Read `AGENTS.md` before changing anything Next.js-specific: this project uses Next.js 16, which differs from older versions.
