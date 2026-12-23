'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PrivacyNotice } from './components/privacy-notice';
import { readSavedCv, updateSavedCv } from './saved-cv';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api';
const BACKEND_URL = API_URL.replace(/\/api\/?$/, '');
const MAX_JD_LENGTH = 7000;

export default function HomePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [savedCv, setSavedCv] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(false);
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

  useEffect(() => {
    let cancelled = false;
    void readSavedCv().then((saved) => {
      if (cancelled) return;
      setSavedCv(saved);
      setStorageAvailable(true);
    }).catch(() => {
      if (!cancelled) setError('This browser could not use saved CV storage. You can still analyze a PDF without saving it.');
    }).finally(() => {
      if (!cancelled) setStorageReady(true);
    });
    return () => { cancelled = true; };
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

  async function removeSavedCv() {
    setError('');
    setSubmitting(true);
    try {
      if (!await updateSavedCv(savedCv, null)) {
        setSavedCv(await readSavedCv());
        throw new Error('The saved CV changed in another tab. Please try again.');
      }
      setSavedCv(null);
      setFile(null);
      setReplacing(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not remove the saved CV.');
    } finally {
      setSubmitting(false);
    }
  }

  async function post(path: string, body: FormData) {
    const response = await fetch(`${API_URL}${path}`, { method: 'POST', body, cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? result.message ?? 'Could not start analysis.');
    return result;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !storageReady) return;
    setError('');
    if ((!savedCv || replacing) && !file) return setError('Please upload your CV as a PDF.');
    if (!jdText.trim()) return setError('Please paste the job description.');

    setSubmitting(true);
    try {
      const analysis = new FormData();
      analysis.append('jd_text', jdText.trim());
      if (!storageAvailable && file) {
        analysis.append('cv_file', file);
        const result = await post('/analysis', analysis);
        router.push(`/results/${result.sessionId}`);
        return;
      }
      let token = savedCv;
      if (await readSavedCv() !== savedCv) {
        setSavedCv(await readSavedCv());
        throw new Error('The saved CV changed in another tab. Please try again.');
      }
      if (file) {
        const upload = new FormData();
        upload.append('cv_file', file);
        const prepared = await post('/analysis/cv', upload);
        if (typeof prepared.savedCv !== 'string' || !prepared.savedCv) throw new Error('Could not prepare the saved CV.');
        if (!await updateSavedCv(savedCv, prepared.savedCv)) {
          setSavedCv(await readSavedCv());
          throw new Error('The saved CV changed in another tab. Please try again.');
        }
        token = prepared.savedCv;
        setSavedCv(token);
        setFile(null);
        setReplacing(false);
      }
      if (!token) throw new Error('Please upload your CV as a PDF.');
      analysis.append('saved_cv', token);
      const result = await post('/analysis/saved-cv', analysis);
      if (typeof result.refreshedSavedCv === 'string') {
        await updateSavedCv(token, result.refreshedSavedCv).catch(() => false);
      }
      router.push(`/results/${result.sessionId}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not start analysis.');
      setSubmitting(false);
    }
  }

  return (
    <main className="shell remember-cv">
      <nav className="nav"><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span><span className="nav-note">Result links expire after 3 hours</span></nav>
      <section className="hero">
        <div className="eyebrow">AI-POWERED RESUME SCREENING</div>
        <h1>See how well your CV fits the role.</h1>
        <p className="hero-copy">Upload your resume and paste a job description. Get a clear compatibility report with matched skills, gaps, and practical next steps.</p>
      </section>
      <form className="analyzer-card" onSubmit={submit}>
        <div className="field-group">
          <label htmlFor={storageReady && (!savedCv || replacing) ? 'cv-file' : undefined}>{replacing ? 'Replace your CV' : 'Your CV'}</label>
          {!storageReady ? <p role="status" className="cv-storage-info">Checking for a saved CV…</p> : savedCv && !replacing ? (
            <div className="cv-inset">
              <h2>CV saved on this browser</h2>
              <p>Enter a new job description to reuse it. No PDF upload needed.</p>
              <div className="cv-actions">
                <button className="text-button" disabled={submitting} type="button" onClick={() => { setReplacing(true); setError(''); }}>Replace CV</button>
                <button className="text-button" disabled={submitting} type="button" onClick={() => void removeSavedCv()}>Remove saved CV</button>
              </div>
            </div>
          ) : (
            <>
              {storageAvailable && <p className="cv-storage-info" id="cv-storage-info">{replacing
                ? 'Your current CV stays saved until the new one is read and saved successfully.'
                : 'This browser remembers your last CV automatically, even after a result expires. Anyone using this browser profile can reuse it.'}</p>}
              <label className={`dropzone ${file ? 'has-file' : ''}`} htmlFor="cv-file">
                <input id="cv-file" type="file" accept="application/pdf,.pdf" aria-describedby={storageAvailable ? 'cv-storage-info' : undefined} disabled={submitting} onChange={selectFile} />
                <span className="upload-icon">↑</span>
                <span className="drop-title">{file ? file.name : 'Drop your PDF here or browse'}</span>
                <span className="drop-help">PDF only · maximum 5 MB</span>
              </label>
              {replacing && <button className="text-button cv-cancel" disabled={submitting} type="button" onClick={() => { setFile(null); setReplacing(false); setError(''); }}>Use saved CV instead</button>}
            </>
          )}
        </div>
        <div className="field-group">
          <div className="label-row"><label htmlFor="job-description">Job description</label><span>{jdText.length.toLocaleString()} / {MAX_JD_LENGTH.toLocaleString()}</span></div>
          <textarea id="job-description" value={jdText} maxLength={MAX_JD_LENGTH} onChange={(event) => setJdText(event.target.value)} placeholder="Paste the job description here..." rows={5} />
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        <button className="primary-button" disabled={submitting || !storageReady} type="submit">{submitting ? 'Starting analysis…' : 'Analyze my CV'} <span>→</span></button>
        <PrivacyNotice showGeminiDisclosure />
      </form>
      <footer><span>No account required</span><span>·</span><span>Text-based PDFs supported</span><span>·</span><span>Results in seconds</span></footer>
    </main>
  );
}
