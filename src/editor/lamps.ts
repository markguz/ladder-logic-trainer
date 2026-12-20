/** Lamp colours: a lamp takes the colour its tag name mentions, or yellow. */
const COLOURS: [RegExp, string][] = [
  [/red/i, '#ef4444'],
  [/green/i, '#22c55e'],
  [/amber/i, '#f59e0b'],
  [/orange/i, '#f97316'],
  [/blue/i, '#3b82f6'],
  [/white/i, '#f1f5f9'],
  [/yellow/i, '#facc15'],
];

export const DEFAULT_LAMP = '#facc15';

/** The colour named in a tag, or null if it names none. */
export function namedColour(tag: string): string | null {
  return COLOURS.find(([re]) => re.test(tag))?.[1] ?? null;
}

export function lampColour(tag: string): string {
  return namedColour(tag) ?? DEFAULT_LAMP;
}
