'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api';
const BACKEND_URL = API_URL.replace(/\/api\/?$/, '');
const MAX_JD_LENGTH = 7000;

export default function HomePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [jdText, setJdText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);

    // Wake a sleeping Render service while the user fills in the form.
    fetch(`${BACKEND_URL}/health`, { cache: 'no-store', signal: controller.signal })
      .catch(() => undefined)
      .finally(() => window.clearTimeout(timeout));

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, []);

  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setError('');
    if (selected && (selected.type !== 'application/pdf' || selected.size > 5 * 1024 * 1024)) {
      setFile(null);
      setError('Please choose a PDF file no larger than 5 MB.');
      return;
    }
    setFile(selected);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!file) return setError('Please upload your CV as a PDF.');
    if (!jdText.trim()) return setError('Please paste the job description.');

    setSubmitting(true);
    const formData = new FormData();
    formData.append('cv_file', file);
    formData.append('jd_text', jdText.trim());

    try {
      const response = await fetch(`${API_URL}/analysis`, { method: 'POST', body: formData });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? body.message ?? 'Could not start analysis.');
      router.push(`/results/${body.sessionId}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not start analysis.');
      setSubmitting(false);
    }
  }

  return (
    <main className="shell">
      <nav className="nav"><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span><span className="nav-note">Result links expire after 3 hours</span></nav>
      <section className="hero">
        <div className="eyebrow">AI-POWERED RESUME SCREENING</div>
        <h1>See how well your CV fits the role.</h1>
        <p className="hero-copy">Upload your resume and paste a job description. Get a clear compatibility report with matched skills, gaps, and practical next steps.</p>
      </section>
      <form className="analyzer-card" onSubmit={submit}>
        <div className="field-group">
          <label htmlFor="cv-file">Your CV</label>
          <label className={`dropzone ${file ? 'has-file' : ''}`} htmlFor="cv-file">
            <input id="cv-file" type="file" accept="application/pdf,.pdf" onChange={selectFile} />
            <span className="upload-icon">↑</span>
            <span className="drop-title">{file ? file.name : 'Drop your PDF here or browse'}</span>
            <span className="drop-help">PDF only · maximum 5 MB</span>
          </label>
        </div>
        <div className="field-group">
          <div className="label-row"><label htmlFor="job-description">Job description</label><span>{jdText.length.toLocaleString()} / {MAX_JD_LENGTH.toLocaleString()}</span></div>
          <textarea id="job-description" value={jdText} maxLength={MAX_JD_LENGTH} onChange={(event) => setJdText(event.target.value)} placeholder="Paste the job description here..." rows={11} />
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        <button className="primary-button" disabled={submitting} type="submit">{submitting ? 'Starting analysis…' : 'Analyze my CV'} <span>→</span></button>
        <p className="privacy-note">Your PDF is processed in memory. The result link expires after 3 hours. The app deletes the extracted CV text, job description, embeddings, and report from its database the next time cleanup runs successfully after the link expires. The CV text and job description are sent to Google Gemini for analysis. See the <a href="https://ai.google.dev/gemini-api/terms?authuser=0">Gemini API terms</a> for how Google handles this data.</p>
      </form>
      <footer><span>No account required</span><span>·</span><span>Text-based PDFs supported</span><span>·</span><span>Results in seconds</span></footer>
    </main>
  );
}
