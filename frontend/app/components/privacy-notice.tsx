export function PrivacyNotice({ showGeminiDisclosure = false }: { showGeminiDisclosure?: boolean }) {
  return (
    <section className="privacy-panel" aria-labelledby="privacy-heading">
      <h2 id="privacy-heading">Privacy &amp; retention</h2>
      <p><strong>Result link:</strong> Expires after 3 hours.</p>
      <p><strong>App database deletion:</strong> Usually within 30 minutes after the link expires. It may take longer.</p>
      {showGeminiDisclosure && (
        <p className="privacy-provider">
          Your PDF is processed in memory. Gemini receives the CV text and job description, not the PDF.{' '}
          <a href="https://ai.google.dev/gemini-api/terms?authuser=0">Gemini API terms</a>
        </p>
      )}
    </section>
  );
}
