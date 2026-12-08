/**
 * One spreadsheet cell, for a CSV file. Words learners typed end up in these files, so one that starts like a
 * formula (= + - @, a tab or a line break) gets a ' in front: a spreadsheet shows it as text and never runs it.
 * Commas, quotes and line breaks are quoted.
 */
export function csvCell(v: string | number | null | undefined): string {
  let t = v === null || v === undefined ? '' : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
