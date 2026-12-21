import { describe, expect, it } from 'vitest';
import { diagnose, parseProgram, runSequence, tagUsage } from '../engine';
import { ALL_LESSONS, findLesson } from './curriculum';
import { checkBuild, exerciseIo, predictAnswer } from './check';

describe('curriculum', () => {
  it('has unique lesson ids', () => {
    const ids = ALL_LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(findLesson(ids[3])?.index).toBe(3);
  });

  for (const lesson of ALL_LESSONS) {
    const ex = lesson.exercise;
    if (ex.kind === 'build') {
      describe(`${lesson.id} (build)`, () => {
        const solution = parseProgram(ex.solution);

        it('solution passes the tests', () => {
          const r = runSequence(solution, ex.tests);
          expect(r.firstFailure ?? null).toBeNull();
        });

        it('solution passes checkBuild and has no diagnostics', () => {
          expect(checkBuild(solution, ex).passed).toBe(true);
          expect(diagnose(solution)).toEqual([]);
        });

        it('solution only uses allowed instructions', () => {
          if (!ex.allowedOps) return;
          for (const op of ex.solution.match(/[A-Z]{3}(?=\()/g) ?? []) {
            expect(ex.allowedOps).toContain(op);
          }
        });

        it('every test step checks something or sets something', () => {
          for (const s of ex.tests) expect(s.set || s.expect).toBeTruthy();
        });

        if (ex.starter) {
          it('starter fails', () => {
            expect(checkBuild(parseProgram(ex.starter!), ex).passed).toBe(false);
          });
        }

        it('inputs and outputs cover the required tags', () => {
          const io = exerciseIo(ex);
          for (const t of ex.requiredTags) expect([...io.inputs, ...io.outputs]).toContain(t);
        });

        it('an empty program fails', () => {
          expect(checkBuild({ rungs: [] }, ex).passed).toBe(false);
        });
      });
    } else {
      it(`${lesson.id} (predict) has a sensible answer`, () => {
        const p = parseProgram(ex.program);
        const outputs = tagUsage(p).outputs;
        for (const o of ex.outputs) expect(outputs).toContain(o);
        const answer = predictAnswer(ex);
        expect(Object.keys(answer).sort()).toEqual([...ex.outputs].sort());
      });
    }
  }

  it('rejects a program that drives an input with a coil', () => {
    const ex = findLesson('retentive')!.lesson.exercise as never;
    const p = parseProgram('XIC(Enable)[RTO(T1,5s),XIC(T1.DN)OTE(Service)]OTE(Pump);XIC(ServiceDone)RES(T1);');
    const r = checkBuild(p, ex);
    expect(r.passed).toBe(false);
    expect(r.drivenInputs).toEqual(['Pump']);
  });

  it('predict answers match the written explanations', () => {
    expect(predictAnswer(findLesson('predict-basics')!.lesson.exercise as never)).toEqual({ X: false, Y: true, Z: false });
    expect(predictAnswer(findLesson('predict-double-coil')!.lesson.exercise as never)).toEqual({ Q: false });
    expect(predictAnswer(findLesson('predict-counter')!.lesson.exercise as never)).toEqual({ Done: false, More: true, Empty: false });
  });
});
