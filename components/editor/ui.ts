/*
 * How the editor's fields look, in one place, so every panel lines up: the box settings (Inspector.tsx) and the
 * lesson's settings (LessonPanel.tsx). (Was: the same names, written out in each file, a little different in each.)
 */
export const label = 'block text-[13px] font-semibold text-slate-800 mb-1.5';
export const input = 'w-full min-h-9 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 outline-none hover:border-slate-400 focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600';
export const small = 'min-h-8 px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800';
export const hint = 'text-xs text-slate-500 mt-1.5 leading-snug';

// The editor's buttons: an everyday one (white, a clear edge), and the main action of a dialog (filled)
export const btn = 'px-3 py-1.5 rounded-md text-sm font-semibold border border-slate-400 bg-white hover:bg-slate-100 text-slate-900 shadow-sm disabled:opacity-40';
export const primary = 'px-4 py-1.5 rounded-md text-sm font-bold bg-cyan-700 hover:bg-cyan-800 text-white shadow-sm disabled:opacity-40';
// On the dark top bar
export const ghost = 'h-9 px-2.5 rounded-md text-sm font-semibold hover:bg-white/15 text-white disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap';
// (an icon with its word under it: was the icon alone, a guess for anyone new)
export const ghostIcon = 'h-11 min-w-11 px-1.5 shrink-0 rounded-md hover:bg-white/15 text-white text-xs leading-none font-medium disabled:opacity-50 flex flex-col items-center justify-center gap-1';
// On the slide's toolbar: quiet, so the slide is what stands out
export const tool = 'h-9 px-2.5 max-[1200px]:px-1.5 rounded-md text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap';
export const toolUnder = 'h-11 min-w-11 px-1.5 shrink-0 rounded-md text-slate-700 hover:bg-slate-100 text-xs leading-none font-medium disabled:opacity-50 flex flex-col items-center justify-center gap-1 whitespace-nowrap';
export const toolIcon = 'w-9 h-9 shrink-0 rounded-md text-slate-700 hover:bg-slate-100 flex items-center justify-center';
// In the settings row above the slide (BoxRow.tsx): on its pale teal, a white field with a clear edge
export const quick = 'h-9 px-2.5 rounded-md border border-[#8fb0be] bg-white hover:border-cyan-700 text-sm font-medium text-slate-900 outline-none focus:border-cyan-700 focus:ring-1 focus:ring-cyan-700 disabled:opacity-40 flex items-center justify-center gap-1.5 whitespace-nowrap';
// …and its buttons for the box itself, as tall as a setting with its name
export const quickUnder = 'h-[58px] min-w-11 px-1 rounded-md border border-[#8fb0be] bg-white hover:border-cyan-700 text-xs leading-none font-medium text-slate-900 flex flex-col items-center justify-center gap-1.5 whitespace-nowrap';
// A choice of two or three, side by side (Slide / Extra help, This lesson / Find free / Upload)
export const segments = 'inline-flex shrink-0 rounded-lg bg-slate-200 p-0.5 text-sm whitespace-nowrap';
export const segment = (on: boolean) => `h-8 px-3 rounded-md flex items-center ${on ? 'bg-cyan-700 text-white font-semibold shadow-sm' : 'text-slate-800 font-medium hover:bg-white/70'}`;
