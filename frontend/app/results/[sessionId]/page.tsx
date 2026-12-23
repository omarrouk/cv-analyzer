'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api';
type Result = { matchScore: number; similarityScore?: number; summary: string; matchedSkills: string[]; missingSkills: string[]; recommendations: string[] };
type Session = { status: 'processing' | 'completed' | 'failed'; result?: Result; error?: string; expiresAt?: string };

export default function ResultsPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const poll = async () => {
      try {
        const response = await fetch(`${API_URL}/analysis/${params.sessionId}`, { cache: 'no-store' });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Session not found or expired.');
        if (cancelled) return;
        setSession(body);
        if (body.status === 'processing' && attempts++ < 45) window.setTimeout(poll, 2000);
        else if (body.status === 'processing') setError('This analysis is taking longer than expected. Please try again.');
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load this analysis.');
      }
    };
    void poll();
    return () => { cancelled = true; };
  }, [params.sessionId]);

  if (error) return <main className="shell results-shell"><nav className="nav"><button className="text-button" onClick={() => router.push('/')}>← New analysis</button><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span></nav><section className="message-card"><div className="status-icon">!</div><h1>We couldn’t load this analysis</h1><p>{error}</p><button className="primary-button compact" onClick={() => router.push('/')}>Start a new analysis</button></section></main>;
  if (!session || session.status === 'processing') return <main className="shell results-shell"><nav className="nav"><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span></nav><section className="message-card"><div className="loader" /><h1>Analyzing your CV</h1><p>We’re comparing your experience with the role. This usually takes a few seconds.</p><div className="progress-track"><div /></div></section></main>;
  if (session.status === 'failed') return <main className="shell results-shell"><section className="message-card"><div className="status-icon">!</div><h1>Analysis could not be completed</h1><p>{session.error}</p><button className="primary-button compact" onClick={() => router.push('/')}>Try again</button></section></main>;

  const result = session.result!;
  return <main className="shell results-shell"><nav className="nav"><button className="text-button" onClick={() => router.push('/')}>← New analysis</button><span className="brand"><span className="brand-mark">✦</span> CV Analyzer</span><span className="nav-note">Expires in 3 hours</span></nav><section className="results-header"><div><div className="eyebrow">YOUR COMPATIBILITY REPORT</div><h1>Here’s how your CV matches.</h1><p>{result.summary}</p></div><div className="score"><strong>{result.matchScore}</strong><span>/ 100</span><small>match score</small></div></section><div className="result-grid"><ResultList title="Matched skills" items={result.matchedSkills} variant="matched" /><ResultList title="Skills to strengthen" items={result.missingSkills} variant="missing" /></div><section className="recommendations"><h2>Recommendations</h2><ol>{result.recommendations.map((item, index) => <li key={`${item}-${index}`}><span>{String(index + 1).padStart(2, '0')}</span>{item}</li>)}</ol></section><p className="privacy-note result-note">The result link expires after 3 hours. The app deletes the report and its source text on the next successful database cleanup after expiry.</p></main>;
}

function ResultList({ title, items, variant }: { title: string; items: string[]; variant: 'matched' | 'missing' }) {
  return <section className="skill-card"><h2>{title}</h2>{items.length ? <div className="skill-list">{items.map((item) => <span className={`skill-pill ${variant}`} key={item}>{variant === 'matched' ? '✓' : '＋'} {item}</span>)}</div> : <p className="empty-list">None identified.</p>}</section>;
}
