'use client';

import { useCallback, useRef, useState, type Dispatch } from 'react';
import axios from 'axios';
import { supabase } from '@/lib/supabase';
import { getSessionId } from '@/lib/session';
import { activeSessionOfKind, type Action, type State } from '../state/sessionReducer';
import { LIMITS, LOCKED, PHOTO, countLines, hasUnclear, type CheckData } from './model';
import { PHOTO_ENABLED, shrinkPhoto } from './photo';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export type ShownCheck = CheckData & { id: string | null; share_hash: string | null };
// `error` is text from the server, written to be read by the student.
export type CheckError = { reason: string | null; text: string };
export type Tab = 'photo' | 'type';
// What Ergo read from a photo. `original` is what came back, to count the
// student's fixes; the editable copies are `problem` and `lines`.
export type PhotoRead = {
  source: 'written' | 'inferred' | null;
  confirmed: boolean; // an inferred question, confirmed or edited by the student
  questionEdited: boolean;
  original: { question: string; lines: string[] };
  moreOnPage: boolean;
};

const MIN_ROWS = 6;
// The page always shows at least MIN_ROWS numbered rows and one empty row after
// the last line, so there is somewhere to type next.
export function padLines(lines: string[]): string[] {
  const filled = [...lines];
  while (filled.length && !filled[filled.length - 1].trim()) filled.pop();
  const rows = Math.min(LIMITS.workingLines, Math.max(MIN_ROWS, filled.length + 1));
  while (filled.length < rows) filled.push('');
  return filled;
}
const workingOf = (lines: string[]) => lines.map((l) => l.trim()).filter(Boolean).join('\n');

const failure = (e: unknown, fallback: string = LOCKED.failed): CheckError => {
  const body = axios.isAxiosError(e) ? e.response?.data : null;
  return body?.reason && body?.error ? { reason: body.reason, text: body.error } : { reason: null, text: fallback };
};

async function identity() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return { 'X-Session-Id': getSessionId(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// Everything check mode does over the network, plus what it has on screen. The
// sidebar's own data stays in the session reducer.
export function useCheckMode(state: State, dispatch: Dispatch<Action>) {
  const [problem, setProblemText] = useState('');
  const [lines, setLineList] = useState<string[]>(() => padLines([]));
  const [tab, setTab] = useState<Tab>(PHOTO_ENABLED ? 'photo' : 'type');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [read, setRead] = useState<PhotoRead | null>(null);
  const working = workingOf(lines);
  const [check, setCheck] = useState<ShownCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<CheckError | null>(null);
  // Goes up whenever the student moves on. A reply to an older request may still
  // fill in the sidebar, but it no longer takes over the screen.
  const turn = useRef(0);

  // Back to the two empty fields. Session pointers are the caller's business.
  const dropPhoto = useCallback(() => {
    setPhotoUrl((url) => { if (url) URL.revokeObjectURL(url); return null; });
    setRead(null);
  }, []);

  const clear = useCallback(() => {
    turn.current += 1;
    setProblemText('');
    setLineList(padLines([]));
    setTab(PHOTO_ENABLED ? 'photo' : 'type');
    setReading(false);
    dropPhoto();
    setCheck(null);
    setChecking(false);
    setError(null);
  }, [dropPhoto]);

  // Anything the student types into the question counts as theirs: an inferred
  // question they edit is confirmed by that edit.
  const setProblem = (text: string) => {
    setProblemText(text);
    setRead((r) => (r ? { ...r, questionEdited: true, confirmed: true } : r));
  };
  const confirmQuestion = () => setRead((r) => (r ? { ...r, confirmed: true } : r));
  const setLines = (next: string[]) => setLineList(padLines(next));

  // Photo -> the question and lines, as text to review. The photo itself stays
  // in this tab only, for the preview: it is never stored or shared.
  const readPhoto = async (file: Blob) => {
    if (reading || checking) return;
    const mine = ++turn.current;
    setError(null);
    let small: Blob;
    try {
      small = await shrinkPhoto(file);
    } catch {
      setError({ reason: 'photo_type', text: PHOTO.notAnImage });
      return;
    }
    dropPhoto();
    setPhotoUrl(URL.createObjectURL(small));
    setProblemText('');
    setLineList(padLines([]));
    setReading(true);
    try {
      const form = new FormData();
      form.append('photo', small, 'photo.jpg');
      const { data } = await axios.post(`${API_URL}/check/read-photo`, form, { headers: await identity() });
      if (turn.current !== mine) return;
      const question: string = data.question?.text || '';
      setProblemText(question);
      setLineList(padLines(data.lines));
      setRead({ source: data.question?.source ?? null, confirmed: false, questionEdited: false, original: { question, lines: data.lines }, moreOnPage: !!data.more_on_page });
    } catch (e) {
      if (turn.current !== mine) return;
      dropPhoto();
      setError(failure(e, PHOTO.failed));
    } finally {
      if (turn.current === mine) setReading(false);
    }
  };

  // Why the check can't run yet, or null when it can. The server checks the
  // rest (empty fields, limits).
  const blocked: string | null = !read ? null
    : !problem.trim() ? PHOTO.typeFirst
    : read.source === 'inferred' && !read.confirmed ? PHOTO.confirmFirst
    : lines.some(hasUnclear) ? PHOTO.fixUnclear
    : null;

  const run = async () => {
    if (checking || reading || blocked) return;
    const mine = ++turn.current;
    const nonce = crypto.randomUUID();
    setError(null);
    setChecking(true);
    if (problem.trim() && countLines(working)) dispatch({ type: 'CHECK_INITIATED', nonce, problemPreview: problem.trim().slice(0, 80) });
    try {
      const { data } = await axios.post(`${API_URL}/check`, {
        problem,
        working,
        input: read ? {
          source: 'photo',
          question: read.questionEdited || !read.source ? 'typed' : read.source,
          question_edited: read.questionEdited,
          lines_edited: editedLines(read.original.lines, lines),
        } : { source: 'typed', question: 'typed' },
        active_session_id: activeSessionOfKind(state, 'check'),
        force_new: state.pendingNewSession,
      }, { headers: await identity() });
      const display = turn.current === mine;
      if (data.check.id && data.session) {
        dispatch({
          type: 'CHECK_RECONCILED',
          nonce,
          display,
          check: {
            id: data.check.id,
            cluster_session_id: data.cluster_session_id,
            problem_text: problem.trim().slice(0, 80),
            final_verdict: data.check.final.verdict,
            first_break_line: data.check.first_break_line,
            created_at: data.check.created_at,
          },
          session: { id: data.cluster_session_id, ...data.session },
        });
      } else {
        dispatch({ type: 'CHECK_FAILED', nonce }); // checked but not stored: nothing to list
      }
      if (display) setCheck(data.check);
    } catch (e) {
      dispatch({ type: 'CHECK_FAILED', nonce });
      if (turn.current === mine) setError(failure(e));
    } finally {
      if (turn.current === mine) setChecking(false);
    }
  };

  // Opens a stored result. No model call.
  const open = async (checkId: string) => {
    clear();
    const mine = turn.current;
    dispatch({ type: 'DISPLAY_CHECK', checkId });
    try {
      const { data } = await axios.get(`${API_URL}/checks/${checkId}`, { headers: await identity() });
      if (turn.current === mine) setCheck(data.check);
    } catch (e) {
      console.warn('[check] load failed', e);
      if (turn.current === mine) setError({ reason: 'load', text: 'This check couldn’t be opened. Try again.' });
    }
  };

  // Both answer whether it worked; the button says so.
  const setShared = async (on: boolean): Promise<string | null> => {
    if (!check?.id) throw new Error('nothing to share');
    const { id } = check;
    const url = `${API_URL}/checks/${id}/share`;
    const headers = await identity();
    const hash: string | null = on ? (await axios.post(url, {}, { headers })).data.share_hash : (await axios.delete(url, { headers }), null);
    setCheck((c) => (c?.id === id ? { ...c, share_hash: hash } : c));
    return hash;
  };

  return {
    problem, setProblem, lines, setLines, working, check, checking, error, clear, run, open, setShared,
    tab, setTab, photoUrl, reading, read, readPhoto, confirmQuestion, blocked,
  };
}

export type CheckMode = ReturnType<typeof useCheckMode>;

// How many lines the student changed, added or removed after the photo was read.
function editedLines(original: string[], now: string[]): number {
  const after = now.map((l) => l.trim()).filter(Boolean);
  let changed = Math.abs(after.length - original.length);
  for (let i = 0; i < Math.min(after.length, original.length); i++) if (after[i] !== original[i]) changed += 1;
  return changed;
}
