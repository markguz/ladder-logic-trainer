/**
 * Pure editing operations on a Program, addressed by paths.
 *
 * A path points at one element inside a rung. It alternates between an item
 * index in a series and a branch index in a parallel:
 *
 *   [2]        rung.logic.items[2]
 *   [2, 1, 0]  (rung.logic.items[2] as Parallel).branches[1].items[0]
 *
 * So element paths always have odd length. Every operation mutates the program
 * in place; callers clone first if they need undo.
 */
import type {
  Element,
  Instruction,
  Opcode,
  Parallel,
  Program,
  Rung,
  Series,
} from '../engine';
import { instructions } from '../engine';

export type Path = number[];

export interface Selection {
  rung: number;
  /** Element path, or null when the rung itself is selected. */
  path: Path | null;
}

export function cloneProgram(p: Program): Program {
  return structuredClone(p);
}

/** The series containing the element at path, and the element's index in it. */
export function locate(rung: Rung, path: Path): { series: Series; index: number } {
  let series = rung.logic;
  for (let i = 0; i < path.length - 1; i += 2) {
    const el = series.items[path[i]];
    if (!el || el.kind !== 'parallel') throw new Error(`Bad path ${path.join('.')}`);
    series = el.branches[path[i + 1]];
    if (!series) throw new Error(`Bad path ${path.join('.')}`);
  }
  const index = path[path.length - 1];
  if (index < 0 || index >= series.items.length) throw new Error(`Bad path ${path.join('.')}`);
  return { series, index };
}

export function getElement(rung: Rung, path: Path): Element {
  const { series, index } = locate(rung, path);
  return series.items[index];
}

export function tryGetElement(rung: Rung | undefined, path: Path | null): Element | null {
  if (!rung || !path) return null;
  try {
    return getElement(rung, path);
  } catch {
    return null;
  }
}

/** Path of the nearest parallel that contains (or is) the element at path. */
export function enclosingParallel(rung: Rung, path: Path): Path | null {
  if (getElement(rung, path).kind === 'parallel') return path;
  return path.length >= 3 ? path.slice(0, -2) : null;
}

export function isCondition(e: Element): boolean {
  return e.kind === 'contact' || e.kind === 'compare';
}

/**
 * Insert an instruction next to the selection and return its path.
 *
 * - Rung selected: conditions go before the first output on the rung, outputs at the end.
 * - Element selected: goes after it, except a condition added next to an output
 *   goes before it, since conditions belong on the left.
 */
export function insert(rung: Rung, path: Path | null, el: Instruction): Path {
  if (!path) {
    const items = rung.logic.items;
    let at = items.length;
    if (isCondition(el)) {
      const firstOutput = items.findIndex((i) => i.kind !== 'parallel' && !isCondition(i));
      if (firstOutput !== -1) at = firstOutput;
    }
    items.splice(at, 0, el);
    return [at];
  }
  const { series, index } = locate(rung, path);
  const target = series.items[index];
  const before = isCondition(el) && target.kind !== 'parallel' && !isCondition(target);
  const at = before ? index : index + 1;
  series.items.splice(at, 0, el);
  return [...path.slice(0, -1), at];
}

/** Remove the element at path, tidying empty branches. Returns a sensible new selection path. */
export function remove(rung: Rung, path: Path): Path | null {
  const { series, index } = locate(rung, path);
  series.items.splice(index, 1);
  if (series.items.length > 0) {
    return [...path.slice(0, -1), Math.min(index, series.items.length - 1)];
  }
  if (path.length === 1) return null; // rung is now empty
  // The branch is empty: drop it from its parallel.
  const parPath = path.slice(0, -2);
  const branchIdx = path[path.length - 2];
  const par = getElement(rung, parPath) as Parallel;
  par.branches.splice(branchIdx, 1);
  if (par.branches.length === 1) {
    // A parallel with one path is just a series: splice its items into the parent.
    const { series: parent, index: pi } = locate(rung, parPath);
    parent.items.splice(pi, 1, ...par.branches[0].items);
    return [...parPath.slice(0, -1), pi];
  }
  return parPath;
}

/** Put a new branch around the element at path, with el on the new path. Returns el's path. */
export function wrapInBranch(rung: Rung, path: Path, el: Instruction): Path {
  const { series, index } = locate(rung, path);
  const existing = series.items[index];
  const par: Parallel = {
    kind: 'parallel',
    branches: [
      { kind: 'series', items: [existing] },
      { kind: 'series', items: [el] },
    ],
  };
  series.items[index] = par;
  return [...path, 1, 0];
}

/** Add another path to the parallel at parPath. Returns el's path. */
export function addPath(rung: Rung, parPath: Path, el: Instruction): Path {
  const par = getElement(rung, parPath);
  if (par.kind !== 'parallel') throw new Error('Not a branch');
  par.branches.push({ kind: 'series', items: [el] });
  return [...parPath, par.branches.length - 1, 0];
}

/** Swap the element with its neighbour in the same series. Returns its new path. */
export function move(rung: Rung, path: Path, dir: -1 | 1): Path {
  const { series, index } = locate(rung, path);
  const to = index + dir;
  if (to < 0 || to >= series.items.length) return path;
  [series.items[index], series.items[to]] = [series.items[to], series.items[index]];
  return [...path.slice(0, -1), to];
}

function allTags(p: Program): Set<string> {
  const s = new Set<string>();
  for (const r of p.rungs) {
    for (const i of instructions(r.logic)) {
      if ('tag' in i) s.add(i.tag.split('.')[0]);
      if (i.kind === 'compare') {
        for (const o of [i.a, i.b]) if ('tag' in o) s.add(o.tag.split('.')[0]);
      }
    }
  }
  return s;
}

export function nextName(p: Program, prefix: string): string {
  const used = allTags(p);
  for (let n = 1; ; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
}

/** A new instruction with sensible defaults for the program it is going into. */
export function newInstruction(op: Opcode, p: Program): Instruction {
  switch (op) {
    case 'XIC':
    case 'XIO':
      return { kind: 'contact', op, tag: nextName(p, 'Input') };
    case 'ONS':
      return { kind: 'contact', op, tag: nextName(p, 'OneShot') };
    case 'OTE':
    case 'OTL':
    case 'OTU':
      return { kind: 'coil', op, tag: nextName(p, 'Output') };
    case 'TON':
    case 'TOF':
    case 'RTO':
      return { kind: 'timer', op, tag: nextName(p, 'T'), preset: 2000 };
    case 'CTU':
    case 'CTD':
      return { kind: 'counter', op, tag: nextName(p, 'C'), preset: 5 };
    case 'RES':
      return { kind: 'reset', op, tag: [...allTags(p)].find((t) => /^[TC]\d+$/.test(t)) ?? 'T1' };
    default:
      return { kind: 'compare', op, a: { tag: 'T1.ACC' }, b: { value: 1000 } };
  }
}

export function emptyRung(): Rung {
  return { logic: { kind: 'series', items: [] } };
}
