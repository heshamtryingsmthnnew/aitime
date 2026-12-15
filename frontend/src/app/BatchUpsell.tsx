import { PRIMARY_BUTTON } from './check/styles';

// What "Batch solve" opens for anyone who isn't on Pro. The server refuses
// batch requests from them either way (requirePro).
export default function BatchUpsell({ loading, onUpgrade, onClose }: { loading: boolean; onUpgrade: () => void; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-upsell-title"
        className="w-full max-w-[440px] rounded-xl border border-white/[0.08] bg-zinc-950 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="batch-upsell-title" className="text-[17px] font-medium text-white">Batch solve is part of Pro</h2>
        <p className="mt-2 text-[14px] leading-[1.7] text-zinc-400">
          Paste or upload a whole problem set, up to 50 problems at a time. Each one is solved separately, with its own verification state.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="button" autoFocus onClick={onUpgrade} disabled={loading} className={PRIMARY_BUTTON}>
            {loading ? 'Redirecting…' : 'Upgrade to Pro — $12/month'}
          </button>
          <button type="button" onClick={onClose} className="min-h-[44px] text-[14px] text-zinc-400 transition-colors hover:text-zinc-200">Maybe later</button>
        </div>
      </div>
    </div>
  );
}
