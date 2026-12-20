/**
 * Static checks on a program: which tags it uses, and common beginner mistakes.
 */
import type { Element, Instruction, Program, Series } from './types';

export const TIMER_MEMBERS = ['EN', 'TT', 'DN', 'PRE', 'ACC'] as const;
export const COUNTER_MEMBERS = ['CU', 'CD', 'DN', 'PRE', 'ACC'] as const;

export interface TagUsage {
  /** Bits examined by contacts but never written by the program: likely field inputs. */
  inputs: string[];
  /** Bits written by coils. */
  outputs: string[];
  timers: string[];
  counters: string[];
}

export interface Diagnostic {
  severity: 'error' | 'warning';
  rung: number;
  message: string;
}

export function* instructions(e: Element | Series): Generator<Instruction> {
  if (e.kind === 'series') for (const i of e.items) yield* instructions(i);
  else if (e.kind === 'parallel') for (const b of e.branches) yield* instructions(b);
  else yield e;
}

function readTags(i: Instruction): string[] {
  switch (i.kind) {
    case 'contact':
      return i.op === 'ONS' ? [] : [i.tag];
    case 'compare':
      return [i.a, i.b].flatMap((o) => ('tag' in o ? [o.tag] : []));
    default:
      return [];
  }
}

export function tagUsage(p: Program): TagUsage {
  const read = new Set<string>();
  const written = new Set<string>();
  const timers = new Set<string>();
  const counters = new Set<string>();
  const oneShots = new Set<string>();
  for (const r of p.rungs) {
    for (const i of instructions(r.logic)) {
      readTags(i).forEach((t) => read.add(t));
      if (i.kind === 'coil') written.add(i.tag);
      if (i.kind === 'contact' && i.op === 'ONS') oneShots.add(i.tag);
      if (i.kind === 'timer') timers.add(i.tag);
      if (i.kind === 'counter') counters.add(i.tag);
    }
  }
  const isMember = (t: string) => t.includes('.');
  const sorted = (s: Iterable<string>) => [...s].sort();
  return {
    inputs: sorted([...read].filter((t) => !written.has(t) && !oneShots.has(t) && !isMember(t))),
    outputs: sorted(written),
    timers: sorted(timers),
    counters: sorted(counters),
  };
}

/** Find mistakes that will make a program misbehave or that a learner should know about. */
export function diagnose(p: Program): Diagnostic[] {
  const out: Diagnostic[] = [];
  const usage = tagUsage(p);
  const timers = new Set(usage.timers);
  const counters = new Set(usage.counters);
  const oteRungs = new Map<string, number[]>();

  p.rungs.forEach((r, n) => {
    const instrs = [...instructions(r.logic)];
    if (!instrs.some((i) => i.kind !== 'contact' && i.kind !== 'compare')) {
      out.push({ severity: 'warning', rung: n, message: 'This rung has no output instruction, so it does nothing. Add one such as OTE.' });
    }
    for (const i of instrs) {
      if (i.kind === 'coil' && i.op === 'OTE') {
        oteRungs.set(i.tag, [...(oteRungs.get(i.tag) ?? []), n]);
      }
      if ((i.kind === 'coil' || i.kind === 'contact') && !i.tag.includes('.') && (timers.has(i.tag) || counters.has(i.tag))) {
        out.push({ severity: 'error', rung: n, message: `'${i.tag}' is a ${timers.has(i.tag) ? 'timer' : 'counter'}; use a member such as ${i.tag}.DN.` });
      }
      for (const t of readTags(i)) {
        const [base, member] = t.split('.');
        if (!member) continue;
        if (timers.has(base) && !(TIMER_MEMBERS as readonly string[]).includes(member)) {
          out.push({ severity: 'error', rung: n, message: `Timers have no member '${member}'. Use one of ${TIMER_MEMBERS.join(', ')}.` });
        } else if (counters.has(base) && !(COUNTER_MEMBERS as readonly string[]).includes(member)) {
          out.push({ severity: 'error', rung: n, message: `Counters have no member '${member}'. Use one of ${COUNTER_MEMBERS.join(', ')}.` });
        } else if (!timers.has(base) && !counters.has(base)) {
          out.push({ severity: 'warning', rung: n, message: `'${t}' refers to '${base}', which is not a timer or counter in this program.` });
        }
      }
      if (i.kind === 'reset' && !timers.has(i.tag) && !counters.has(i.tag)) {
        out.push({ severity: 'warning', rung: n, message: `RES(${i.tag}) resets nothing: '${i.tag}' is not a timer or counter here.` });
      }
    }
  });

  for (const t of timers) {
    if (counters.has(t)) out.push({ severity: 'error', rung: 0, message: `'${t}' is used as both a timer and a counter.` });
  }
  for (const [tag, rungs] of oteRungs) {
    if (rungs.length > 1) {
      out.push({
        severity: 'warning',
        rung: rungs[1],
        message: `'${tag}' is driven by OTE on rungs ${rungs.map((r) => r + 1).join(' and ')}. Only the last one wins each scan (the "double coil" mistake).`,
      });
    }
  }
  return out;
}
