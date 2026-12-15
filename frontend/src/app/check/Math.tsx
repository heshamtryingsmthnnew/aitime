import katex from 'katex';
import type { Part } from './model';

// KaTeX to HTML, the same on the server and in the browser. Input that KaTeX
// can't read is shown as plain text.
export function InlineTex({ tex }: { tex: string }) {
  let html: string | null = null;
  try {
    html = katex.renderToString(tex, { throwOnError: true, strict: 'ignore', trust: false, maxSize: 20 });
  } catch { /* plain text below */ }
  return html === null ? <span>{tex}</span> : <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function RichText({ parts }: { parts: Part[] }) {
  return <>{parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <InlineTex key={i} tex={p.tex} />))}</>;
}
