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
