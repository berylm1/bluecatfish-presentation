import Link from 'next/link';
import LoadingScreen from '@/components/LoadingScreen';

/** While the editor loads a lesson, or when it couldn't (was: a small grey line in the top left corner) */
export default function OpeningScreen({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return <LoadingScreen text="Opening the editor…" />;
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 p-6 text-center text-white bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950" data-editor-opening>
      <div role="alert" className="flex flex-col items-center gap-5 max-w-xl">
        <h1 className="text-3xl md:text-4xl font-bold">The editor couldn’t open</h1>
        <p className="text-lg text-slate-200">{error}</p>
        <div className="flex gap-3">
          <button onClick={onRetry} className="px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-lg font-bold">Try again</button>
          <Link href="/" className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-lg font-semibold">Back to home</Link>
        </div>
      </div>
    </main>
  );
}
