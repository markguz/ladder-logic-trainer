import type { Opcode, SequenceStep, TagValue } from '../engine';

/** Build (or fix) a program that passes a scripted test. */
export interface BuildExercise {
  kind: 'build';
  /** What to build, shown in the task box. */
  brief: string;
  /** Program text to start from (for "fix it" lessons). Omit for an empty rung. */
  starter?: string;
  /** Palette instructions available in this lesson. Omit for all. */
  allowedOps?: Opcode[];
  /** true = switch, false = push button. */
  inputModes?: Record<string, boolean>;
  /** Tags the answer must use, checked before the test runs. */
  requiredTags: string[];
  tests: SequenceStep[];
  solution: string;
  hints: string[];
}

/** Read a program and say which outputs are on after a scenario. */
export interface PredictExercise {
  kind: 'predict';
  program: string;
  /** What happens to the inputs, in order. */
  scenario: { label: string; set?: Record<string, TagValue>; wait?: number }[];
  /** Outputs the learner must judge ON or OFF. */
  outputs: string[];
  explanation: string;
}

export type Exercise = BuildExercise | PredictExercise;

export interface Lesson {
  id: string;
  title: string;
  /** Shown as a badge in the lesson list. */
  badge: 'Learn' | 'Fix it' | 'Predict' | 'Challenge';
  /** Explanation, in a small Markdown subset: paragraphs, "- " lists, **bold** and `code`. */
  intro: string;
  exercise: Exercise;
}

export interface Unit {
  title: string;
  lessons: Lesson[];
}
