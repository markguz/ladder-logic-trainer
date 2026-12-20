/** Lesson progress and saved work, kept in localStorage. */
import type { Program } from '../engine';

const DONE_KEY = 'llt.progress.v1';
const workKey = (id: string) => `llt.lesson.${id}.v1`;

export function completedLessons(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
}

export function markComplete(id: string): void {
  const s = completedLessons();
  s.add(id);
  localStorage.setItem(DONE_KEY, JSON.stringify([...s]));
}

export function resetProgress(): void {
  for (const k of Object.keys(localStorage)) {
    if (k === DONE_KEY || k.startsWith('llt.lesson.')) localStorage.removeItem(k);
  }
}

export function lessonWorkKey(id: string): string {
  return workKey(id);
}

export function hasSavedWork(id: string): boolean {
  return localStorage.getItem(workKey(id)) !== null;
}

export type { Program };
