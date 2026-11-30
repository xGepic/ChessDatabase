/**
 * A Game date for display, day first: "2026-11-29" → "29.11.2026", "2026-11" → "11.2026",
 * "2026" stays. Dates are stored as YYYY, YYYY-MM or YYYY-MM-DD; anything else is shown as it is.
 */
export function dateLabel(date: string | null | undefined): string {
  if (!date) return '';
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date);
  if (!match) return date;
  const [, year, month, day] = match;
  return [day, month, year].filter((part) => part !== undefined).join('.');
}

/**
 * A date typed day first, back to the stored form: "29.11.2026" → "2026-11-29", "11.2026" → "2026-11",
 * "2026" stays. Single-digit days and months are padded. Year-first input is accepted as it is;
 * anything else is returned unchanged so the server can reject it.
 */
export function dateFromLabel(label: string): string {
  const match = /^(?:(?:(\d{1,2})\.)?(\d{1,2})\.)?(\d{4})$/.exec(label);
  if (!match) return label;
  const [, day, month, year] = match;
  return [year, month, day]
    .filter((part) => part !== undefined)
    .map((part, i) => (i === 0 ? part : part.padStart(2, '0')))
    .join('-');
}
