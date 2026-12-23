# Data handling and retention

- The app processes the uploaded PDF in memory. It stores the extracted CV text, job description, embeddings, and report in its database as part of the analysis session.
- The result link expires 3 hours after the session is created. The app schedules database cleanup every 30 minutes. Expired sessions are deleted on the next successful cleanup run, so deletion can happen later if the backend is stopped or a cleanup run fails.
- The app sends the extracted CV text and job description, not the PDF, to Google Gemini for analysis. Deleting the session from the app does not delete any data Google retains under the [Gemini API terms](https://ai.google.dev/gemini-api/terms?authuser=0).
