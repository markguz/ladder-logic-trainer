/** App shell: top navigation and hash routing between pages. */
import { learnPage } from './pages/learn';
import { lessonPage } from './pages/lesson';
import type { Page } from './pages/page';
import { sandboxPage } from './pages/sandbox';
import { h } from './ui/dom';

export function startApp(root: HTMLElement): void {
  const learnLink = h('a', { href: '#/learn' }, 'Learn');
  const sandboxLink = h('a', { href: '#/sandbox' }, 'Sandbox');
  const nav = h('nav', { class: 'topnav' }, h('a', { href: '#/learn', class: 'brand' }, 'Ladder Logic Trainer'), learnLink, sandboxLink);
  const main = h('main', { class: 'page' });
  root.replaceChildren(nav, main);

  let current: Page | null = null;
  const route = () => {
    current?.destroy();
    main.replaceChildren();
    main.scrollTop = 0;
    const hash = location.hash.replace(/^#\/?/, '');
    const [section, arg] = hash.split('/');
    learnLink.classList.toggle('active', section !== 'sandbox');
    sandboxLink.classList.toggle('active', section === 'sandbox');
    if (section === 'sandbox') {
      current = sandboxPage(main);
      document.title = 'Sandbox · Ladder Logic Trainer';
    } else if (section === 'lesson' && arg) {
      current = lessonPage(main, decodeURIComponent(arg));
      document.title = 'Lesson · Ladder Logic Trainer';
    } else {
      current = learnPage(main);
      document.title = 'Ladder Logic Trainer';
    }
  };
  window.addEventListener('hashchange', route);
  route();
}
