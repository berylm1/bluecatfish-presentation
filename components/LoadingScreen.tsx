/** While a page gets ready: in the middle of the screen, large and light on the dark blue (the editor's, and Lesson review's) */
export default function LoadingScreen({ text }: { text: string }) {
  return (
    <main className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 p-6 text-center text-white bg-gradient-to-br from-sky-950 via-slate-900 to-cyan-950 print:hidden" data-loading-screen>
      <div role="status" className="flex flex-col items-center gap-6">
        <span className="w-14 h-14 rounded-full border-[5px] border-white/20 border-t-cyan-300 animate-spin" aria-hidden />
        <p className="text-3xl md:text-4xl font-bold">{text}</p>
      </div>
    </main>
  );
}
