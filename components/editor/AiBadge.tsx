/** Beside a field's name: its words are the AI's (editing them makes them yours) */
export function AiBadge({ show }: { show?: boolean }) {
  return show ? <span className="ml-1.5 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-xs font-semibold whitespace-nowrap">AI-written</span> : null;
}
