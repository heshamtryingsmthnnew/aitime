// Check mode — reading a photo of handwritten working into text.
//
// This only turns a photo into the question and the lines, as text the student
// then sees and can fix. It never judges anything: the text goes through
// POST /check exactly as if it had been typed, so the frozen transcriber and
// checker are untouched. The photo lives in memory for this one call and is
// never stored, logged or sent anywhere else (STRATEGIC_DECISIONS.md, "Check
// input, photos and unfinished work").
//
// A question worked out from the lines (not written in the photo) is always
// shown to the student to confirm or edit before a check can run.

'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const { extractJson } = require('./segment_v2');

const MODEL = 'claude-sonnet-5-5';
// The API takes images up to 5 MB once base64-encoded, so about 3.75 MB raw.
// The browser shrinks photos well below this before sending them.
const MAX_PHOTO_BYTES = Math.floor(3.75 * 1024 * 1024);
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const UNCLEAR = '[?]';

let client = null;
const getClient = () => (client ||= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));

const SYSTEM_PROMPT = `You read a photo of a student's handwritten math working and write it out as plain text, exactly as written. You are a reader, not a grader or a tutor.

Rules:
1. Copy what is written. Never fix, finish, simplify or improve anything. If a line looks wrong, copy it as written: the mistakes are what the student wants checked.
2. One written line of working is one entry in "lines", in reading order. Leave out crossed-out work, doodles, page numbers and margin notes that are not part of the working.
3. Write math the way a student types it: x^2, sqrt(x), ln(x), sin(x)^2 or sin^2 x as written, (a)/(b) for a fraction whose top or bottom has more than one term, f'(x), dy/dx, ∫ x^2 dx, ∫_0^1 x dx for bounds, pi, theta, e^(2x). Keep words the student wrote ("let", "so", "by parts").
4. If you cannot make out a symbol or part of a line, write [?] in its place. Never guess.
5. The question: if the photo shows what the student was asked (a printed or written problem, such as "Q3. Differentiate x^2 ln x"), copy it into "question_written" without its number, and do not repeat it in "lines". Otherwise "question_written" is null.
6. Only when "question_written" is null: if the lines make clear what the student was asked, write that as a short instruction in "question_inferred" ("Differentiate x^2 ln(x)", "Integrate x e^x dx", "Simplify (x^2 - 1)/(x - 1)"). Take it from the student's first line or the expression they start from, never from their answer. If you are not sure, "question_inferred" is null.
7. If the photo holds working for more than one problem, read only the first one and set "more_on_page" to true.
8. If there is no math working in the photo, or it is too blurred to read, "lines" is [].

Return JSON only, no prose, no code fences:
{"question_written": string or null, "question_inferred": string or null, "lines": [string], "more_on_page": boolean}`;

const clean = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');

// -> { status: 'read', question: { text, source: 'written' | 'inferred' | null },
//      lines, unclear: [1-based line numbers], more_on_page, stats }
//  | { status: 'unreadable' | 'failed', reason, stats }
async function readPhoto(buffer, mediaType, { create } = {}) {
  const started = Date.now();
  const call = create || ((body) => getClient().messages.create(body));
  const stats = (extra = {}) => ({ photo_bytes: buffer.length, photo_ms: Date.now() - started, ...extra });

  let res;
  try {
    res = await call({
      model: MODEL,
      max_tokens: 4000,
      thinking: { type: 'between_tools' }, // thinking off, as for the check transcribers
      system: SYSTEM_PROMPT,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: buffer.toString('base64') } },
          { type: 'text', text: 'Read this working.' },
        ],
      }],
    });
  } catch (e) {
    return { status: 'failed', reason: 'model_error', error: e.message, stats: stats() };
  }
  const usage = { input_tokens: res.usage?.input_tokens ?? null, output_tokens: res.usage?.output_tokens ?? null };
  if (res.stop_reason === 'refusal') return { status: 'failed', reason: 'refused', stats: stats(usage) };
  if (res.stop_reason === 'max_tokens') return { status: 'failed', reason: 'truncated', stats: stats(usage) };

  let parsed;
  try {
    parsed = extractJson(res.content.find((b) => b.type === 'text')?.text || '');
  } catch {
    return { status: 'failed', reason: 'unparseable', stats: stats(usage) };
  }
  const lines = (Array.isArray(parsed.lines) ? parsed.lines : []).map(clean).filter(Boolean);
  if (!lines.length) return { status: 'unreadable', reason: 'no_working', stats: stats(usage) };

  const written = clean(parsed.question_written);
  const inferred = written ? '' : clean(parsed.question_inferred);
  const question = written ? { text: written, source: 'written' } : inferred ? { text: inferred, source: 'inferred' } : { text: '', source: null };
  const unclear = lines.flatMap((l, i) => (l.includes(UNCLEAR) ? [i + 1] : []));
  return {
    status: 'read',
    question,
    lines,
    unclear,
    more_on_page: parsed.more_on_page === true,
    stats: stats({ ...usage, lines: lines.length, question_source: question.source, unclear: unclear.length, more_on_page: parsed.more_on_page === true }),
  };
}

module.exports = { readPhoto, MAX_PHOTO_BYTES, MEDIA_TYPES, UNCLEAR, SYSTEM_PROMPT };
