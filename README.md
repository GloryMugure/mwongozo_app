# Mwongozo

Mwongozo is a local-first place to study programming and keep track of practical work. It brings together skill maps, structured courses, browser-based exercises, assessments, project submissions, personal notes, revision reminders and course certificates.

## What's included

- **36 learning roadmaps** with 580 checkpoints spanning career roles, technologies and engineering practices. Checkpoints are sequentially unlocked by their preceding checkpoint; selected paths also display recommended background roadmaps.
- **26 structured courses** with 189 lessons and 189 practical labs, plus 31 larger projects. The expanded library includes Django, FastAPI, advanced PostgreSQL, TypeScript, Java, C++, Bash, AWS, Kubernetes, web application security, pandas-based data analysis and pytest.
- **Interactive lab workspace:** Python executes in a persistent browser worker using Pyodide, with `input()` support and optional CSV/JSON/TXT/LOG file uploads. Data-analysis labs include sample datasets. The first three self-contained JavaScript fundamentals run in a sandboxed iframe; DOM, network, module and test-runner lessons use local-run guidance. HTML and CSS can be previewed. Framework-specific and native-language tracks provide an editor and local run guidance rather than executing untrusted code on the Flask server.
- **Module quizzes and final examinations:** attempts and scores are stored in SQLite. The pass mark is 80% and attempts can be repeated.
- **Project portfolio:** save Git repository URLs, live demos and short reflections for each project. Submissions appear in the local portfolio.
- **Smarter roadmaps:** checkpoints within a stage can be completed in any order. The next stage unlocks when every checkpoint in the previous stage is complete. You cannot reopen a prerequisite while a later-stage checkpoint remains complete. Selected roadmaps also display recommended background paths.
- **Personal dashboard:** course progress, activity, weekly study goal, streak, notes, revision items and portfolio activity.
- **Notes, bookmarks and spaced revision:** lesson notes are private to the signed-in account; bookmarked lessons and review dates are available under Notes & revision.
- **Course certificates:** complete every lesson and lab in a course, then pass its final examination with at least 80%. Projects are optional. Earned certificates appear in the Certificates area and can be printed or saved as PDF from the browser.
- **Individual accounts:** sign-up and sign-in with a name, email and password. Passwords are stored as Werkzeug password hashes, sessions use a persistent random signing key, and all learning records are scoped to the signed-in account.
- **AI coding tutor:** a persistent bottom-right chat bubble available throughout the signed-in workspace, plus a full tutor page for browsing conversation history. It answers general coding questions and retrieves relevant lesson explanations, labs, hints and course metadata from the local curriculum. Conversations and usage records are stored per account in SQLite. The server enforces per-account and installation-wide rolling 24-hour request limits. The API key remains in the server-side `.env` file and is never sent to the browser.

## Run locally

Requires Python 3.10 or newer.

### Windows

Double-click `run.bat`, or open PowerShell in this folder:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

### macOS / Linux

```bash
chmod +x run.sh
./run.sh
```

Or install manually:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000**.

## Configure the AI tutor

The AI tutor uses Google's Gemini Developer API through the native `generateContent` REST endpoint. It needs a Gemini API key and an internet connection; the rest of Mwongozo continues to work without AI configured. API usage is governed by your Google AI Studio project's quotas and billing settings.

1. Open [Google AI Studio API keys](https://aistudio.google.com/app/apikey) and create a new Gemini API key.
2. Copy `.env.example` to a new file named `.env` in the project root.
3. Replace any old `OPENAI_API_KEY` entry with `GEMINI_API_KEY` set to your newly generated key. Set `MWONGOZO_AI_MODEL=gemini-4-hydrogen`. Do not paste API keys into the tutor chat or commit `.env`.
4. Keep the `.env` file private. It is ignored by Git.
5. Install dependencies with `pip install -r requirements.txt`, then restart Flask. No separate Gemini SDK is required; the app uses Python's standard-library HTTPS client.
6. Sign in. The tutor bubble appears at the bottom-right of each signed-in page; select it to open a chat. The **AI tutor** item in the sidebar opens the full conversation workspace.

The default model is `gemini-4-hydrogen`, Google's fast model for everyday coding tasks. Change `MWONGOZO_AI_MODEL` if your Google AI Studio project has access to another Gemini model that supports `generateContent`. The API key is sent only in the `x-goog-api-key` HTTP header over HTTPS; it is never placed in the URL or sent to browser JavaScript. `MWONGOZO_AI_DAILY_LIMIT` sets the rolling 24-hour request allowance per account (default 25); `MWONGOZO_AI_GLOBAL_DAILY_LIMIT` caps requests across the entire installation (default 150); `MWONGOZO_AI_MAX_OUTPUT_TOKENS` caps answer length (default 1400); `MWONGOZO_AI_TIMEOUT_SECONDS` sets how long the server waits for Gemini (default 120, maximum 300). These are application guardrails, not a substitute for Google AI Studio usage limits and billing alerts.

The tutor searches the curriculum in `data.py` locally and supplies the most relevant course excerpts with each request. It keeps recent conversation turns for continuity and saves conversations to the signed-in learner. The Flask server, not the browser, makes the provider request. The learner question and selected course excerpts are transmitted to Google Gemini for generation; never send passwords, API keys, personal secrets or other sensitive data to the tutor. Review Google's Gemini API data-use and retention settings before inviting other learners. One configured API key is shared by every learner on this installation, so their usage draws from the same Google AI Studio project and installation-wide cap.

If the page says the key is not configured, check the `.env` filename and project-root location, then restart the application. If Google rejects the key, create a new key in Google AI Studio, check that the Gemini API is enabled for its project, and ensure the key is not restricted away from the Gemini Developer API. If a key has been included in a project template, shared, or committed, revoke it and replace it. The app uses Google's `x-goog-api-key` header over HTTPS.

## Lab runtime notes

The Flask application never executes learner-submitted code on the server. Python's in-browser runner loads Pyodide from jsDelivr, so the first Python run needs an internet connection. The Python worker keeps variables and virtual files between runs during the current lab session, limits execution time and disables network entry points after loading the runtime/packages. The JavaScript runner uses a sandboxed iframe with a restrictive Content Security Policy. HTML and CSS use a sandboxed preview. Courses that rely on native compilers, server frameworks, database services or non-browser runtimes should be run in the learner's local development environment using the commands and setup guidance in the lesson.

If you need to work completely offline, use a local Python/Node/Java/C++/SQL toolchain and mark the lab complete after checking its acceptance criteria. Notes, progress, quiz results, project submissions and certificates remain available locally.

## Accounts, storage and migration

Mwongozo uses SQLite at `instance/mwongozo.db`. The `users` table stores account IDs, display names, email addresses and password hashes. Learning records (course and roadmap completion, activity, notes, bookmarks, revision schedules, project submissions, quiz attempts, certificates, weekly goals, AI conversations and AI usage logs) are associated with the signed-in account ID. One database can hold multiple independent learner accounts. Each login sees only records tied to its account ID. This is local account storage, not automatic cloud synchronisation: separate installations have separate databases unless they are deliberately configured to use the same hosted service.

On first sign-up or sign-in after upgrading, the app moves records from the current anonymous browser profile into the account. Existing V2/V3 tables are preserved and upgraded in place; the app does not discard completed items. If you had progress in several browsers, sign in from each browser once using the same account to attach each browser's previous profile. If the old browser cookie has already been deleted, its anonymous records cannot be automatically identified.

The app creates a random session signing key in `instance/.secret_key` and reuses it across restarts. A temporary Flask 3.1 session-key fallback lets the upgrade read cookies from earlier local builds so their anonymous progress can be claimed at sign-in; newly issued cookies use the random key. Keep the entire `instance/` folder, especially `mwongozo.db` and `.secret_key`, when backing up or moving the installation. `SECRET_KEY` can be supplied through the environment instead. The default server binds to `127.0.0.1`; do not expose the development server directly to the public internet. For a network-hosted deployment, use HTTPS, a production WSGI server and a shared persistent database. This local edition does not send email, verify addresses or provide email-based password resets, so users should keep their passwords safe.

## Add or edit content

Course material is data-driven in `data.py`. Add lessons through the `lesson(...)` helper, place them in modules, and add project briefs to the course. The flat lesson index is generated automatically. Update `PATH_COURSES` and `COURSE_PATHS` in `app.py` to connect a new course to a roadmap. Course prerequisites are declared in each course's `prerequisite_courses` field.

## Project structure

```text
mwongozo/
├── app.py
├── data.py
├── requirements.txt
├── run.bat / run.sh
├── instance/                 # created automatically; local SQLite records
├── templates/                # Flask/Jinja pages
└── static/                   # CSS and browser-side interactions
```

Printable certificates are local learning records, not accredited qualifications.

## Troubleshooting routes and page errors

The application registers its public pages (`/`, `/library`, `/course/...`, `/path/...`) and account-only pages (`/dashboard`, `/portfolio`, `/study-tools`, `/tutor`) when `app.py` is imported. The shared template context supplies `csrf_token()` to every page, including the custom 404 page. If a route ever returns 404, check that you are running this project's `app.py` from the extracted project folder rather than an older copy.
