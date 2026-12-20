/**
 * Grid layout for rungs. Units are cells: an instruction is 1 x 1, a series
 * places its items side by side, and a parallel stacks its branches with a
 * small margin on each side for the vertical branch lines.
 */
import type { Element, Series } from '../engine';
import type { Path } from './model';

export const BRANCH_MARGIN = 0.25;

export interface Size {
  w: number;
  h: number;
}

export interface Placed {
  el: Element;
  path: Path;
  x: number;
  y: number;
  w: number;
  h: number;
  /** For a parallel: where each branch sits and how wide its contents are. */
  branches?: { y: number; x: number; contentW: number; series: Series }[];
}

export function sizeOf(e: Element | Series): Size {
  let s: Size;
  if (e.kind === 'series') {
    s = e.items.reduce<Size>((acc, i) => {
      const c = sizeOf(i);
      return { w: acc.w + c.w, h: Math.max(acc.h, c.h) };
    }, { w: 0, h: 1 });
  } else if (e.kind === 'parallel') {
    const bs = e.branches.map(sizeOf);
    s = {
      w: Math.max(...bs.map((b) => b.w)) + 2 * BRANCH_MARGIN,
      h: bs.reduce((a, b) => a + b.h, 0),
    };
  } else {
    s = { w: 1, h: 1 };
  }
  return s;
}

/** Place every element of a series, starting at (x, y). Returns placements in drawing order. */
export function layoutSeries(s: Series, x: number, y: number, basePath: Path = []): Placed[] {
  const out: Placed[] = [];
  let cx = x;
  s.items.forEach((el, i) => {
    const path = [...basePath, i];
    const sz = sizeOf(el);
    if (el.kind === 'parallel') {
      let by = y;
      const branches = el.branches.map((b, bi) => {
        const bx = cx + BRANCH_MARGIN;
        out.push(...layoutSeries(b, bx, by, [...path, bi]));
        const placed = { y: by, x: bx, contentW: sizeOf(b).w, series: b };
        by += sizeOf(b).h;
        return placed;
      });
      out.push({ el, path, x: cx, y, w: sz.w, h: sz.h, branches });
    } else if (el.kind !== 'series') {
      out.push({ el, path, x: cx, y, w: 1, h: 1 });
    }
    cx += sz.w;
  });
  return out;
}
