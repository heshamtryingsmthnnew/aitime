'use client';

import { useCallback, useRef, useState, type Dispatch } from 'react';
import axios from 'axios';
import { supabase } from '@/lib/supabase';
import { getSessionId } from '@/lib/session';
import { activeSessionOfKind, type Action, type State } from '../state/sessionReducer';
import { LOCKED, countLines, type CheckData } from './model';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export type ShownCheck = CheckData & { id: string | null; share_hash: string | null };
// `error` is text from the server, written to be read by the student.
export type CheckError = { reason: string | null; text: string };

const failure = (e: unknown): CheckError => {
  const body = axios.isAxiosError(e) ? e.response?.data : null;
  return body?.reason && body?.error ? { reason: body.reason, text: body.error } : { reason: null, text: LOCKED.failed };
};

async function identity() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return { 'X-Session-Id': getSessionId(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

// Everything check mode does over the network, plus what it has on screen. The
// sidebar's own data stays in the session reducer.
export function useCheckMode(state: State, dispatch: Dispatch<Action>) {
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState('');
  const [check, setCheck] = useState<ShownCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<CheckError | null>(null);
  // Goes up whenever the student moves on. A reply to an older request may still
  // fill in the sidebar, but it no longer takes over the screen.
  const turn = useRef(0);

  // Back to the two empty fields. Session pointers are the caller's business.
  const clear = useCallback(() => {
    turn.current += 1;
    setProblem('');
    setWorking('');
    setCheck(null);
    setChecking(false);
    setError(null);
  }, []);

  const run = async () => {
    if (checking) return;
    const mine = ++turn.current;
    const nonce = crypto.randomUUID();
    setError(null);
    setChecking(true);
    if (problem.trim() && countLines(working)) dispatch({ type: 'CHECK_INITIATED', nonce, problemPreview: problem.trim().slice(0, 80) });
    try {
      const { data } = await axios.post(`${API_URL}/check`, {
        problem,
        working,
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

  return { problem, setProblem, working, setWorking, check, checking, error, clear, run, open, setShared };
}

export type CheckMode = ReturnType<typeof useCheckMode>;
