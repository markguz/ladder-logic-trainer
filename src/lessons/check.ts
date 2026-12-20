/** Marking: run a learner's program against a lesson. */
import {
  Simulator,
  instructions,
  parseProgram,
  runSequence,
  type Program,
  type SequenceResult,
  type TagValue,
} from '../engine';
import type { BuildExercise, PredictExercise } from './types';

export interface BuildCheck {
  passed: boolean;
  /** Required tags the program never mentions. */
  missingTags: string[];
  result: SequenceResult | null;
}

function mentionedTags(p: Program): Set<string> {
  const s = new Set<string>();
  for (const r of p.rungs) {
    for (const i of instructions(r.logic)) {
      if ('tag' in i) s.add(i.tag.split('.')[0]);
      if (i.kind === 'compare') for (const o of [i.a, i.b]) if ('tag' in o) s.add(o.tag.split('.')[0]);
    }
  }
  return s;
}

export function checkBuild(program: Program, ex: BuildExercise): BuildCheck {
  const used = mentionedTags(program);
  const missingTags = ex.requiredTags.filter((t) => !used.has(t));
  if (missingTags.length) return { passed: false, missingTags, result: null };
  const result = runSequence(program, ex.tests);
  return { passed: result.passed, missingTags, result };
}

/** Run a predict exercise's scenario and return the true state of each output. */
export function predictAnswer(ex: PredictExercise): Record<string, boolean> {
  return Object.fromEntries(ex.outputs.map((o) => [o, runScenario(ex).getBool(o)]));
}

/** A simulator that has played through the scenario. */
export function runScenario(ex: PredictExercise): Simulator {
  const sim = new Simulator(parseProgram(ex.program));
  for (const step of ex.scenario) {
    for (const [k, v] of Object.entries(step.set ?? {})) sim.set(k, v as TagValue);
    sim.run(step.wait ?? 10);
  }
  return sim;
}

export function describeValue(v: TagValue): string {
  return typeof v === 'boolean' ? (v ? 'ON' : 'OFF') : String(v);
}
