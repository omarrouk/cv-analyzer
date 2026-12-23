'use client';

import { useParams, useRouter } from 'next/navigation';
import { PrivacyNotice } from '../../components/privacy-notice';
import { useEffect, useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api';
const POLL_INTERVAL_MS = 2000;
const POLL_WINDOW_MS = 180_000;
const REQUEST_TIMEOUT_MS = 10_000;
const STATUS_RETRY_MS = 5000;

type Result = { matchScore: number; similarityScore?: number; summary: string; matchedSkills: string[]; missingSkills: string[]; recommendations: string[] };
type Session = { status: 'processing' | 'completed' | 'failed'; result?: Result; error?: string; expiresAt?: string };

function retryDelayMs(retryAfter: string | null): number {
  const value = retryAfter?.trim();
  if (!value) return STATUS_RETRY_MS;

  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.max(POLL_INTERVAL_MS, delay) : STATUS_RETRY_MS;
}

export default function ResultsPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [waitEnded, setWaitEnded] = useState<'slow' | 'unavailable' | null>(null);
  const [pollRun, setPollRun] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const deadline = performance.now() + POLL_WINDOW_MS;
    let pollTimer: number | undefined;
    let statusUnavailable = false;
    const deadlineTimer = window.setTimeout(() => {
      controller.abort();
      window.clearTimeout(pollTimer);
      setWaitEnded(statusUnavailable ? 'unavailable' : 'slow');
    }, POLL_WINDOW_MS);

    function schedulePoll(delay: number) {
      if (delay < deadline - performance.now()) pollTimer = window.setTimeout(poll, delay);
    }

    function retryStatus(delay = STATUS_RETRY_MS) {
      statusUnavailable = true;
      schedulePoll(delay);
    }

    async function poll() {
      const request = new AbortController();
      const cancelRequest = () => request.abort();
      controller.signal.addEventListener('abort', cancelRequest);
      const requestTimer = window.setTimeout(cancelRequest, REQUEST_TIMEOUT_MS);

      try {
        const response = await fetch(`${API_URL}/analysis/${params.sessionId}`, { cache: 'no-store', signal: request.signal });
        if (controller.signal.aborted) return;
        if (response.status === 429) return retryStatus(retryDelayMs(response.headers.get('Retry-After')));
        if (response.status === 408 || response.status >= 500) return retryStatus();
        if (!response.ok) {
          window.clearTimeout(deadlineTimer);
          setError(response.status === 404 ? 'Session not found or has expired.' : 'Could not load this analysis.');
          return;
        }

        const body: Session | null = await response.json();
        if (controller.signal.aborted) return;
        if (!body || (body.status !== 'processing' && body.status !== 'failed' && (body.status !== 'completed' || !body.result))) {
          return retryStatus();
        }
        statusUnavailable = false;
        setSession(body);
        if (body.status === 'processing') schedulePoll(POLL_INTERVAL_MS);
        else window.clearTimeout(deadlineTimer);
      } catch {
        if (!controller.signal.aborted) retryStatus();
      } finally {
        window.clearTimeout(requestTimer);
        controller.signal.removeEventListener('abort', cancelRequest);
      }
    }

    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(pollTimer);
      window.clearTimeout(deadlineTimer);
    };
  }, [params.sessionId, pollRun]);

  function checkAgain() {
    setWaitEnded(null);
    setPollRun((run) => run + 1);
  }

  if (waitEnded) return <main className="shell results-shell"><section className="message-card"><div className="status-icon">!</div><h1>{waitEnded === 'unavailable' ? 'Couldn’t check the analysis status' : 'Analysis is taking longer than expected'}</h1><p>You can check this analysis again without uploading your CV again.</p><button className="primary-button compact" onClick={checkAgain}>Check again</button></section></main>;

  if (error) return <main className="shell results-shell"><nav className="nav"><button className="text-button" onClick={() => router.push('/')}>← New analysis</button><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span></nav><section className="message-card"><div className="status-icon">!</div><h1>We couldn’t load this analysis</h1><p>{error}</p><button className="primary-button compact" onClick={() => router.push('/')}>Start a new analysis</button></section></main>;
  if (!session || session.status === 'processing') return <main className="shell results-shell"><nav className="nav"><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span></nav><section className="message-card"><div className="loader" /><h1>Analyzing your CV</h1><p>We’re comparing your experience with the role. This usually takes a few seconds.</p><div className="progress-track"><div /></div></section></main>;
  if (session.status === 'failed') return <main className="shell results-shell"><section className="message-card"><div className="status-icon">!</div><h1>Analysis could not be completed</h1><p>{session.error}</p><button className="primary-button compact" onClick={() => router.push('/')}>Try again</button></section></main>;

  const result = session.result!;
  return <main className="shell results-shell"><nav className="nav"><button className="text-button" onClick={() => router.push('/')}>← New analysis</button><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span><span className="nav-note">Result links expire after 3 hours</span></nav><section className="results-header"><div><div className="eyebrow">YOUR COMPATIBILITY REPORT</div><h1>Here’s how your CV matches.</h1><p>{result.summary}</p></div><div className="score"><strong>{result.matchScore}</strong><span>/ 100</span><small>match score</small></div></section><div className="result-grid"><ResultList title="Matched skills" items={result.matchedSkills} variant="matched" /><ResultList title="Skills to strengthen" items={result.missingSkills} variant="missing" /></div><section className="recommendations"><h2>Recommendations</h2><ol>{result.recommendations.map((item, index) => <li key={`${item}-${index}`}><span>{String(index + 1).padStart(2, '0')}</span>{item}</li>)}</ol></section><PrivacyNotice /></main>;
}

function ResultList({ title, items, variant }: { title: string; items: string[]; variant: 'matched' | 'missing' }) {
  return <section className="skill-card"><h2>{title}</h2>{items.length ? <div className="skill-list">{items.map((item) => <span className={`skill-pill ${variant}`} key={item}>{variant === 'matched' ? '✓' : '＋'} {item}</span>)}</div> : <p className="empty-list">None identified.</p>}</section>;
}
