/** A single lesson: explanation and task on the left, the exercise on the right. */
import { Simulator, parseProgram, type Program } from '../engine';
import { loadSavedProgram, mountEditor } from '../editor/editor';
import { emptyRung } from '../editor/model';
import { renderLadder } from '../editor/render';
import { lampColour } from '../editor/lamps';
import { checkBuild, describeValue, exerciseIo, predictAnswer, runScenario } from '../lessons/check';
import { ALL_LESSONS, findLesson } from '../lessons/curriculum';
import { completedLessons, lessonWorkKey, markComplete } from '../lessons/progress';
import type { BuildExercise, Lesson, PredictExercise } from '../lessons/types';
import { button, h, inline, markdown } from '../ui/dom';
import type { Page } from './page';

export function lessonPage(root: HTMLElement, id: string): Page {
  const found = findLesson(id);
  if (!found) {
    root.replaceChildren(h('div', { class: 'page-msg' }, h('p', {}, 'That lesson does not exist. '), h('a', { href: '#/learn' }, 'Back to the lessons')));
    return { destroy() {} };
  }
  const { lesson, index, unit } = found;
  const pane = h('aside', { class: 'lesson-pane' });
  const work = h('div', { class: 'lesson-work' });
  root.replaceChildren(h('div', { class: 'lesson-page' }, pane, work));

  const prev = ALL_LESSONS[index - 1];
  const next = ALL_LESSONS[index + 1];
  const done = completedLessons().has(lesson.id);

  pane.append(
    h('div', { class: 'crumb' }, h('a', { href: '#/learn' }, 'Lessons'), ` › ${unit.title} › ${index + 1} of ${ALL_LESSONS.length}`),
    h('h1', {}, lesson.title, ' ', h('span', { class: `badge ${badgeClass(lesson)}` }, lesson.badge), ...(done ? [h('span', { class: 'done-mark', title: 'Completed' }, ' ✓')] : [])),
    markdown(lesson.intro),
  );

  const nav = h(
    'div',
    { class: 'lesson-nav' },
    prev ? h('a', { href: `#/lesson/${prev.id}` }, `← ${prev.title}`) : h('span'),
    next ? h('a', { href: `#/lesson/${next.id}` }, `${next.title} →`) : h('a', { href: '#/learn' }, 'All lessons →'),
  );

  const page =
    lesson.exercise.kind === 'build'
      ? buildExercise(lesson, lesson.exercise, pane, work, next)
      : predictExercise(lesson, lesson.exercise, pane, work, next);
  pane.append(nav);
  return page;
}

function badgeClass(l: Lesson): string {
  return l.badge.toLowerCase().replace(/\s+/g, '-');
}

function successBox(next: Lesson | undefined): HTMLElement {
  return h(
    'div',
    { class: 'result pass' },
    h('strong', {}, 'Well done! '),
    'Lesson complete. ',
    next ? h('a', { href: `#/lesson/${next.id}`, class: 'next-link' }, `Next: ${next.title} →`) : h('a', { href: '#/learn' }, 'Back to the lessons'),
  );
}

function buildExercise(lesson: Lesson, ex: BuildExercise, pane: HTMLElement, work: HTMLElement, next: Lesson | undefined): Page {
  const starter = (): Program => (ex.starter ? parseProgram(ex.starter) : { rungs: [emptyRung()] });
  const key = lessonWorkKey(lesson.id);
  const io = exerciseIo(ex);
  const results = h('div', { class: 'results' });

  const editor = mountEditor(work, {
    initial: loadSavedProgram(key) ?? starter(),
    storageKey: key,
    allowedOps: ex.allowedOps,
    inputModes: ex.inputModes,
    onChange: () => results.replaceChildren(),
  });

  const check = () => {
    const r = checkBuild(editor.getProgram(), ex);
    results.replaceChildren();
    if (r.drivenInputs.length) {
      const t = r.drivenInputs.join(', ');
      results.append(
        h(
          'div',
          { class: 'result fail' },
          h('strong', {}, `${t} ${r.drivenInputs.length === 1 ? 'is an input' : 'are inputs'}. `),
          `The check switches ${t} on and off itself, like a real switch or sensor wired to the PLC, but your program also writes ${r.drivenInputs.length === 1 ? 'it' : 'them'} with a coil, which overrides the check every scan. Use ${t} only on contacts, and take out the coil.`,
        ),
      );
      return;
    }
    if (r.missingTags.length) {
      results.append(
        h(
          'div',
          { class: 'result fail' },
          `Your program doesn't use ${r.missingTags.length === 1 ? 'this tag' : 'these tags'} yet: `,
          h('strong', {}, r.missingTags.join(', ')),
          '. Tag names must match exactly, including capital letters.',
        ),
      );
      return;
    }
    const res = r.result!;
    if (r.passed) {
      markComplete(lesson.id);
      results.append(successBox(next));
    } else {
      results.append(h('div', { class: 'result fail' }, h('strong', {}, 'Not quite. '), 'The test stopped at the step marked ✗.'));
    }
    const list = h('ol', { class: 'steps' });
    ex.tests.forEach((t, n) => {
      const sr = res.steps[n];
      const label = t.label ?? `Step ${n + 1}`;
      if (!sr) {
        list.append(h('li', { class: 'pending' }, label));
      } else if (sr.passed) {
        list.append(h('li', { class: 'ok' }, label));
      } else {
        const li = h('li', { class: 'bad' }, label);
        for (const m of sr.mismatches) {
          li.append(h('div', { class: 'why' }, `${m.tag} should be ${describeValue(m.expected)} but it is ${describeValue(m.actual)}.`));
        }
        list.append(li);
      }
    });
    results.append(list);
  };

  const hintsBox = h('div', { class: 'hints' });
  let shown = 0;
  const hintBtn = button('', () => {
    if (shown < ex.hints.length) {
      hintsBox.append(h('div', { class: 'hint' }, ...inline(ex.hints[shown])));
      shown++;
    }
    updateHintBtn();
  });
  const updateHintBtn = () => {
    hintBtn.textContent = shown < ex.hints.length ? `Hint (${shown + 1} of ${ex.hints.length})` : 'No more hints';
    hintBtn.disabled = shown >= ex.hints.length;
  };
  updateHintBtn();

  const solutionBtn = button('Show solution', () => {
    editor.setProgram(parseProgram(ex.solution));
    results.replaceChildren(h('div', { class: 'result info' }, 'The solution is loaded into the editor. Try it, then press Check. Undo brings your own version back.'));
  });
  const resetBtn = button('Start over', () => editor.setProgram(starter()), { title: 'Go back to the starting program (Undo brings your work back)' });

  pane.append(
    h(
      'section',
      { class: 'task' },
      h('h2', {}, ex.starter ? 'Fix it' : 'Your task'),
      markdown(ex.brief),
      h('div', { class: 'need' }, h('span', { title: 'The check operates these, like switches and sensors wired to the PLC. Read them with contacts.' }, 'Inputs:'), ...io.inputs.map((t) => h('code', {}, t))),
      h('div', { class: 'need' }, h('span', { title: 'The check watches these. Your program drives them.' }, 'Outputs:'), ...io.outputs.map((t) => h('code', {}, t))),
      h('div', { class: 'actions' }, button('Check my answer', check, { class: 'primary' }), hintBtn, solutionBtn, resetBtn),
      hintsBox,
      results,
    ),
  );
  return { destroy: () => editor.destroy() };
}

function predictExercise(lesson: Lesson, ex: PredictExercise, pane: HTMLElement, work: HTMLElement, next: Lesson | undefined): Page {
  const program = parseProgram(ex.program);
  const guess = new Map<string, boolean>(ex.outputs.map((o) => [o, false]));
  const diagramBox = h('div', { class: 'diagram predict-diagram' });
  const showDiagram = (sim: Simulator) => diagramBox.replaceChildren(renderLadder({ program: sim.program, sim, selection: null }).svg);
  showDiagram(new Simulator(program));

  const chips = h('div', { class: 'chips' });
  const chipEls = new Map<string, HTMLButtonElement>();
  for (const o of ex.outputs) {
    const c = h('button', { type: 'button', class: 'chip lamp' }, h('span', { class: 'bulb' }), o);
    c.style.setProperty('--lamp', lampColour(o));
    c.addEventListener('click', () => {
      guess.set(o, !guess.get(o));
      c.classList.toggle('on', guess.get(o));
      c.classList.remove('right', 'wrong');
    });
    chipEls.set(o, c);
    chips.append(c);
  }

  const results = h('div', { class: 'results' });
  const check = () => {
    const answer = predictAnswer(ex);
    let allRight = true;
    const list = h('ul', { class: 'steps' });
    for (const o of ex.outputs) {
      const right = guess.get(o) === answer[o];
      allRight &&= right;
      chipEls.get(o)!.classList.toggle('right', right);
      chipEls.get(o)!.classList.toggle('wrong', !right);
      list.append(h('li', { class: right ? 'ok' : 'bad' }, `${o} is ${answer[o] ? 'ON' : 'OFF'}`, right ? '' : ` (you said ${guess.get(o) ? 'ON' : 'OFF'})`));
    }
    results.replaceChildren(
      allRight ? successBox(next) : h('div', { class: 'result fail' }, h('strong', {}, 'Not quite. '), 'Compare your answer with the diagram, which now shows the real result.'),
      list,
      h('div', { class: 'explain' }, h('strong', {}, 'Why: '), ...inline(ex.explanation)),
    );
    if (allRight) markComplete(lesson.id);
    showDiagram(runScenario(ex));
  };

  pane.append(
    h(
      'section',
      { class: 'task' },
      h('h2', {}, 'What happens'),
      h('ol', { class: 'scenario' }, ...ex.scenario.map((s) => h('li', {}, s.label))),
      h('p', {}, 'Afterwards, which outputs are ON? Click the lamps you think are lit on the right, then check.'),
      results,
    ),
  );
  work.append(
    h(
      'div',
      { class: 'predict-work' },
      diagramBox,
      h('h2', {}, 'Your answer: click the outputs that are ON'),
      chips,
      h('div', { class: 'actions' }, button('Check my answer', check, { class: 'primary' })),
    ),
  );
  return { destroy() {} };
}
