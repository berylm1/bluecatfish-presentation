import Link from 'next/link';

/** While the editor loads a lesson, or when it couldn't: in the middle of the page, large and light on the dark blue
 *  (was: a small grey line in the top left corner) */
export default function OpeningScreen({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 p-6 text-center text-white bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950" data-editor-opening>
      {error ? (
        <div role="alert" className="flex flex-col items-center gap-5 max-w-xl">
          <h1 className="text-3xl md:text-4xl font-bold">The editor couldn’t open</h1>
          <p className="text-lg text-slate-200">{error}</p>
          <div className="flex gap-3">
            <button onClick={onRetry} className="px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-lg font-bold">Try again</button>
            <Link href="/" className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-lg font-semibold">Back to home</Link>
          </div>
        </div>
      ) : (
        <div role="status" className="flex flex-col items-center gap-6">
          <span className="w-14 h-14 rounded-full border-[5px] border-white/20 border-t-cyan-300 animate-spin" aria-hidden />
          <p className="text-3xl md:text-4xl font-bold">Opening the editor…</p>
        </div>
      )}
    </main>
  );
}
