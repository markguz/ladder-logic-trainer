/** The course overview: units, lessons and progress. */
import { ALL_LESSONS, CURRICULUM } from '../lessons/curriculum';
import { completedLessons, resetProgress } from '../lessons/progress';
import { button, h } from '../ui/dom';
import type { Page } from './page';

export function learnPage(root: HTMLElement): Page {
  const draw = () => {
    const done = completedLessons();
    const count = ALL_LESSONS.filter((l) => done.has(l.id)).length;
    const nextUp = ALL_LESSONS.find((l) => !done.has(l.id));
    const bar = h('div', { class: 'bar' });
    bar.style.width = `${(count / ALL_LESSONS.length) * 100}%`;

    const page = h(
      'div',
      { class: 'learn' },
      h('h1', {}, 'Learn ladder logic'),
      h('p', { class: 'lede' }, 'Short lessons that each introduce one idea, then ask you to build, fix or read a program. Your answers are checked by running them in the simulator.'),
      h(
        'div',
        { class: 'progress' },
        h('div', { class: 'track' }, bar),
        h('span', {}, `${count} of ${ALL_LESSONS.length} complete`),
        nextUp ? h('a', { href: `#/lesson/${nextUp.id}`, class: 'cta' }, count ? `Continue: ${nextUp.title}` : 'Start the first lesson') : h('span', { class: 'cta done' }, 'All done!'),
      ),
    );
    let n = 0;
    for (const unit of CURRICULUM) {
      const list = h('ol', { class: 'lesson-list', start: String(n + 1) });
      for (const l of unit.lessons) {
        n++;
        const isDone = done.has(l.id);
        list.append(
          h(
            'li',
            { class: isDone ? 'done' : '' },
            h('a', { href: `#/lesson/${l.id}` }, l.title),
            h('span', { class: `badge ${l.badge.toLowerCase().replace(/\s+/g, '-')}` }, l.badge),
            isDone ? h('span', { class: 'done-mark' }, '✓') : '',
          ),
        );
      }
      page.append(h('section', { class: 'unit' }, h('h2', {}, unit.title), list));
    }
    page.append(
      h(
        'p',
        { class: 'small' },
        'Progress is saved in this browser. ',
        button('Reset progress', () => {
          if (confirm('Clear all lesson progress and saved answers?')) {
            resetProgress();
            draw();
          }
        }, { class: 'link' }),
      ),
    );
    root.replaceChildren(page);
  };
  draw();
  return { destroy() {} };
}
