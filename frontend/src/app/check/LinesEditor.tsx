'use client';

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { LIMITS, hasUnclear } from './model';
import { MONO } from './styles';

type Props = {
  lines: string[];
  onChange: (lines: string[]) => void;
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string[];
};

// The numbered page: one field per line, so a student fixes a line by clicking
// it. Enter splits a line, Backspace at its start joins it to the one above,
// and a paste of several lines fills several rows.
export default function LinesEditor({ lines, onChange, onSubmit, disabled, placeholder = [] }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // Where the caret goes after the next render: [row, position].
  const focusNext = useRef<[number, number] | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    const el = refs.current[target[0]];
    if (el) { el.focus(); el.setSelectionRange(target[1], target[1]); }
  });

  const filled = lines.filter((l) => l.trim()).length;
  const update = (next: string[], focus?: [number, number]) => {
    if (focus) focusNext.current = focus;
    onChange(next);
  };

  const onKeyDown = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0, end = el.selectionEnd ?? 0;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) return onSubmit();
      if (filled >= LIMITS.workingLines && lines[i].trim()) return;
      const next = [...lines];
      next.splice(i, 1, lines[i].slice(0, start), lines[i].slice(end));
      return update(next, [i + 1, 0]);
    }
    if (e.key === 'Backspace' && start === 0 && end === 0 && i > 0) {
      e.preventDefault();
      const next = [...lines];
      const joinAt = next[i - 1].length;
      next.splice(i - 1, 2, next[i - 1] + next[i]);
      return update(next, [i - 1, joinAt]);
    }
    if (e.key === 'Delete' && start === lines[i].length && end === start && i < lines.length - 1) {
      e.preventDefault();
      const next = [...lines];
      next.splice(i, 2, next[i] + next[i + 1]);
      return update(next, [i, start]);
    }
    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); refs.current[i - 1]?.focus(); }
    if (e.key === 'ArrowDown' && i < lines.length - 1) { e.preventDefault(); refs.current[i + 1]?.focus(); }
  };

  const onPaste = (i: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/\r|\n/.test(text)) return; // one line: the field handles it
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0, end = el.selectionEnd ?? 0;
    const pasted = text.split(/\r\n|\r|\n/);
    const before = lines[i].slice(0, start), after = lines[i].slice(end);
    pasted[0] = before + pasted[0];
    const last = pasted.length - 1;
    const caret = pasted[last].length;
    pasted[last] += after;
    const next = [...lines];
    next.splice(i, 1, ...pasted);
    update(next.slice(0, Math.max(LIMITS.workingLines, i + 1)), [Math.min(i + last, LIMITS.workingLines - 1), caret]);
  };

  return (
    <ol aria-label="Your working, one line per row" className="flex flex-col">
      {lines.map((line, i) => {
        const unclear = hasUnclear(line);
        return (
          <li key={i} className={`flex min-h-[54px] items-center gap-4 border-b sm:gap-[18px] ${unclear ? 'border-white/25 bg-white/[0.04]' : 'border-white/[0.07]'}`}>
            <span aria-hidden="true" className={`${MONO} w-5 shrink-0 text-right text-[12px] text-[#8b8b94]`}>{i + 1}</span>
            <input
              ref={(el) => { refs.current[i] = el; }}
              type="text"
              value={line}
              disabled={disabled}
              onChange={(e) => update(lines.map((l, j) => (j === i ? e.target.value : l)))}
              onKeyDown={onKeyDown(i)}
              onPaste={onPaste(i)}
              aria-label={`Line ${i + 1}`}
              aria-invalid={unclear || undefined}
              placeholder={placeholder[i] ?? ''}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent py-3 text-[16px] text-zinc-50 outline-none placeholder:text-zinc-700 disabled:opacity-50 sm:text-[17px]"
            />
          </li>
        );
      })}
    </ol>
  );
}
