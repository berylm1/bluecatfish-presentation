/** Beside a field's name: its words are the AI's (editing them makes them yours) */
export function AiBadge({ show, short }: { show?: boolean; /** Just "AI" (where there's little room) */ short?: boolean }) {
  return show ? <span title={short ? 'Written by the AI' : undefined} className="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-xs font-semibold whitespace-nowrap">{short ? 'AI' : 'AI-written'}</span> : null;
}
