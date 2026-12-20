import { describe, expect, it } from 'vitest';
import { formatProgram, parseProgram, type Program } from '../engine';
import { BRANCH_MARGIN, layoutSeries, sizeOf } from './layout';
import {
  addPath,
  emptyRung,
  enclosingParallel,
  getElement,
  insert,
  move,
  newInstruction,
  remove,
  wrapInBranch,
} from './model';

const text = (p: Program) => formatProgram(p);
const prog = (src: string) => parseProgram(src);

describe('editing operations', () => {
  it('adds contacts before outputs and outputs at the end when the rung is selected', () => {
    const p = { rungs: [emptyRung()] };
    const r = p.rungs[0];
    insert(r, null, newInstruction('OTE', p));
    insert(r, null, newInstruction('XIC', p));
    insert(r, null, newInstruction('XIO', p));
    expect(text(p)).toBe('XIC(Input1)XIO(Input2)OTE(Output1);');
  });

  it('inserts after the selection, or before it when adding a contact next to an output', () => {
    const p = prog('XIC(A)OTE(Q);');
    const r = p.rungs[0];
    expect(insert(r, [0], { kind: 'contact', op: 'XIC', tag: 'B' })).toEqual([1]);
    expect(text(p)).toBe('XIC(A)XIC(B)OTE(Q);');
    expect(insert(r, [2], { kind: 'contact', op: 'XIO', tag: 'C' })).toEqual([2]);
    expect(text(p)).toBe('XIC(A)XIC(B)XIO(C)OTE(Q);');
    expect(insert(r, [3], { kind: 'coil', op: 'OTE', tag: 'R' })).toEqual([4]);
    expect(text(p)).toBe('XIC(A)XIC(B)XIO(C)OTE(Q)OTE(R);');
  });

  it('wraps an element in a branch and adds more paths', () => {
    const p = prog('XIC(Start)XIO(Stop)OTE(Motor);');
    const r = p.rungs[0];
    const np = wrapInBranch(r, [0], { kind: 'contact', op: 'XIC', tag: 'Motor' });
    expect(np).toEqual([0, 1, 0]);
    expect(text(p)).toBe('[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);');
    expect(enclosingParallel(r, np)).toEqual([0]);
    expect(addPath(r, [0], { kind: 'contact', op: 'XIC', tag: 'Jog' })).toEqual([0, 2, 0]);
    expect(text(p)).toBe('[XIC(Start),XIC(Motor),XIC(Jog)]XIO(Stop)OTE(Motor);');
    expect(getElement(r, [0, 2, 0])).toMatchObject({ tag: 'Jog' });
  });

  it('removing the last item of a path drops the path, and a one-path branch dissolves', () => {
    const p = prog('[XIC(A)XIC(B),XIC(C)]OTE(Q);');
    const r = p.rungs[0];
    expect(remove(r, [0, 1, 0])).toEqual([0]);
    expect(text(p)).toBe('XIC(A)XIC(B)OTE(Q);');
  });

  it('removing from a three-path branch keeps the branch', () => {
    const p = prog('[XIC(A),XIC(B),XIC(C)]OTE(Q);');
    expect(remove(p.rungs[0], [0, 1, 0])).toEqual([0]);
    expect(text(p)).toBe('[XIC(A),XIC(C)]OTE(Q);');
  });

  it('removing the only element leaves an empty rung', () => {
    const p = prog('OTE(Q);');
    expect(remove(p.rungs[0], [0])).toBeNull();
    expect(p.rungs[0].logic.items).toEqual([]);
  });

  it('moves elements within their series', () => {
    const p = prog('XIC(A)XIC(B)OTE(Q);');
    expect(move(p.rungs[0], [0], 1)).toEqual([1]);
    expect(text(p)).toBe('XIC(B)XIC(A)OTE(Q);');
    expect(move(p.rungs[0], [0], -1)).toEqual([0]);
  });

  it('picks unused default names', () => {
    const p = prog('XIC(Input1)TON(T1,1s)CTU(C1,3);');
    expect(newInstruction('XIC', p)).toMatchObject({ tag: 'Input2' });
    expect(newInstruction('TON', p)).toMatchObject({ tag: 'T2', preset: 2000 });
    expect(newInstruction('CTU', p)).toMatchObject({ tag: 'C2' });
    expect(newInstruction('RES', p)).toMatchObject({ tag: 'T1' });
  });
});

describe('layout', () => {
  it('sizes series and branches', () => {
    const r = prog('[XIC(A)XIC(B),XIC(C),[XIC(D),XIC(E)]]OTE(Q);').rungs[0];
    const par = r.logic.items[0];
    // widest path is 2 cells; three paths, the last of which is itself 2 rows tall
    expect(sizeOf(par)).toEqual({ w: 2 + 2 * BRANCH_MARGIN, h: 4 });
    expect(sizeOf(r.logic)).toEqual({ w: 3 + 2 * BRANCH_MARGIN, h: 4 });
  });

  it('places every instruction in its own cell with its path', () => {
    const r = prog('[XIC(A),XIC(B)]OTE(Q);').rungs[0];
    const placed = layoutSeries(r.logic, 0, 0).map((p) => ({ path: p.path.join('.'), x: p.x, y: p.y, kind: p.el.kind }));
    expect(placed).toEqual([
      { path: '0.0.0', x: BRANCH_MARGIN, y: 0, kind: 'contact' },
      { path: '0.1.0', x: BRANCH_MARGIN, y: 1, kind: 'contact' },
      { path: '0', x: 0, y: 0, kind: 'parallel' },
      { path: '1', x: 1 + 2 * BRANCH_MARGIN, y: 0, kind: 'coil' },
    ]);
  });
});

describe('lamp colours', async () => {
  const { lampColour, namedColour, DEFAULT_LAMP } = await import('./lamps');
  it('uses the colour in the tag name, otherwise yellow', () => {
    expect(lampColour('Red')).toBe(namedColour('red'));
    expect(lampColour('NorthGreen')).not.toBe(DEFAULT_LAMP);
    expect(lampColour('AmberLamp')).toBe(namedColour('Amber'));
    expect(lampColour('Lamp')).toBe(DEFAULT_LAMP);
    expect(namedColour('Motor')).toBeNull();
  });
});
