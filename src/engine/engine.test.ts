import { describe, expect, it } from 'vitest';
import {
  LadderSyntaxError,
  Simulator,
  diagnose,
  formatProgram,
  parseProgram,
  runSequence,
  tagUsage,
} from './index';

const sim = (src: string) => new Simulator(parseProgram(src));

describe('text format', () => {
  it('parses series, branches and comments', () => {
    const p = parseProgram(`
      // Start/stop latch
      [XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);
      TON(T1, 2s);
    `);
    expect(p.rungs).toHaveLength(2);
    expect(p.rungs[0].comment).toBe('Start/stop latch');
    expect(p.rungs[0].logic.items[0].kind).toBe('parallel');
    expect(p.rungs[1].logic.items[0]).toEqual({ kind: 'timer', op: 'TON', tag: 'T1', preset: 2000 });
  });

  it('round-trips through formatProgram', () => {
    const src = '// latch\n[XIC(A),XIC(B)[XIC(C),XIO(D)]]GEQ(C1.ACC,3)OTE(Q);\nCTU(C1,5)RES(T1);';
    expect(formatProgram(parseProgram(src))).toBe(src);
  });

  it.each([
    ['XIC(A', "Missing ')'"],
    ['FOO(A)OTE(B)', "Unknown instruction 'FOO'"],
    ['XIC(A,B)OTE(C)', 'XIC takes 1 argument'],
    ['[XIC(A)]OTE(B)', 'at least two paths'],
    ['[XIC(A),]OTE(B)', 'Empty branch'],
    ['TON(T1,soon)', 'not a valid time'],
    ['CTU(C1,2.5)', 'not a whole number'],
    ['XIC(1abc)', 'not a valid tag name'],
    [';', 'Empty rung'],
  ])('rejects %s', (src, msg) => {
    expect(() => parseProgram(src)).toThrow(LadderSyntaxError);
    expect(() => parseProgram(src)).toThrow(msg);
  });
});

describe('contacts and coils', () => {
  it('XIC passes power when the bit is on, XIO when it is off', () => {
    const s = sim('XIC(A)OTE(Q1);XIO(A)OTE(Q2);');
    s.scan();
    expect([s.getBool('Q1'), s.getBool('Q2')]).toEqual([false, true]);
    s.set('A', true);
    s.scan();
    expect([s.getBool('Q1'), s.getBool('Q2')]).toEqual([true, false]);
  });

  it('series is AND, parallel is OR', () => {
    const s = sim('XIC(A)XIC(B)OTE(AND);[XIC(A),XIC(B)]OTE(OR);');
    for (const [a, b] of [[false, false], [true, false], [false, true], [true, true]]) {
      s.set('A', a);
      s.set('B', b);
      s.scan();
      expect(s.getBool('AND')).toBe(a && b);
      expect(s.getBool('OR')).toBe(a || b);
    }
  });

  it('OTL and OTU hold their state', () => {
    const s = sim('XIC(Set)OTL(Q);XIC(Reset)OTU(Q);');
    s.set('Set', true);
    s.scan();
    s.set('Set', false);
    s.scan();
    expect(s.getBool('Q')).toBe(true);
    s.set('Reset', true);
    s.scan();
    expect(s.getBool('Q')).toBe(false);
  });

  it('later rungs see writes from earlier rungs in the same scan', () => {
    const s = sim('XIC(A)OTE(B);XIC(B)OTE(C);');
    s.set('A', true);
    s.scan();
    expect(s.getBool('C')).toBe(true);
  });

  it('ONS passes power for exactly one scan on a rising edge', () => {
    const s = sim('XIC(Btn)ONS(Btn_os)OTE(Pulse);');
    s.set('Btn', true);
    s.scan();
    expect(s.getBool('Pulse')).toBe(true);
    s.scan();
    expect(s.getBool('Pulse')).toBe(false);
    s.set('Btn', false);
    s.scan();
    s.set('Btn', true);
    s.scan();
    expect(s.getBool('Pulse')).toBe(true);
  });

  it('records power flow for each element', () => {
    const p = parseProgram('XIC(A)XIO(B)OTE(Q);');
    const s = new Simulator(p);
    s.set('A', true);
    s.set('B', true);
    s.scan();
    const [a, b, q] = p.rungs[0].logic.items;
    expect(s.trace.get(a)).toEqual({ powerIn: true, powerOut: true });
    expect(s.trace.get(b)).toEqual({ powerIn: true, powerOut: false });
    expect(s.trace.get(q)).toEqual({ powerIn: false, powerOut: false });
  });
});

describe('timers', () => {
  it('TON sets DN after the preset and resets when the rung goes false', () => {
    const s = sim('XIC(Go)TON(T1,100);');
    s.set('Go', true);
    s.run(50);
    expect(s.getBool('T1.TT')).toBe(true);
    expect(s.getBool('T1.DN')).toBe(false);
    expect(s.getNumber('T1.ACC')).toBe(50);
    s.run(60);
    expect(s.getBool('T1.DN')).toBe(true);
    expect(s.getBool('T1.TT')).toBe(false);
    expect(s.getNumber('T1.ACC')).toBe(100);
    s.set('Go', false);
    s.scan();
    expect(s.getBool('T1.DN')).toBe(false);
    expect(s.getNumber('T1.ACC')).toBe(0);
  });

  it('TOF keeps DN on for the preset after the rung goes false', () => {
    const s = sim('XIC(Go)TOF(T1,100);');
    s.scan();
    expect(s.getBool('T1.DN')).toBe(false);
    s.set('Go', true);
    s.scan();
    expect(s.getBool('T1.DN')).toBe(true);
    s.set('Go', false);
    s.run(50);
    expect(s.getBool('T1.DN')).toBe(true);
    expect(s.getBool('T1.TT')).toBe(true);
    s.run(60);
    expect(s.getBool('T1.DN')).toBe(false);
  });

  it('RTO keeps its accumulated time until RES', () => {
    const s = sim('XIC(Go)RTO(T1,100);XIC(Clr)RES(T1);');
    s.set('Go', true);
    s.run(60);
    s.set('Go', false);
    s.run(30);
    expect(s.getNumber('T1.ACC')).toBe(60);
    s.set('Go', true);
    s.run(40);
    expect(s.getBool('T1.DN')).toBe(true);
    s.set('Go', false);
    s.set('Clr', true);
    s.scan();
    expect(s.getNumber('T1.ACC')).toBe(0);
    expect(s.getBool('T1.DN')).toBe(false);
  });
});

describe('counters and comparisons', () => {
  it('CTU counts rising edges only and sets DN at the preset', () => {
    const s = sim('XIC(Pulse)CTU(C1,3);XIC(Clr)RES(C1);');
    for (let i = 0; i < 3; i++) {
      s.set('Pulse', true);
      s.run(30); // holding the input does not count again
      s.set('Pulse', false);
      s.scan();
    }
    expect(s.getNumber('C1.ACC')).toBe(3);
    expect(s.getBool('C1.DN')).toBe(true);
    s.set('Clr', true);
    s.scan();
    expect(s.getNumber('C1.ACC')).toBe(0);
    expect(s.getBool('C1.DN')).toBe(false);
  });

  it('CTD counts down and can go negative', () => {
    const s = sim('XIC(Pulse)CTD(C1,0);');
    s.set('Pulse', true);
    s.scan();
    expect(s.getNumber('C1.ACC')).toBe(-1);
    expect(s.getBool('C1.DN')).toBe(false);
  });

  it('CTU and CTD on the same counter track a count', () => {
    const s = sim('XIC(In)CTU(Cars,10);XIC(Out)CTD(Cars,10);GEQ(Cars.ACC,2)OTE(Full);');
    const pulse = (t: string) => {
      s.set(t, true);
      s.scan();
      s.set(t, false);
      s.scan();
    };
    pulse('In');
    pulse('In');
    expect(s.getBool('Full')).toBe(true);
    pulse('Out');
    expect(s.getNumber('Cars.ACC')).toBe(1);
    expect(s.getBool('Full')).toBe(false);
  });

  it.each([
    ['EQU', [false, true, false]],
    ['NEQ', [true, false, true]],
    ['GRT', [false, false, true]],
    ['GEQ', [false, true, true]],
    ['LES', [true, false, false]],
    ['LEQ', [true, true, false]],
  ])('%s compares a tag to a literal', (op, expected) => {
    const s = sim(`${op}(N,5)OTE(Q);`);
    const got = [4, 5, 6].map((n) => {
      s.set('N', n);
      s.scan();
      return s.getBool('Q');
    });
    expect(got).toEqual(expected);
  });
});

describe('classic circuits via runSequence', () => {
  const motor = parseProgram('[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);');

  it('start/stop seal-in circuit', () => {
    const r = runSequence(motor, [
      { label: 'Idle', expect: { Motor: false } },
      { label: 'Press Start', set: { Start: true }, expect: { Motor: true } },
      { label: 'Release Start', set: { Start: false }, expect: { Motor: true } },
      { label: 'Press Stop', set: { Stop: true }, expect: { Motor: false } },
      { label: 'Release Stop', set: { Stop: false }, expect: { Motor: false } },
    ]);
    expect(r.passed).toBe(true);
  });

  it('reports the first failing step with what went wrong', () => {
    const noSealIn = parseProgram('XIC(Start)XIO(Stop)OTE(Motor);');
    const r = runSequence(noSealIn, [
      { label: 'Press Start', set: { Start: true }, expect: { Motor: true } },
      { label: 'Release Start', set: { Start: false }, expect: { Motor: true } },
    ]);
    expect(r.passed).toBe(false);
    expect(r.firstFailure?.label).toBe('Release Start');
    expect(r.firstFailure?.mismatches).toEqual([{ tag: 'Motor', expected: true, actual: false }]);
  });

  it('delayed start with a TON', () => {
    const p = parseProgram('XIC(Start)TON(T1,2s);XIC(T1.DN)OTE(Fan);');
    const r = runSequence(p, [
      { set: { Start: true }, wait: 1900, expect: { Fan: false } },
      { wait: 200, expect: { Fan: true, 'T1.ACC': 2000 } },
    ]);
    expect(r.passed).toBe(true);
  });

  it('self-resetting pulse timer flashes a lamp', () => {
    const p = parseProgram('XIO(T1.DN)TON(T1,500);XIO(T2.DN)XIC(T1.DN)TON(T2,500);XIC(T1.DN)OTE(Lamp);');
    const s = new Simulator(p);
    const seen = new Set<boolean>();
    for (let i = 0; i < 200; i++) {
      s.scan();
      seen.add(s.getBool('Lamp'));
    }
    expect(seen).toEqual(new Set([true, false]));
  });
});

describe('analysis', () => {
  it('finds inputs, outputs, timers and counters', () => {
    const p = parseProgram('[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);XIC(Motor)TON(T1,1s);XIC(T1.DN)CTU(C1,3);XIC(Btn)ONS(Btn_os)OTL(Lamp);');
    expect(tagUsage(p)).toEqual({
      inputs: ['Btn', 'Start', 'Stop'],
      outputs: ['Lamp', 'Motor'],
      timers: ['T1'],
      counters: ['C1'],
    });
  });

  it('flags double coils, bad members and rungs with no output', () => {
    const p = parseProgram('XIC(A)OTE(Q);XIC(B)OTE(Q);XIC(A)TON(T1,1s);XIC(T1.DONE)OTE(X);XIC(A)XIC(B);XIC(T1)OTE(Y);');
    const msgs = diagnose(p).map((d) => `${d.rung}:${d.message}`);
    expect(msgs.some((m) => m.startsWith('1:') && m.includes('double coil'))).toBe(true);
    expect(msgs.some((m) => m.startsWith('3:') && m.includes("no member 'DONE'"))).toBe(true);
    expect(msgs.some((m) => m.startsWith('4:') && m.includes('no output'))).toBe(true);
    expect(msgs.some((m) => m.startsWith('5:') && m.includes('T1.DN'))).toBe(true);
  });

  it('is quiet about a correct program', () => {
    expect(diagnose(parseProgram('[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);'))).toEqual([]);
  });
});
