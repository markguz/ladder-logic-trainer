/**
 * Draws a program as an SVG ladder diagram, coloured by the simulator's last scan.
 */
import type { Element, Instruction, Operand, Program } from '../engine';
import type { Simulator } from '../engine';
import { namedColour } from './lamps';
import { layoutSeries, sizeOf, type Placed } from './layout';
import type { Path, Selection } from './model';

export const CW = 124; // cell width
export const RH = 92; // row height
const RAIL_L = 44;
const X0 = RAIL_L + 18;
const RUNG_GAP = 14;
const COMMENT_H = 20;
const BOX_W = 100;
const BOX_H = 64;

const NS = 'http://www.w3.org/2000/svg';

type Attrs = Record<string, string | number>;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, text?: string): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

export function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s`;
  return `${Math.round(ms)}ms`;
}

export interface RenderOptions {
  program: Program;
  sim: Simulator;
  selection: Selection | null;
  onSelect?: (sel: Selection) => void;
  /** Tags that are inputs: clicking a contact for one of these operates it. */
  isInput?: (tag: string) => boolean;
  onPressInput?: (tag: string) => void;
}

/** The diagram, plus a function that refreshes colours and values from the simulator without rebuilding it. */
export interface RenderedLadder {
  svg: SVGSVGElement;
  update: () => void;
}

/** Live state the drawing functions read while updating. */
interface Ctx {
  sim: Simulator;
  live: () => boolean;
  powered: Powered;
  /** Register something to refresh on every update. */
  onUpdate: (fn: () => void) => void;
}

/** Keep an element's class in step with live state. */
function liveClass(ctx: Ctx, e: SVGElement, base: string, on: () => boolean) {
  ctx.onUpdate(() => e.setAttribute('class', on() ? `${base} on` : base));
}

function liveText(ctx: Ctx, e: SVGElement, text: () => string) {
  ctx.onUpdate(() => {
    const t = text();
    if (e.textContent !== t) e.textContent = t;
  });
}

const samePath = (a: Path | null, b: Path | null) =>
  a !== null && b !== null && a.length === b.length && a.every((v, i) => v === b[i]);

export function renderLadder(opts: RenderOptions): RenderedLadder {
  const { program, sim, selection, onSelect, isInput, onPressInput } = opts;
  const updaters: (() => void)[] = [];
  const live = () => sim.scanCount > 0;
  const powered: Powered = (e, side) => {
    const t = sim.trace.get(e as Element);
    return t ? (side === 'in' ? t.powerIn : t.powerOut) : false;
  };
  const ctx: Ctx = { sim, live, powered, onUpdate: (fn) => updaters.push(fn) };
  const wire = (attrs: Attrs, on: () => boolean, extra = '') => {
    const l = svg('line', attrs);
    liveClass(ctx, l, `wire${extra}`, on);
    return l;
  };

  const maxW = Math.max(4, ...program.rungs.map((r) => sizeOf(r.logic).w));
  const railR = X0 + maxW * CW + 18;
  const width = railR + 20;
  const root = svg('svg', { class: 'ladder' });

  let top = 10;
  program.rungs.forEach((rung, ri) => {
    const g = svg('g', { class: 'rung' });
    const h = sizeOf(rung.logic).h;
    const commentH = rung.comment ? COMMENT_H : 0;
    const rungH = h * RH + commentH;
    const rowY = (row: number) => top + commentH + row * RH + RH / 2 + 8;
    const colX = (col: number) => X0 + col * CW;
    const rungSelected = selection?.rung === ri && selection.path === null;

    const bg = svg('rect', {
      x: RAIL_L,
      y: top,
      width: railR - RAIL_L,
      height: rungH,
      class: rungSelected ? 'rung-bg selected' : 'rung-bg',
    });
    bg.addEventListener('pointerdown', () => onSelect?.({ rung: ri, path: null }));
    g.append(bg);
    g.append(svg('text', { x: RAIL_L - 10, y: rowY(0) + 4, class: 'rung-num' }, String(ri + 1)));
    if (rung.comment) {
      g.append(svg('text', { x: X0, y: top + 14, class: 'rung-comment' }, rung.comment.split('\n')[0]));
    }

    const y0 = rowY(0);
    const rungW = sizeOf(rung.logic).w;
    g.append(wire({ x1: RAIL_L, y1: y0, x2: X0, y2: y0 }, live));
    g.append(wire({ x1: colX(rungW), y1: y0, x2: railR, y2: y0 }, () => powered(rung.logic, 'out'), rungW === 0 ? ' empty' : ''));
    if (rungW === 0) {
      g.append(svg('text', { x: X0 + 12, y: y0 - 10, class: 'hint' }, 'Empty rung: pick an instruction from the palette'));
    }

    for (const p of layoutSeries(rung.logic, 0, 0)) {
      const selected = selection?.rung === ri && samePath(selection.path, p.path);
      const el = p.el;
      const inputTag = el.kind === 'contact' && el.op !== 'ONS' && isInput?.(el.tag) ? el.tag : null;
      const select = (ev: Event) => {
        ev.stopPropagation();
        if (inputTag) {
          ev.preventDefault();
          onPressInput?.(inputTag);
        }
        onSelect?.({ rung: ri, path: p.path });
      };
      if (p.el.kind === 'parallel') {
        g.append(drawParallel(ctx, p, colX, rowY, wire, selected, select));
      } else if (p.el.kind !== 'series') {
        const ig = drawInstruction(ctx, p, p.el, colX, rowY, wire, selected, select);
        if (inputTag) {
          ig.classList.add('pressable');
          ig.append(svg('title', {}, `Click to operate ${inputTag}`));
        }
        g.append(ig);
      }
    }
    root.append(g);
    top += rungH + RUNG_GAP;
  });

  const height = top + 10;
  const leftRail = svg('line', { x1: RAIL_L, y1: 4, x2: RAIL_L, y2: height - 4 });
  liveClass(ctx, leftRail, 'rail', live);
  root.prepend(leftRail, svg('line', { x1: railR, y1: 4, x2: railR, y2: height - 4, class: 'rail' }));
  root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  const update = () => updaters.forEach((f) => f());
  update();
  return { svg: root, update };
}

type Powered = (e: object, side: 'in' | 'out') => boolean;
type Wire = (attrs: Attrs, on: () => boolean, extra?: string) => SVGLineElement;

function drawParallel(
  ctx: Ctx,
  p: Placed,
  colX: (c: number) => number,
  rowY: (r: number) => number,
  wire: Wire,
  selected: boolean,
  select: (ev: Event) => void,
): SVGGElement {
  const g = svg('g', { class: selected ? 'parallel selected' : 'parallel' });
  const xl = colX(p.x);
  const xr = colX(p.x + p.w);
  const branches = p.branches!;
  const yFirst = rowY(branches[0].y);
  const yLast = rowY(branches[branches.length - 1].y);
  const inOn = () => ctx.powered(p.el, 'in');
  g.append(wire({ x1: xl, y1: yFirst, x2: xl, y2: yLast }, inOn));
  g.append(wire({ x1: xr, y1: yFirst, x2: xr, y2: yLast }, () => ctx.powered(p.el, 'out')));
  for (const b of branches) {
    const y = rowY(b.y);
    g.append(wire({ x1: xl, y1: y, x2: colX(b.x), y2: y }, inOn));
    g.append(wire({ x1: colX(b.x + b.contentW), y1: y, x2: xr, y2: y }, () => ctx.powered(b.series, 'out')));
  }
  for (const x of [xl, xr]) {
    const hit = svg('rect', { x: x - 8, y: yFirst - 8, width: 16, height: yLast - yFirst + 16, class: 'hit branch-hit' });
    hit.addEventListener('pointerdown', select);
    g.append(hit);
  }
  if (selected) {
    g.append(svg('rect', { x: xl - 6, y: yFirst - RH / 2 + 4, width: xr - xl + 12, height: yLast - yFirst + RH - 8, class: 'sel-box', rx: 6 }));
  }
  return g;
}

const SYMBOL = { EQU: '=', NEQ: '≠', GRT: '>', GEQ: '≥', LES: '<', LEQ: '≤' } as const;

function operandText(o: Operand, sim: Simulator, live: boolean): string {
  if ('value' in o) return String(o.value);
  return live ? `${o.tag}=${sim.getNumber(o.tag)}` : o.tag;
}

function drawInstruction(
  ctx: Ctx,
  p: Placed,
  i: Instruction,
  colX: (c: number) => number,
  rowY: (r: number) => number,
  wire: Wire,
  selected: boolean,
  select: (ev: Event) => void,
): SVGGElement {
  const { sim } = ctx;
  const g = svg('g', { class: `instr ${i.kind}` });
  const left = colX(p.x);
  const right = colX(p.x + 1);
  const cx = (left + right) / 2;
  const cy = rowY(p.y);
  const pin = () => ctx.powered(i, 'in');
  const pout = () => ctx.powered(i, 'out');
  const isBox = i.kind !== 'contact' && i.kind !== 'coil' ? true : i.op === 'ONS';
  const half = isBox ? BOX_W / 2 : 14;

  g.append(wire({ x1: left, y1: cy, x2: cx - half, y2: cy }, pin));
  g.append(wire({ x1: cx + half, y1: cy, x2: right, y2: cy }, pout));
  const sym = (e: SVGElement, on: () => boolean) => {
    liveClass(ctx, e, 'sym', on);
    g.append(e);
  };
  const fill = (e: SVGElement, on: () => boolean) => {
    ctx.onUpdate(() => e.setAttribute('visibility', on() ? 'visible' : 'hidden'));
    g.append(e);
  };

  if (i.kind === 'contact' && i.op !== 'ONS') {
    const on = () => ctx.live() && sim.getBool(i.tag) === (i.op === 'XIC');
    fill(svg('rect', { x: cx - 12, y: cy - 14, width: 24, height: 28, class: 'sym-fill' }), on);
    sym(svg('line', { x1: cx - 12, y1: cy - 15, x2: cx - 12, y2: cy + 15 }), on);
    sym(svg('line', { x1: cx + 12, y1: cy - 15, x2: cx + 12, y2: cy + 15 }), on);
    g.append(wire({ x1: cx - 14, y1: cy, x2: cx - 12, y2: cy }, pin));
    g.append(wire({ x1: cx + 12, y1: cy, x2: cx + 14, y2: cy }, pout));
    if (i.op === 'XIO') sym(svg('line', { x1: cx - 10, y1: cy + 13, x2: cx + 10, y2: cy - 13 }), on);
    g.append(svg('text', { x: cx, y: cy - 24, class: 'tag' }, i.tag));
  } else if (i.kind === 'coil') {
    const on = () => ctx.live() && sim.getBool(i.tag);
    const colour = namedColour(i.tag);
    const bulb = svg('circle', { cx, cy, r: 13, class: 'sym-fill' });
    if (colour) bulb.style.fill = colour;
    fill(bulb, on);
    sym(svg('path', { d: `M ${cx - 6} ${cy - 15} A 18 18 0 0 0 ${cx - 6} ${cy + 15}` }), on);
    sym(svg('path', { d: `M ${cx + 6} ${cy - 15} A 18 18 0 0 1 ${cx + 6} ${cy + 15}` }), on);
    g.append(wire({ x1: cx - 14, y1: cy, x2: cx - 11, y2: cy }, pin));
    g.append(wire({ x1: cx + 11, y1: cy, x2: cx + 14, y2: cy }, pout));
    if (i.op !== 'OTE') g.append(svg('text', { x: cx, y: cy + 4, class: 'coil-letter' }, i.op === 'OTL' ? 'L' : 'U'));
    g.append(svg('text', { x: cx, y: cy - 24, class: 'tag' }, i.tag));
  } else {
    const lines = () => boxLines(i, sim, ctx.live());
    const first = lines();
    const bx = cx - BOX_W / 2;
    const by = cy - BOX_H / 2;
    const rect = svg('rect', { x: bx, y: by, width: BOX_W, height: BOX_H, rx: 4 });
    liveClass(ctx, rect, 'box', pin);
    g.append(rect);
    g.append(svg('text', { x: cx, y: by + 14, class: 'box-title' }, first.title));
    first.rows.forEach((_, n) => {
      const t = svg('text', { x: bx + 6, y: by + 29 + n * 12, class: 'box-row' });
      liveText(ctx, t, () => lines().rows[n]);
      g.append(t);
    });
    (first.bits ?? []).forEach(([name], n) => {
      const t = svg('text', { x: bx + BOX_W + 3, y: by + 12 + n * 13 }, name);
      liveClass(ctx, t, 'bit', () => lines().bits![n][1]);
      g.append(t);
    });
  }

  const hit = svg('rect', { x: left + 2, y: cy - RH / 2 + 4, width: CW - 4, height: RH - 8, class: 'hit', rx: 6 });
  hit.addEventListener('pointerdown', select);
  g.append(hit);
  if (selected) g.append(svg('rect', { x: left + 2, y: cy - RH / 2 + 4, width: CW - 4, height: RH - 8, class: 'sel-box', rx: 6 }));
  return g;
}

function boxLines(i: Instruction, sim: Simulator, live: boolean): { title: string; rows: string[]; bits?: [string, boolean][] } {
  switch (i.kind) {
    case 'timer': {
      const bit = (m: string): [string, boolean] => [m, live && sim.getBool(`${i.tag}.${m}`)];
      return {
        title: `${i.op} ${i.tag}`,
        rows: [`PRE ${formatMs(i.preset)}`, `ACC ${formatMs(live ? sim.getNumber(`${i.tag}.ACC`) : 0)}`],
        bits: [bit('EN'), bit('TT'), bit('DN')],
      };
    }
    case 'counter': {
      const bit = (m: string): [string, boolean] => [m, live && sim.getBool(`${i.tag}.${m}`)];
      return {
        title: `${i.op} ${i.tag}`,
        rows: [`PRE ${i.preset}`, `ACC ${live ? sim.getNumber(`${i.tag}.ACC`) : 0}`],
        bits: [bit(i.op === 'CTU' ? 'CU' : 'CD'), bit('DN')],
      };
    }
    case 'reset':
      return { title: 'RES', rows: [i.tag] };
    case 'compare':
      return { title: `${i.op}  A ${SYMBOL[i.op]} B`, rows: [operandText(i.a, sim, live), operandText(i.b, sim, live)] };
    case 'contact':
      return { title: 'ONS', rows: [i.tag] };
    case 'coil':
      return { title: i.op, rows: [i.tag] };
  }
}
