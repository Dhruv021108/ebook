import type { Book } from './catalog';

export type ShelfStatus = 'Want to read' | 'Reading' | 'Finished' | 'Paused';
export type ShelfEntry = { book: Book; status: ShelfStatus; progress: number; updatedAt: string; favorite: boolean; };
const KEY = 'nexus-library-v1';
export function loadLibrary(): ShelfEntry[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as ShelfEntry[]; } catch { return []; }
}
export function persistLibrary(entries: ShelfEntry[]) { localStorage.setItem(KEY, JSON.stringify(entries)); }
export function upsertBook(entries: ShelfEntry[], book: Book): ShelfEntry[] {
  if (entries.some((entry) => entry.book.id === book.id)) return entries;
  return [{ book, status: 'Want to read', progress: 0, updatedAt: new Date().toISOString(), favorite: false }, ...entries];
}
export function updateProgress(entries: ShelfEntry[], id: string, progress: number): ShelfEntry[] {
  return entries.map((entry) => entry.book.id === id ? { ...entry, progress: Math.max(0, Math.min(100, progress)), status: progress >= 100 ? 'Finished' : 'Reading', updatedAt: new Date().toISOString() } : entry);
}
