# EduPilot

Turn a chapter, transcript or past paper into a study session. Start with any of the three included computer science decks. Your first review needs **no API key**.

![A folded paper plane above a lavender mountain sunrise](public/assets/flight.webp)

## Try it in two minutes

1. Open **AI tutor** with Distributed Systems selected. Ask "What is a vector clock?" and open the page reference.
2. Open **Quizzes**, choose a session length and use Adaptive. Miss one term, then open **Progress** to see its next review.
3. Click **Add material**, paste at least 25 characters with definitions, and open the generated flashcards.
4. Add a second document marked **Syllabus** or **Past paper**. In the reader, choose reference notes and match questions to supporting passages. Use semicolons, blank lines or question marks between items.
5. Set a date in **Study plan**. The projected schedule updates when you grade a card. Device settings control the weekly goal and daily card limit.

## Run locally

Use Python 3.12. In a terminal at the repository root:

```sh
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
# Windows PowerShell instead: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app:app --reload
```

Visit http://127.0.0.1:8000 in a modern browser. On systems where Python is named `python3` or `py`, substitute that command when creating the environment. The frontend uses native modules. There is no npm build or database to configure. Open `/docs` locally for FastAPI's API explorer.

## How it works

- **Import** sends the file or UTF-8 text as the request body. Python and pypdf extract text. The app will accept up to 4,000,000 bytes, 120 pages, 180,000 characters and 600 passages. Image-only scans require external OCR. The app does not retain the uploaded file as a server-side library.
- **Review** uses definition patterns and keyword scoring to build up to 160 fill-in-the-blank cards. Check each against the source. Extraction quality depends on the source layout and clear English definitions. The key passages section is an extractive outline.
- **Search** uses lexical BM25 ranking, returning at most three passages from one selected material with page references. It cannot reliably infer synonyms. Topic matching in the reader returns one reference per item for up to 15 topics.
- **Adaptive practice** uses (correct + 1)/(attempts + 2) per card. At or below 0.5 it offers two choices. Above 0.5 it offers up to four. At 0.75 it switches to written recall. A one-card deck uses written recall. Review intervals are 0, 1, 3, 7, 14 and 30 days based on consecutive successes. The displayed progress is the proportion of cards with at least two consecutive successes. Self-grades count.
- **Storage** uses one IndexedDB workspace per browser origin. Keep one tab open for edits and keep your original files. Clearing site data loses progress. A preview deployment, production URL and localhost have separate libraries. There is no account sync.

## Tutor choices and costs

Source search is the default. It returns original excerpts and makes no generative provider call. When a compatible browser reports an already available built-in language model, the user may request an on-device explanation. EduPilot does not start a model download.

The optional Gemini REST adapter stays disabled without configuration. No live key is included or required. To keep it off, leave all settings empty. If the owner later opts in, set `GEMINI_API_KEY`, `GEMINI_MODEL` (a supported generateContent model ID) and `EDUPILOT_ACCESS_CODE` (a long, random, private ASCII passphrase of at least 12 characters) in the **server environment** and restart or redeploy. The example file is a list of names only, not auto-loaded. Never add secrets to public files, the repo or chat. When enabled, each request still requires selecting Gemini and entering the study code. It sends the question and matched passages to Google and can incur charges. Check terms and quotas before enabling. If the model is unavailable or returns invalid citation indices, the app displays excerpts. Valid indices alone do not prove factual correctness.

**Privacy and deployment scope.** Uploaded content is processed on the server. Asking a question sends the selected text back to the server. Use non-sensitive material you have permission to process. There is no account-based authentication. The study code protects provider use only. For a wider launch, add authentication, rate limits, PDF resource isolation and a data retention policy.

## Run tests

```sh
python -m unittest discover -s tests
node --test tests/study.test.mjs
```

The second command uses Node.js 22+ for tests only. The provider tests mock the network. Optional browser test in a development environment:

```sh
python -m pip install playwright
python -m playwright install chromium
python -m tests.browser_flow
```

To regenerate the sample JSON after editing the original notes, run `python samples.py`.

## Deploy from GitHub

Push to the default branch first. On [Vercel](https://vercel.com/new), select a personal Hobby workspace for a non-commercial demo, import this repository, keep the root directory and FastAPI detection, and leave all secrets blank. The root `app.py` exports the ASGI application. Vercel serves `public/` at the site root. After deployment, check `/api/status` for `"gemini": false` and try the steps above. Revert a faulty change on GitHub to trigger a fresh build.

## Source map

| Path | Responsibility |
| --- | --- |
| app.py | FastAPI routes, request checks and local static serving |
| learning/notes.py | PDF and text processing, passage references, study cards |
| learning/tutor.py | Tokenization, BM25 ranking and excerpts |
| learning/gemini.py | Optional server-only provider, study code, citation validation |
| public/app.js | Screens, events, forms and practice sessions |
| public/study.mjs | Scoring, scheduling and date calculations |
| public/storage.js | IndexedDB transactions |
| public/tutor.mjs | Optional browser language model |
| public/assets | Bundled DM Sans fonts, Lucide icons and original artwork |

Fonts and icons retain the licenses in `public/assets`. The learning content in `samples.py` is illustrative.
