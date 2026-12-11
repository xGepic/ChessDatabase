import { Pipe, PipeTransform } from '@angular/core';
import { DE } from './de';

export type Language = 'en' | 'de';

const STORAGE_KEY = 'language';

/** Read once per page load: switching reloads the page, so every label, title and static list is built again. */
export const language: Language = localStorage.getItem(STORAGE_KEY) === 'de' ? 'de' : 'en';

export function setLanguage(next: Language) {
  if (next === language) return;
  localStorage.setItem(STORAGE_KEY, next);
  location.reload();
}

/**
 * The text in the chosen language. The English text is the key; {0}, {1}, … are filled from args.
 * Text without a German entry stays English.
 */
export function t(text: string, ...args: (string | number)[]): string {
  const translated = language === 'de' ? (DE[text] ?? text) : text;
  return args.length ? translated.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)])) : translated;
}

/** {{ 'Games' | t }}, {{ 'Delete {0}?' | t: label }} */
@Pipe({ name: 't' })
export class TPipe implements PipeTransform {
  transform(text: string, ...args: (string | number)[]): string {
    return t(text, ...args);
  }
}
