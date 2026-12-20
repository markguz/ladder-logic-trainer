/**
 * A compact text form for ladder programs, modelled on Logix "neutral text".
 *
 *   XIC(Start)[XIC(Run),XIC(Motor)]XIO(Stop)OTE(Motor);
 *
 * - Instructions are written OP(args) and placed in series by writing them in order.
 * - [a,b,c] is a parallel branch: each comma-separated part is its own series.
 * - A rung ends with ';' (a trailing ';' on the last rung is optional).
 * - Timer and counter presets: TON(T1,2000), TON(T1,2s), TON(T1,500ms), CTU(C1,5).
 * - Comparison operands are tags or numbers: GEQ(C1.ACC,3).
 * - A line starting with // is a comment attached to the next rung.
 *
 * This is used to author lessons and tests compactly; the editor works on the
 * same Program model.
 */
import type {
  CompareOp,
  Element,
  Instruction,
  Opcode,
  Operand,
  Program,
  Rung,
  Series,
} from './types';

export class LadderSyntaxError extends Error {
  readonly position: number;
  constructor(message: string, position: number) {
    super(`${message} (at character ${position + 1})`);
    this.name = 'LadderSyntaxError';
    this.position = position;
  }
}

const TAG_RE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/;
const COMPARE_OPS: readonly CompareOp[] = ['EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ'];
const ALL_OPS: readonly Opcode[] = [
  'XIC', 'XIO', 'ONS', 'OTE', 'OTL', 'OTU', 'TON', 'TOF', 'RTO', 'CTU', 'CTD', 'RES',
  ...COMPARE_OPS,
];

export function isValidTagName(name: string): boolean {
  return TAG_RE.test(name);
}

class Parser {
  private pos = 0;
  private readonly src: string;
  constructor(src: string) {
    this.src = src;
  }

  parseProgram(): Program {
    const rungs: Rung[] = [];
    let pendingComment: string[] = [];
    for (;;) {
      this.skipSpace();
      if (this.eof()) break;
      if (this.src.startsWith('//', this.pos)) {
        const end = this.src.indexOf('\n', this.pos);
        const stop = end === -1 ? this.src.length : end;
        pendingComment.push(this.src.slice(this.pos + 2, stop).trim());
        this.pos = stop;
        continue;
      }
      const start = this.pos;
      const logic = this.parseSeries();
      this.skipSpace();
      if (this.peek() === ';') this.pos++;
      else if (!this.eof()) this.fail(`Unexpected '${this.peek()}'`);
      if (logic.items.length === 0) this.fail('Empty rung', start);
      const rung: Rung = { logic };
      if (pendingComment.length) rung.comment = pendingComment.join('\n');
      pendingComment = [];
      rungs.push(rung);
    }
    return { rungs };
  }

  private parseSeries(): Series {
    const items: Element[] = [];
    for (;;) {
      this.skipSpace();
      const c = this.peek();
      if (c === undefined || c === ';' || c === ',' || c === ']') break;
      if (c === '[') {
        items.push(this.parseParallel());
      } else {
        items.push(this.parseInstruction());
      }
    }
    return { kind: 'series', items };
  }

  private parseParallel(): Element {
    const open = this.pos;
    this.expect('[');
    const branches: Series[] = [];
    for (;;) {
      const branchStart = this.pos;
      const s = this.parseSeries();
      if (s.items.length === 0) this.fail('Empty branch', branchStart);
      branches.push(s);
      this.skipSpace();
      if (this.peek() === ',') {
        this.pos++;
        continue;
      }
      if (this.peek() === ']') {
        this.pos++;
        break;
      }
      this.fail("Expected ',' or ']' to continue or close the branch", open);
    }
    if (branches.length < 2) this.fail('A branch needs at least two paths', open);
    return { kind: 'parallel', branches };
  }

  private parseInstruction(): Instruction {
    const start = this.pos;
    const m = /^[A-Za-z]+/.exec(this.src.slice(this.pos));
    if (!m) this.fail(`Unexpected '${this.peek()}'`);
    const op = m![0].toUpperCase() as Opcode;
    if (!ALL_OPS.includes(op)) this.fail(`Unknown instruction '${m![0]}'`, start);
    this.pos += m![0].length;
    this.skipSpace();
    this.expect('(');
    const args = this.parseArgs();
    const need = (n: number) => {
      if (args.length !== n) {
        this.fail(`${op} takes ${n} argument${n === 1 ? '' : 's'}, got ${args.length}`, start);
      }
    };
    const tagArg = (i: number) => {
      const a = args[i];
      if (!isValidTagName(a)) this.fail(`'${a}' is not a valid tag name`, start);
      return a;
    };
    switch (op) {
      case 'XIC':
      case 'XIO':
      case 'ONS':
        need(1);
        return { kind: 'contact', op, tag: tagArg(0) };
      case 'OTE':
      case 'OTL':
      case 'OTU':
        need(1);
        return { kind: 'coil', op, tag: tagArg(0) };
      case 'RES':
        need(1);
        return { kind: 'reset', op, tag: tagArg(0) };
      case 'TON':
      case 'TOF':
      case 'RTO':
        need(2);
        return { kind: 'timer', op, tag: this.baseTag(tagArg(0), start), preset: this.duration(args[1], start) };
      case 'CTU':
      case 'CTD':
        need(2);
        return { kind: 'counter', op, tag: this.baseTag(tagArg(0), start), preset: this.integer(args[1], start) };
      default:
        need(2);
        return { kind: 'compare', op, a: this.operand(args[0], start), b: this.operand(args[1], start) };
    }
  }

  private parseArgs(): string[] {
    const close = this.src.indexOf(')', this.pos);
    if (close === -1) this.fail("Missing ')'");
    const raw = this.src.slice(this.pos, close);
    this.pos = close + 1;
    if (raw.trim() === '') return [];
    return raw.split(',').map((s) => s.trim());
  }

  private baseTag(name: string, at: number): string {
    if (name.includes('.')) this.fail(`Timer and counter names cannot contain '.': '${name}'`, at);
    return name;
  }

  private duration(s: string, at: number): number {
    const m = /^(\d+(?:\.\d+)?)\s*(ms|s)?$/i.exec(s);
    if (!m) this.fail(`'${s}' is not a valid time (use e.g. 500, 500ms or 2s)`, at);
    const n = parseFloat(m![1]);
    return Math.round(m![2]?.toLowerCase() === 's' ? n * 1000 : n);
  }

  private integer(s: string, at: number): number {
    if (!/^-?\d+$/.test(s)) this.fail(`'${s}' is not a whole number`, at);
    return parseInt(s, 10);
  }

  private operand(s: string, at: number): Operand {
    if (/^-?\d+(\.\d+)?$/.test(s)) return { value: parseFloat(s) };
    if (isValidTagName(s)) return { tag: s };
    this.fail(`'${s}' is not a tag or a number`, at);
  }

  private skipSpace() {
    while (!this.eof() && /\s/.test(this.src[this.pos])) this.pos++;
  }
  private peek(): string | undefined {
    return this.src[this.pos];
  }
  private eof() {
    return this.pos >= this.src.length;
  }
  private expect(c: string) {
    if (this.peek() !== c) this.fail(`Expected '${c}'`);
    this.pos++;
  }
  private fail(msg: string, at = this.pos): never {
    throw new LadderSyntaxError(msg, at);
  }
}

/** Parse program text into a Program. Throws LadderSyntaxError on bad input. */
export function parseProgram(src: string): Program {
  return new Parser(src).parseProgram();
}

/** Parse a single rung (no trailing ';' needed). */
export function parseRung(src: string): Rung {
  const p = parseProgram(src);
  if (p.rungs.length !== 1) throw new LadderSyntaxError('Expected exactly one rung', 0);
  return p.rungs[0];
}

function formatOperand(o: Operand): string {
  return 'tag' in o ? o.tag : String(o.value);
}

export function formatInstruction(i: Instruction): string {
  switch (i.kind) {
    case 'contact':
    case 'coil':
    case 'reset':
      return `${i.op}(${i.tag})`;
    case 'timer':
    case 'counter':
      return `${i.op}(${i.tag},${i.preset})`;
    case 'compare':
      return `${i.op}(${formatOperand(i.a)},${formatOperand(i.b)})`;
  }
}

export function formatSeries(s: Series): string {
  return s.items
    .map((e) =>
      e.kind === 'parallel'
        ? `[${e.branches.map(formatSeries).join(',')}]`
        : e.kind === 'series'
          ? formatSeries(e)
          : formatInstruction(e),
    )
    .join('');
}

/** Turn a Program back into text. parseProgram(formatProgram(p)) round-trips. */
export function formatProgram(p: Program): string {
  return p.rungs
    .map((r) => {
      const comment = r.comment ? r.comment.split('\n').map((l) => `// ${l}\n`).join('') : '';
      return `${comment}${formatSeries(r.logic)};`;
    })
    .join('\n');
}
