# CV Analyzer

CV Analyzer compares a PDF résumé with a job description. It gives you an AI-generated match score, a summary of how your experience fits the role, skills that match or appear to be missing, and suggestions for improving your CV. No account is required.

## Try it

Once the app is running, open [http://localhost:3001](http://localhost:3001). Upload a text-based PDF (up to 5 MB), paste a job description (up to 7,000 characters), and select **Analyze my CV**. The results page checks for the report while the backend runs the analysis. If a status request takes longer than 10 seconds, the page cancels that request and tries again 5 seconds later. Temporary errors are also retried. If the report is still pending or its status is unavailable after 3 minutes, choose **Check again** to check the same analysis without uploading the PDF again. Scanned PDFs without selectable text are not supported. Use the report as feedback, not a hiring decision.

When browser storage is available, the app remembers the last CV on that browser so you can try another job description without uploading again. Use **Replace CV** or **Remove saved CV** to manage it.

## How it works

1. The [Next.js frontend](frontend/) sends the PDF and job description to the [NestJS API](backend/). The API extracts the PDF text and starts a temporary analysis session.
2. Gemini creates embeddings for the CV and the job description. The API calculates their cosine similarity in memory.
3. Gemini uses the text and similarity score to write the report. The frontend fetches the result from the session.

## Run locally

Use Node.js 24.11 or later in the 24.x line, or Node.js 22.13 or later in the 22.x line. You also need npm, a Gemini API key, and an SSL-enabled PostgreSQL database. New installations do not need pgvector. A development database on Neon works with the included example configuration.

From the repository root, copy the environment templates:

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

In `backend/.env`, set `DATABASE_URL` to your development database connection string and `GEMINI_API_KEY` to your key. Set `CV_CACHE_KEY` to 32 random bytes encoded as 64 hexadecimal characters so the web app can remember and reuse CVs. Generate a value locally with `openssl rand -hex 32`. Keep both keys on the backend. Keep `CV_CACHE_KEY` stable across deploys and shared by all API instances; replacing it makes previously saved CVs unreadable. Apply the [database schema](backend/database/schema.sql) to that database once using its SQL editor. To use `psql` instead, first set `DATABASE_URL` in your shell to the same connection string:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/database/schema.sql
```

TypeORM does not create the schema at startup. Existing databases can keep the prior schema; no migration or extension removal is required.

Start the API in one terminal:

```sh
cd backend
npm ci
npm run build
npm start
```

Check [http://localhost:3000/health](http://localhost:3000/health) to confirm the API can reach the database. In a second terminal, starting from the repository root:

```sh
cd frontend
npm ci
npm run dev -- --port 3001
```

If you change the API port, update `NEXT_PUBLIC_API_URL` in `frontend/.env.local` (default: `http://localhost:3000/api`). If you change the frontend port, update `CORS_ORIGIN` in `backend/.env` (default: `http://localhost:3001`).

## Data handling

The API processes the original PDF in memory and sends extracted CV text and the job description to Google's Gemini API. New sessions store their status and report or error in PostgreSQL, not a separate copy of the extracted inputs or embeddings. The report can still contain details from the CV. Result links expire after three hours, and a scheduled job runs every 30 minutes to delete expired database sessions.

The browser keeps an encrypted copy of the extracted CV text and its embedding, not the PDF. This saved CV can outlast a result link. Anyone using the same browser profile can reuse it until it is replaced, removed in the app, or cleared with the site's browser data. See [data handling and retention](docs/privacy.md) for details, including Google's separate retention terms. Use a sample CV with no personal information when testing.
