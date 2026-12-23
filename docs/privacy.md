# Data handling and retention

- The app processes the PDF, extracted CV text, job description, and embeddings in server memory during analysis. The analysis database stores session status, expiry and the report or error, not a separate copy of either input or embedding. The report can contain CV details.
- The result link expires 3 hours after the session is created. The app schedules database cleanup every 30 minutes. Expired sessions are deleted on the next successful cleanup run, so deletion can happen later if the backend is stopped or a cleanup run fails.
- The app sends the extracted CV text and job description, not the PDF, to Google Gemini for analysis. Deleting the session from the app does not delete any data Google retains under the [Gemini API terms](https://ai.google.dev/gemini-api/terms?authuser=0).

## Remembering a CV in this browser

- The app automatically remembers one CV per browser profile and site. It stores an encrypted record containing the extracted CV text and its embedding in IndexedDB, not the PDF, job description, or reports. Anyone using the same browser profile can reuse it through the app.
- The saved record is independent of the report link. It can remain after the link and analysis session expire. Remove it in the app or clear this site's browser data. A successfully read and saved replacement overwrites the prior record. This does not delete past reports or data sent to Gemini.
- A new job reuses the saved CV embedding when compatible. The app still sends the extracted CV text and the new job description to Gemini to create every new report.
- Deployments that enable remembering CVs need a backend-only `CV_CACHE_KEY` (32 random bytes encoded as 64 hex characters). Keep the same key across instances; replacing it makes earlier browser records unreadable. Do not put it in any frontend environment or source file.

## Database rollout

- The schema for new databases no longer needs pgvector. Existing installations can keep the old nullable input columns and the extension. This version neither reads nor writes those columns and does not run a migration or purge old rows. Existing rows are removed by the existing session cleanup when they expire.
- Analysis still runs in the backend process. If the process is restarted mid-analysis, it cannot resume that job from database inputs. Start a fresh analysis; a saved CV in the browser can still be used.
