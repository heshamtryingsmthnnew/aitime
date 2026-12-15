import type { Metadata } from 'next';
import SharedPageShell from '../check/SharedPageShell';

// What proxy.ts shows, with status 410, for a shared check that was turned off.
export const metadata: Metadata = { title: 'Ergo.', robots: { index: false, follow: false } };

export default function CheckGone() {
  return (
    <SharedPageShell>
      <h1 className="text-[24px] font-medium text-zinc-50">This check is no longer shared.</h1>
    </SharedPageShell>
  );
}
