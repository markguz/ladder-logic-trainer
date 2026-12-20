/**
 * Run a program against a scripted sequence of input changes and expected
 * outputs. This is how challenges check an answer: "press Start, wait 100 ms,
 * Motor should be on; release Start, Motor should stay on; press Stop ...".
 */
import { DEFAULT_SCAN_MS, Simulator } from './simulator';
import type { Program, TagValue } from './types';

export interface SequenceStep {
  /** Shown to the learner when this step fails, e.g. "Press Start". */
  label?: string;
  /** Tags to write before scanning (usually inputs). */
  set?: Record<string, TagValue>;
  /** Milliseconds to run after setting. Defaults to one scan. */
  wait?: number;
  /** Tag values that must hold after waiting. */
  expect?: Record<string, TagValue>;
}

export interface Mismatch {
  tag: string;
  expected: TagValue;
  actual: TagValue;
}

export interface StepResult {
  step: number;
  label?: string;
  time: number;
  passed: boolean;
  mismatches: Mismatch[];
}

export interface SequenceResult {
  passed: boolean;
  steps: StepResult[];
  /** The first failing step, if any. */
  firstFailure?: StepResult;
}

export interface SequenceOptions {
  scanMs?: number;
  /** Keep going after the first failure. Default false. */
  runAll?: boolean;
}

export function runSequence(
  program: Program,
  steps: SequenceStep[],
  opts: SequenceOptions = {},
): SequenceResult {
  const scanMs = opts.scanMs ?? DEFAULT_SCAN_MS;
  const sim = new Simulator(program);
  const results: StepResult[] = [];
  for (const [n, step] of steps.entries()) {
    for (const [tag, v] of Object.entries(step.set ?? {})) sim.set(tag, v);
    sim.run(step.wait ?? scanMs, scanMs);
    const mismatches: Mismatch[] = [];
    for (const [tag, expected] of Object.entries(step.expect ?? {})) {
      const actual = typeof expected === 'number' ? sim.getNumber(tag) : sim.getBool(tag);
      if (actual !== expected) mismatches.push({ tag, expected, actual });
    }
    const r: StepResult = { step: n, label: step.label, time: sim.time, passed: mismatches.length === 0, mismatches };
    results.push(r);
    if (!r.passed && !opts.runAll) break;
  }
  const firstFailure = results.find((r) => !r.passed);
  return { passed: !firstFailure, steps: results, firstFailure };
}
