import { DM_Serif_Display, JetBrains_Mono } from 'next/font/google';

// Shared by the check surface and the shared check page.
const serif = DM_Serif_Display({ subsets: ['latin'], weight: '400' });
const mono = JetBrains_Mono({ subsets: ['latin'] });
export const SERIF = serif.className;
export const MONO = mono.className;

// Long math scrolls inside its own row. Fractions and limits hang below the text
// line, so the box needs room under it; the margin takes that room back.
export const MATH_ROW = 'overflow-x-auto overflow-y-hidden pt-0.5 pb-2.5 -mb-2';

export const LABEL = 'text-[11px] font-medium uppercase tracking-[0.16em] text-[#8b8b94]';
export const SECONDARY_BUTTON = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.10] bg-white/[0.08] px-4 text-[14px] text-zinc-200 transition-colors hover:bg-white/[0.12] disabled:opacity-50';
export const PRIMARY_BUTTON = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-[18px] text-[14px] font-medium text-zinc-950 transition-colors hover:bg-zinc-100 disabled:opacity-50';
