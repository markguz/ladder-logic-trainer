/** Small DOM helpers. Text is always set with textContent, never parsed as HTML. */

type Props = Partial<Record<string, string>>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

export function button(label: string, onClick: () => void, props: Props = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', ...props }, label);
  b.addEventListener('click', onClick);
  return b;
}

/** Inline formatting: **bold** and `code`. */
export function inline(text: string): Node[] {
  const out: Node[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(document.createTextNode(text.slice(last, m.index)));
    const tok = m[0];
    out.push(tok.startsWith('**') ? h('strong', {}, tok.slice(2, -2)) : h('code', {}, tok.slice(1, -1)));
    last = m.index! + tok.length;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}

/** A tiny Markdown subset: blank-line separated paragraphs, "- " bullet lists, **bold** and `code`. */
export function markdown(src: string): HTMLElement {
  const root = h('div', { class: 'prose' });
  for (const block of src.trim().split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const paras: string[] = [];
    let list: HTMLUListElement | null = null;
    const flush = () => {
      if (paras.length) root.append(h('p', {}, ...inline(paras.join(' '))));
      paras.length = 0;
    };
    for (const line of lines) {
      if (line.startsWith('- ')) {
        flush();
        if (!list) {
          list = h('ul');
          root.append(list);
        }
        list.append(h('li', {}, ...inline(line.slice(2))));
      } else {
        list = null;
        paras.push(line.trim());
      }
    }
    flush();
  }
  return root;
}
