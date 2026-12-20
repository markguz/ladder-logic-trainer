/**
 * PLC-style scan cycle.
 *
 * Each scan walks the rungs top to bottom, left to right. Writes take effect
 * immediately, so a later rung sees what an earlier rung wrote in the same
 * scan, just as on a real PLC. Every instruction is evaluated every scan, even
 * when no power reaches it, because that is what turns coils off and resets
 * timers.
 *
 * Timer and counter behaviour follows the Allen-Bradley conventions:
 *   TON  EN = rung in; TT while timing; DN once ACC reaches PRE; false rung resets.
 *   TOF  DN true while rung is true, stays true for PRE ms after it goes false.
 *   RTO  like TON but keeps ACC when the rung goes false; clear it with RES.
 *   CTU  ACC + 1 on each false-to-true transition; DN when ACC >= PRE.
 *   CTD  ACC - 1 on each false-to-true transition; DN when ACC >= PRE.
 */
import type {
  Element,
  Instruction,
  Operand,
  Program,
  Series,
  TagValue,
} from './types';

/** Power state recorded for one element during a scan, for drawing power flow. */
export interface PowerState {
  powerIn: boolean;
  powerOut: boolean;
}

export type Trace = Map<Element, PowerState>;

export const DEFAULT_SCAN_MS = 10;

export class Simulator {
  private tags = new Map<string, TagValue>();
  private _trace: Trace = new Map();
  private _time = 0;
  private _scans = 0;

  program: Program;

  constructor(program: Program) {
    this.program = program;
  }

  /** Clear all tags and timers, as if the PLC was power-cycled. */
  reset(): void {
    this.tags.clear();
    this._trace = new Map();
    this._time = 0;
    this._scans = 0;
  }

  /** Simulated milliseconds elapsed since the last reset. */
  get time(): number {
    return this._time;
  }

  get scanCount(): number {
    return this._scans;
  }

  /** Power flow recorded during the most recent scan. */
  get trace(): Trace {
    return this._trace;
  }

  getBool(tag: string): boolean {
    const v = this.tags.get(tag);
    return typeof v === 'number' ? v !== 0 : v === true;
  }

  getNumber(tag: string): number {
    const v = this.tags.get(tag);
    return typeof v === 'boolean' ? (v ? 1 : 0) : (v ?? 0);
  }

  get(tag: string): TagValue | undefined {
    return this.tags.get(tag);
  }

  set(tag: string, value: TagValue): void {
    this.tags.set(tag, value);
  }

  /** A copy of every tag that has been written, sorted by name. */
  snapshot(): Record<string, TagValue> {
    return Object.fromEntries([...this.tags.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }

  /** Run one scan, advancing timers by dtMs. */
  scan(dtMs: number = DEFAULT_SCAN_MS): void {
    this._time += dtMs;
    this._scans++;
    const trace: Trace = new Map();
    for (const rung of this.program.rungs) {
      this.evalSeries(rung.logic, true, dtMs, trace);
    }
    this._trace = trace;
  }

  /** Run as many scans as it takes to advance by ms (at least one). */
  run(ms: number, scanMs: number = DEFAULT_SCAN_MS): void {
    const n = Math.max(1, Math.ceil(ms / scanMs));
    for (let i = 0; i < n; i++) this.scan(scanMs);
  }

  private evalSeries(s: Series, power: boolean, dt: number, trace: Trace): boolean {
    const powerIn = power;
    for (const item of s.items) power = this.evalElement(item, power, dt, trace);
    trace.set(s, { powerIn, powerOut: power });
    return power;
  }

  private evalElement(e: Element, power: boolean, dt: number, trace: Trace): boolean {
    if (e.kind === 'series') return this.evalSeries(e, power, dt, trace);
    if (e.kind === 'parallel') {
      let out = false;
      for (const b of e.branches) out = this.evalSeries(b, power, dt, trace) || out;
      trace.set(e, { powerIn: power, powerOut: out });
      return out;
    }
    const out = this.execute(e, power, dt);
    trace.set(e, { powerIn: power, powerOut: out });
    return out;
  }

  private operand(o: Operand): number {
    return 'tag' in o ? this.getNumber(o.tag) : o.value;
  }

  private execute(i: Instruction, power: boolean, dt: number): boolean {
    switch (i.kind) {
      case 'contact':
        switch (i.op) {
          case 'XIC':
            return power && this.getBool(i.tag);
          case 'XIO':
            return power && !this.getBool(i.tag);
          case 'ONS': {
            const last = this.getBool(i.tag);
            this.set(i.tag, power);
            return power && !last;
          }
        }
        break;
      case 'coil':
        if (i.op === 'OTE') this.set(i.tag, power);
        else if (power) this.set(i.tag, i.op === 'OTL');
        return power;
      case 'timer':
        this.timer(i.op, i.tag, i.preset, power, dt);
        return power;
      case 'counter':
        this.counter(i.op, i.tag, i.preset, power);
        return power;
      case 'reset':
        if (power) {
          for (const m of ['ACC', 'DN', 'TT', 'EN']) {
            const key = `${i.tag}.${m}`;
            if (this.tags.has(key)) this.set(key, m === 'ACC' ? 0 : false);
          }
        }
        return power;
      case 'compare': {
        const a = this.operand(i.a);
        const b = this.operand(i.b);
        let ok: boolean;
        switch (i.op) {
          case 'EQU': ok = a === b; break;
          case 'NEQ': ok = a !== b; break;
          case 'GRT': ok = a > b; break;
          case 'GEQ': ok = a >= b; break;
          case 'LES': ok = a < b; break;
          case 'LEQ': ok = a <= b; break;
        }
        return power && ok;
      }
    }
    return power;
  }

  private timer(op: 'TON' | 'TOF' | 'RTO', t: string, pre: number, power: boolean, dt: number) {
    const k = (m: string) => `${t}.${m}`;
    this.set(k('PRE'), pre);
    this.set(k('EN'), power);
    let acc = this.getNumber(k('ACC'));
    let dn = this.getBool(k('DN'));
    let tt = false;
    if (op === 'TOF') {
      if (power) {
        dn = true;
        acc = 0;
      } else if (dn) {
        acc = Math.min(pre, acc + dt);
        if (acc >= pre) dn = false;
        else tt = true;
      }
    } else if (power) {
      if (!dn) {
        acc = Math.min(pre, acc + dt);
        if (acc >= pre) dn = true;
        else tt = true;
      }
    } else if (op === 'TON') {
      acc = 0;
      dn = false;
    }
    this.set(k('ACC'), acc);
    this.set(k('DN'), dn);
    this.set(k('TT'), tt);
  }

  private counter(op: 'CTU' | 'CTD', c: string, pre: number, power: boolean) {
    const k = (m: string) => `${c}.${m}`;
    const edgeBit = op === 'CTU' ? k('CU') : k('CD');
    let acc = this.getNumber(k('ACC'));
    if (power && !this.getBool(edgeBit)) acc += op === 'CTU' ? 1 : -1;
    this.set(edgeBit, power);
    this.set(k('PRE'), pre);
    this.set(k('ACC'), acc);
    this.set(k('DN'), acc >= pre);
  }
}
