'use client';

import { useEffect, useState } from 'react';

/*
 * Which knowledge base an upload goes in (supabase/migrations/024_knowledge_bases.sql): the list, and a new one.
 * Before the migration is run there's only the blue catfish lesson's.
 */
export default function KbPicker({ value, onChange, pictures = false, dark = false }: { value: string; onChange: (id: string) => void; pictures?: boolean; /** On the dark blue pages */ dark?: boolean }) {
  const [bases, setBases] = useState<{ id: string; title: string; chunks?: number; pictures?: number }[]>([]);
  const [migrated, setMigrated] = useState(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = () => fetch('/api/editor/knowledge-bases').then((r) => r.json()).then((d) => { setBases(d.bases ?? []); setMigrated(d.migrated !== false); }).catch(() => setError('Couldn’t load the knowledge bases'));
  useEffect(() => { void load(); }, []);
  const add = async () => {
    setError('');
    const res = await fetch('/api/editor/knowledge-bases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: name }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.error ?? 'Couldn’t add it'); return; }
    await load(); onChange(d.base.id); setAdding(false); setName('');
  };
  const list = bases.filter((b) => pictures || b.id !== 'shared');
  const field = 'min-w-0 flex-1 h-11 px-3 rounded-lg border border-slate-400 bg-white text-slate-950 text-base outline-none focus:ring-4 focus:ring-cyan-400';
  const quiet = `h-11 px-4 rounded-lg border text-sm font-semibold ${dark ? 'border-white/50 text-white hover:bg-white/15' : 'border-slate-400 bg-white text-slate-900 hover:bg-slate-100'}`;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-2">
        <span className="text-base font-semibold leading-7">Which knowledge base</span>
        <span className="flex gap-2">
          <select className={field} value={value} onChange={(e) => onChange(e.target.value)} disabled={!migrated}>
            {!list.length && <option value={value}>Loading…</option>}
            {list.map((b) => (
              <option key={b.id} value={b.id}>{b.title}{typeof b.chunks === 'number' ? ` (${pictures ? `${b.pictures} pictures` : `${b.chunks} pieces`})` : ''}</option>
            ))}
          </select>
          {migrated && !adding && <button type="button" className={quiet} onClick={() => setAdding(true)}>+ New</button>}
        </span>
      </label>
      {adding && (
        <div className="flex gap-2">
          <input autoFocus className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Its name, like Fractions" aria-label="The new knowledge base’s name" maxLength={100} />
          <button type="button" className={quiet} disabled={!name.trim()} onClick={add}>Make it</button>
          <button type="button" className={quiet} onClick={() => setAdding(false)}>Cancel</button>
        </div>
      )}
      <p className={`text-sm ${dark ? 'text-slate-200' : 'text-slate-600'}`}>
        {!migrated ? 'Everything goes in the blue catfish lesson’s until migration 024 is run in Supabase.'
          : pictures ? 'Each lesson looks in its own. “Shared” pictures are offered to every lesson.' : 'Each lesson looks in its own (set in the editor, under Lesson settings).'}
      </p>
      {error && <p className={`text-sm font-semibold ${dark ? 'text-red-200' : 'text-red-700'}`} role="alert">{error}</p>}
    </div>
  );
}
