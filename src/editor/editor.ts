/**
 * The sandbox: a ladder editor with a live simulator.
 */
import {
  LadderSyntaxError,
  Simulator,
  diagnose,
  formatProgram,
  isValidTagName,
  parseProgram,
  tagUsage,
  type Element,
  type Instruction,
  type Opcode,
  type Operand,
  type Program,
} from '../engine';
import { EXAMPLES } from '../examples';
import { button, h } from '../ui/dom';
import {
  addPath,
  cloneProgram,
  emptyRung,
  enclosingParallel,
  insert,
  move,
  newInstruction,
  remove,
  tryGetElement,
  wrapInBranch,
  type Selection,
} from './model';
import { lampColour } from './lamps';
import { renderLadder, type RenderedLadder } from './render';

const PUSH_BUTTON_RE = /start|stop|button|btn|^pb|push|reset|ack|jog|pulse|sensor/i;

interface PaletteItem {
  op: Opcode;
  label: string;
  help: string;
}

const PALETTE: { group: string; items: PaletteItem[] }[] = [
  {
    group: 'Contacts',
    items: [
      { op: 'XIC', label: '┤ ├  XIC', help: 'Normally open contact: passes power when the bit is ON' },
      { op: 'XIO', label: '┤/├  XIO', help: 'Normally closed contact: passes power when the bit is OFF' },
      { op: 'ONS', label: 'ONS', help: 'One-shot: passes power for a single scan when its input turns ON' },
    ],
  },
  {
    group: 'Coils',
    items: [
      { op: 'OTE', label: '( )  OTE', help: 'Output energize: the bit follows the rung' },
      { op: 'OTL', label: '(L)  OTL', help: 'Output latch: turns the bit ON and leaves it ON' },
      { op: 'OTU', label: '(U)  OTU', help: 'Output unlatch: turns the bit OFF' },
    ],
  },
  {
    group: 'Timers',
    items: [
      { op: 'TON', label: 'TON', help: 'On-delay timer: DN turns ON after the rung has been ON for the preset' },
      { op: 'TOF', label: 'TOF', help: 'Off-delay timer: DN stays ON for the preset after the rung turns OFF' },
      { op: 'RTO', label: 'RTO', help: 'Retentive timer: keeps its time when the rung turns OFF; clear with RES' },
    ],
  },
  {
    group: 'Counters',
    items: [
      { op: 'CTU', label: 'CTU', help: 'Count up: adds 1 each time the rung turns ON' },
      { op: 'CTD', label: 'CTD', help: 'Count down: subtracts 1 each time the rung turns ON' },
      { op: 'RES', label: 'RES', help: 'Reset a timer or counter' },
    ],
  },
  {
    group: 'Compare',
    items: (['EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ'] as const).map((op) => ({
      op,
      label: { EQU: 'A = B', NEQ: 'A ≠ B', GRT: 'A > B', GEQ: 'A ≥ B', LES: 'A < B', LEQ: 'A ≤ B' }[op] + `  ${op}`,
      help: `Passes power when ${{ EQU: 'A equals B', NEQ: 'A does not equal B', GRT: 'A is greater than B', GEQ: 'A is greater than or equal to B', LES: 'A is less than B', LEQ: 'A is less than or equal to B' }[op]}`,
    })),
  },
];

const SAME_KIND_OPS: Record<Instruction['kind'], Opcode[]> = {
  contact: ['XIC', 'XIO', 'ONS'],
  coil: ['OTE', 'OTL', 'OTU'],
  timer: ['TON', 'TOF', 'RTO'],
  counter: ['CTU', 'CTD'],
  reset: ['RES'],
  compare: ['EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ'],
};

export function loadSavedProgram(key: string): Program | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const p = JSON.parse(raw) as Program;
      if (Array.isArray(p.rungs)) return p;
    }
  } catch {
    // ignore unreadable saves
  }
  return null;
}

export interface EditorOptions {
  /** Program to start with. */
  initial: Program;
  /** Save every change to localStorage under this key. */
  storageKey?: string;
  /** Show examples, new, text, import and export. */
  fileTools?: boolean;
  /** Limit the palette to these instructions. */
  allowedOps?: Opcode[];
  /** true makes an input a switch, false a push button; others are guessed from the name. */
  inputModes?: Record<string, boolean>;
  /** Extra controls for the toolbar. */
  toolbarExtra?: HTMLElement[];
  onChange?: (p: Program) => void;
}

export interface EditorHandle {
  getProgram(): Program;
  /** Replace the program (undoable) and reset the simulator. */
  setProgram(p: Program): void;
  destroy(): void;
}

export function mountEditor(root: HTMLElement, opts: EditorOptions): EditorHandle {
  let program = cloneProgram(opts.initial);
  const sim = new Simulator(program);
  let selection: Selection | null = program.rungs.length ? { rung: 0, path: null } : null;
  let running = true;
  let speed = 1;
  const undoStack: string[] = [];
  const redoStack: string[] = [];
  // Inputs that act as switches (stay on when clicked) rather than push buttons (on while held).
  // Names that sound like buttons start as push buttons; everything else starts as a switch.
  const modeOverrides = new Map<string, boolean>(Object.entries(opts.inputModes ?? {}));
  const isSwitch = (tag: string) => modeOverrides.get(tag) ?? !PUSH_BUTTON_RE.test(tag);
  const held = new Set<string>(); // momentary inputs currently pressed

  // ---------- DOM skeleton ----------
  const runBtn = button('', () => setRunning(!running), { class: 'primary' });
  const stepBtn = button('Step', () => {
    setRunning(false);
    sim.scan();
    drawLive();
  }, { title: 'Run a single 10 ms scan' });
  const resetBtn = button('Reset', () => {
    sim.reset();
    held.clear();
    drawLive();
  }, { title: 'Clear all tags, timers and counters' });
  const speedSel = h('select', { title: 'Simulation speed' });
  for (const s of [0.25, 0.5, 1, 2, 5]) speedSel.append(h('option', { value: String(s) }, `${s}×`));
  speedSel.value = '1';
  speedSel.addEventListener('change', () => (speed = parseFloat(speedSel.value)));
  const timeEl = h('span', { class: 'time' });

  const undoBtn = button('Undo', () => undo(), { title: 'Undo (Ctrl+Z)' });
  const redoBtn = button('Redo', () => redo(), { title: 'Redo (Ctrl+Shift+Z)' });

  const exampleSel = h('select', { title: 'Load an example' }, h('option', { value: '' }, 'Examples…'));
  EXAMPLES.forEach((ex, n) => exampleSel.append(h('option', { value: String(n) }, ex.name)));
  exampleSel.addEventListener('change', () => {
    const ex = EXAMPLES[Number(exampleSel.value)];
    exampleSel.value = '';
    if (!ex) return;
    commit(() => {
      program = parseProgram(ex.source);
      selection = { rung: 0, path: null };
    });
    sim.reset();
    modeOverrides.clear();
  });
  exampleSel.hidden = !opts.fileTools;

  const newBtn = button('New', () => {
    commit(() => {
      program = { rungs: [emptyRung()] };
      selection = { rung: 0, path: null };
    });
    sim.reset();
  }, { title: 'Start an empty program (Undo brings the old one back)' });
  const textBtn = button('Text', () => openTextDialog(), { title: 'View or edit the program as text' });
  const exportBtn = button('Export', () => exportProgram(), { title: 'Download the program as a text file' });
  const fileInput = h('input', { type: 'file', accept: '.txt,.ladder,text/plain', hidden: '' });
  fileInput.addEventListener('change', () => importFile());
  const importBtn = button('Import', () => fileInput.click(), { title: 'Load a program from a text file' });

  const header = h(
    'header',
    { class: 'toolbar' },
    h('div', { class: 'group' }, runBtn, stepBtn, resetBtn, speedSel, timeEl),
    h('div', { class: 'group' }, undoBtn, redoBtn),
    opts.fileTools
      ? h('div', { class: 'group' }, exampleSel, newBtn, textBtn, importBtn, exportBtn, fileInput)
      : h('div', { class: 'group' }, textBtn),
    ...(opts.toolbarExtra?.length ? [h('div', { class: 'group' }, ...opts.toolbarExtra)] : []),
  );

  const palette = h('aside', { class: 'palette' });
  for (const g of PALETTE) {
    const items = g.items.filter((i) => !opts.allowedOps || opts.allowedOps.includes(i.op));
    if (!items.length) continue;
    palette.append(h('h3', {}, g.group));
    for (const item of items) {
      palette.append(button(item.label, () => addInstruction(item.op), { title: item.help, class: 'pal' }));
    }
  }
  palette.append(
    h('h3', {}, 'Rungs'),
    button('+ New rung', () => addRung(), { class: 'pal', title: 'Add an empty rung below the selected one' }),
  );

  const diagram = h('div', { class: 'diagram' });
  diagram.addEventListener('pointerdown', (ev) => {
    if (ev.target === diagram) {
      selection = null;
      drawStatic();
    }
  });
  const diagList = h('div', { class: 'diagnostics' });
  const canvas = h('section', { class: 'canvas' }, diagram, diagList);

  const inspector = h('div', { class: 'inspector' });
  const inputsEl = h('div', { class: 'chips' });
  const outputsEl = h('div', { class: 'chips' });
  const blocksEl = h('div', { class: 'blocks' });
  const tagsEl = h('table', { class: 'tags' });
  const side = h(
    'aside',
    { class: 'side' },
    h('h2', {}, 'Selected'),
    inspector,
    h('h2', {}, 'Inputs'),
    h('p', { class: 'small' }, 'Click an input here or its contact on the diagram. Switches stay on until clicked again; push buttons are on only while held.'),
    inputsEl,
    h('h2', {}, 'Outputs'),
    outputsEl,
    blocksEl,
    h('details', {}, h('summary', {}, 'All tags'), tagsEl),
  );

  root.classList.add('editor');
  root.replaceChildren(header, h('div', { class: 'layout' }, palette, canvas, side));

  // ---------- state changes ----------
  function commit(change: () => void) {
    undoStack.push(JSON.stringify(program));
    if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
    change();
    afterChange();
  }

  function afterChange() {
    sim.program = program;
    if (opts.storageKey) localStorage.setItem(opts.storageKey, JSON.stringify(program));
    opts.onChange?.(program);
    if (selection && !program.rungs[selection.rung]) selection = program.rungs.length ? { rung: program.rungs.length - 1, path: null } : null;
    if (selection && selection.path && !tryGetElement(program.rungs[selection.rung], selection.path)) {
      selection = { rung: selection.rung, path: null };
    }
    drawStatic();
  }

  function undo() {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(JSON.stringify(program));
    program = JSON.parse(prev);
    afterChange();
  }

  function redo() {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(JSON.stringify(program));
    program = JSON.parse(next);
    afterChange();
  }

  /** Clone the program, apply an edit to the clone, and make it current. */
  function edit(fn: (p: Program) => void) {
    commit(() => {
      const next = cloneProgram(program);
      fn(next);
      program = next;
    });
  }

  function setRunning(r: boolean) {
    running = r;
    runBtn.textContent = running ? '⏸ Pause' : '▶ Run';
  }

  function addRung() {
    edit((p) => {
      const at = selection ? selection.rung + 1 : p.rungs.length;
      p.rungs.splice(at, 0, emptyRung());
      selection = { rung: at, path: null };
    });
  }

  function addInstruction(op: Opcode) {
    edit((p) => {
      if (p.rungs.length === 0) p.rungs.push(emptyRung());
      const sel = selection ?? { rung: p.rungs.length - 1, path: null };
      const rung = p.rungs[sel.rung];
      const el = newInstruction(op, p);
      const target = tryGetElement(rung, sel.path) ? sel.path : null;
      selection = { rung: sel.rung, path: insert(rung, target, el) };
    });
    focusFirstField();
  }

  function focusFirstField() {
    const f = inspector.querySelector<HTMLInputElement>('input[data-focus]');
    f?.focus();
    f?.select();
  }

  function deleteSelection() {
    if (!selection) return;
    const sel = selection;
    edit((p) => {
      if (sel.path) {
        const next = remove(p.rungs[sel.rung], sel.path);
        selection = { rung: sel.rung, path: next };
      } else {
        p.rungs.splice(sel.rung, 1);
        selection = p.rungs.length ? { rung: Math.min(sel.rung, p.rungs.length - 1), path: null } : null;
      }
    });
  }

  // ---------- inspector ----------
  function field(label: string, input: HTMLElement, hint?: string): HTMLElement {
    return h('label', { class: 'field' }, h('span', {}, label), input, ...(hint ? [h('small', {}, hint)] : []));
  }

  function tagList(): HTMLDataListElement {
    const dl = h('datalist', { id: 'tag-list' });
    const u = tagUsage(program);
    const names = new Set([...u.inputs, ...u.outputs]);
    for (const t of u.timers) for (const m of ['DN', 'TT', 'EN', 'ACC']) names.add(`${t}.${m}`);
    for (const c of u.counters) for (const m of ['DN', 'ACC']) names.add(`${c}.${m}`);
    for (const n of [...names].sort()) dl.append(h('option', { value: n }));
    return dl;
  }

  function tagInput(value: string, onValid: (v: string) => void, allowMember = true): HTMLInputElement {
    const input = h('input', { type: 'text', value, list: 'tag-list', spellcheck: 'false', 'data-focus': '' });
    const err = () => {
      const v = input.value.trim();
      const ok = isValidTagName(v) && (allowMember || !v.includes('.'));
      input.classList.toggle('invalid', !ok);
      return ok ? v : null;
    };
    input.addEventListener('input', err);
    input.addEventListener('change', () => {
      const v = err();
      if (v !== null && v !== value) onValid(v);
    });
    return input;
  }

  function operandInput(o: Operand, onValid: (o: Operand) => void, focus: boolean): HTMLInputElement {
    const text = 'tag' in o ? o.tag : String(o.value);
    const input = h('input', { type: 'text', value: text, list: 'tag-list', spellcheck: 'false', ...(focus ? { 'data-focus': '' } : {}) });
    const parse = (): Operand | null => {
      const v = input.value.trim();
      if (/^-?\d+(\.\d+)?$/.test(v)) return { value: parseFloat(v) };
      if (isValidTagName(v)) return { tag: v };
      return null;
    };
    input.addEventListener('input', () => input.classList.toggle('invalid', parse() === null));
    input.addEventListener('change', () => {
      const p = parse();
      if (p && input.value.trim() !== text) onValid(p);
    });
    return input;
  }

  /** Apply a change to the selected element in a fresh copy of the program. */
  function editSelected(fn: (el: Element) => void) {
    const sel = selection;
    if (!sel?.path) return;
    edit((p) => {
      const el = tryGetElement(p.rungs[sel.rung], sel.path);
      if (el) fn(el);
    });
  }

  function drawInspector() {
    inspector.replaceChildren(tagList());
    if (!selection) {
      inspector.append(h('p', { class: 'small' }, 'Click a rung or an instruction to select it, then use the palette on the left to add instructions.'));
      return;
    }
    const rung = program.rungs[selection.rung];
    const sel = selection;
    if (!sel.path) {
      const comment = h('textarea', { rows: '2', placeholder: 'What does this rung do?' });
      comment.value = rung.comment ?? '';
      comment.addEventListener('change', () => {
        edit((p) => {
          const c = comment.value.trim();
          if (c) p.rungs[sel.rung].comment = c;
          else delete p.rungs[sel.rung].comment;
        });
      });
      inspector.append(
        h('p', {}, h('strong', {}, `Rung ${sel.rung + 1}`)),
        field('Comment', comment),
        h(
          'div',
          { class: 'actions' },
          button('Move up', () => moveRung(-1)),
          button('Move down', () => moveRung(1)),
          button('Delete rung', () => deleteSelection(), { class: 'danger' }),
        ),
        h('p', { class: 'small' }, 'Palette buttons add to this rung: contacts go before the outputs, outputs at the end.'),
      );
      return;
    }
    const el = tryGetElement(rung, sel.path);
    if (!el) return;
    const actions = h('div', { class: 'actions' });
    actions.append(
      button('◀ Move', () => edit((p) => (selection = { rung: sel.rung, path: move(p.rungs[sel.rung], sel.path!, -1) })), { title: 'Move left' }),
      button('Move ▶', () => edit((p) => (selection = { rung: sel.rung, path: move(p.rungs[sel.rung], sel.path!, 1) })), { title: 'Move right' }),
      button('Branch around', () => {
        edit((p) => {
          const r = p.rungs[sel.rung];
          selection = { rung: sel.rung, path: wrapInBranch(r, sel.path!, newInstruction('XIC', p)) };
        });
        focusFirstField();
      }, { title: 'Put a parallel branch around this, so power can take either path (OR)' }),
    );
    const parPath = enclosingParallel(rung, sel.path);
    if (parPath) {
      actions.append(
        button('Add path', () => {
          edit((p) => {
            selection = { rung: sel.rung, path: addPath(p.rungs[sel.rung], parPath, newInstruction('XIC', p)) };
          });
          focusFirstField();
        }, { title: 'Add another path to the branch' }),
      );
    }
    actions.append(button('Delete', () => deleteSelection(), { class: 'danger', title: 'Delete (Del key)' }));

    if (el.kind === 'parallel') {
      inspector.append(h('p', {}, h('strong', {}, 'Branch'), ` with ${el.branches.length} paths. Power flows out if any path conducts.`), actions);
      return;
    }
    if (el.kind === 'series') return;

    const opSel = h('select', {});
    for (const op of SAME_KIND_OPS[el.kind]) opSel.append(h('option', { value: op }, op));
    opSel.value = el.op;
    opSel.addEventListener('change', () => editSelected((e) => ((e as Instruction).op = opSel.value as never)));
    const help = PALETTE.flatMap((g) => g.items).find((i) => i.op === el.op)?.help ?? '';
    inspector.append(field('Instruction', opSel), h('p', { class: 'small' }, help));

    switch (el.kind) {
      case 'contact':
      case 'coil':
      case 'reset':
        inspector.append(
          field(
            el.op === 'ONS' ? 'Storage bit' : el.kind === 'reset' ? 'Timer or counter' : 'Tag',
            tagInput(el.tag, (v) => editSelected((e) => ((e as typeof el).tag = v)), el.kind !== 'reset'),
            el.op === 'ONS' ? 'A spare bit the one-shot uses to remember the last scan.' : undefined,
          ),
        );
        break;
      case 'timer': {
        const pre = h('input', { type: 'number', min: '0', step: '0.1', value: String(el.preset / 1000) });
        pre.addEventListener('change', () => {
          const v = parseFloat(pre.value);
          if (v >= 0) editSelected((e) => ((e as typeof el).preset = Math.round(v * 1000)));
        });
        inspector.append(
          field('Timer name', tagInput(el.tag, (v) => editSelected((e) => ((e as typeof el).tag = v)), false)),
          field('Preset (seconds)', pre),
          h('p', { class: 'small' }, `Use ${el.tag}.DN, ${el.tag}.TT or ${el.tag}.EN on contacts, and ${el.tag}.ACC in comparisons.`),
        );
        break;
      }
      case 'counter': {
        const pre = h('input', { type: 'number', step: '1', value: String(el.preset) });
        pre.addEventListener('change', () => {
          const v = parseInt(pre.value, 10);
          if (!Number.isNaN(v)) editSelected((e) => ((e as typeof el).preset = v));
        });
        inspector.append(
          field('Counter name', tagInput(el.tag, (v) => editSelected((e) => ((e as typeof el).tag = v)), false)),
          field('Preset', pre),
          h('p', { class: 'small' }, `Use ${el.tag}.DN on contacts and ${el.tag}.ACC in comparisons.`),
        );
        break;
      }
      case 'compare':
        inspector.append(
          field('A', operandInput(el.a, (o) => editSelected((e) => ((e as typeof el).a = o)), true), 'A tag such as T1.ACC, or a number'),
          field('B', operandInput(el.b, (o) => editSelected((e) => ((e as typeof el).b = o)), false)),
        );
        break;
    }
    inspector.append(actions);
  }

  function moveRung(dir: -1 | 1) {
    const sel = selection;
    if (!sel) return;
    const to = sel.rung + dir;
    if (to < 0 || to >= program.rungs.length) return;
    edit((p) => {
      [p.rungs[sel.rung], p.rungs[to]] = [p.rungs[to], p.rungs[sel.rung]];
      selection = { rung: to, path: null };
    });
  }

  // ---------- I/O panels ----------
  let ioKey = '';
  const inputButtons = new Map<string, HTMLButtonElement>();
  const outputLamps = new Map<string, HTMLElement>();

  function buildIo() {
    const u = tagUsage(program);
    const key = JSON.stringify(u);
    if (key === ioKey) return;
    ioKey = key;
    inputsEl.replaceChildren();
    inputButtons.clear();
    if (!u.inputs.length) inputsEl.append(h('p', { class: 'small' }, 'Contacts whose tags no coil writes show up here.'));
    for (const tag of u.inputs) {
      const b = h('button', { type: 'button', class: 'chip input' }, tag);
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        pressInput(tag);
      });
      const lock = h('input', { type: 'checkbox' });
      lock.checked = isSwitch(tag);
      lock.addEventListener('change', () => {
        modeOverrides.set(tag, lock.checked);
        if (!lock.checked) sim.set(tag, false);
      });
      inputButtons.set(tag, b);
      inputsEl.append(h('span', { class: 'chip-wrap' }, b, h('label', { class: 'switch-label', title: 'Ticked: a switch that stays on when clicked. Unticked: a push button that is on only while held.' }, lock, 'switch')));
    }
    outputsEl.replaceChildren();
    outputLamps.clear();
    if (!u.outputs.length) outputsEl.append(h('p', { class: 'small' }, 'Coils show up here.'));
    for (const tag of u.outputs) {
      const l = h('span', { class: 'chip lamp' }, h('span', { class: 'bulb' }), tag);
      l.style.setProperty('--lamp', lampColour(tag));
      outputLamps.set(tag, l);
      outputsEl.append(l);
    }
  }

  function pressInput(tag: string) {
    if (isSwitch(tag)) {
      sim.set(tag, !sim.getBool(tag));
    } else {
      sim.set(tag, true);
      held.add(tag);
    }
    drawLive();
  }

  const onPointerUp = () => {
    if (!held.size) return;
    for (const t of held) sim.set(t, false);
    held.clear();
    drawLive();
  };
  window.addEventListener('pointerup', onPointerUp);

  function drawLive() {
    for (const [tag, b] of inputButtons) b.classList.toggle('on', sim.getBool(tag));
    for (const [tag, l] of outputLamps) l.classList.toggle('on', sim.getBool(tag));

    const u = tagUsage(program);
    blocksEl.replaceChildren();
    for (const t of u.timers) {
      const acc = sim.getNumber(`${t}.ACC`);
      const pre = sim.getNumber(`${t}.PRE`) || 1;
      blocksEl.append(meter(`${t}`, acc / pre, `${(acc / 1000).toFixed(1)} / ${(pre / 1000).toFixed(1)} s`, sim.getBool(`${t}.DN`)));
    }
    for (const c of u.counters) {
      const acc = sim.getNumber(`${c}.ACC`);
      const pre = sim.getNumber(`${c}.PRE`) || 1;
      blocksEl.append(meter(`${c}`, acc / pre, `${acc} / ${pre}`, sim.getBool(`${c}.DN`)));
    }
    tagsEl.replaceChildren(
      ...Object.entries(sim.snapshot()).map(([k, v]) =>
        h('tr', {}, h('td', {}, k), h('td', { class: v === true ? 'on' : '' }, String(v))),
      ),
    );
    timeEl.textContent = `${(sim.time / 1000).toFixed(1)} s`;
    ladder?.update();
  }

  let ladder: RenderedLadder | null = null;
  function drawDiagram() {
    ladder = renderLadder({
      program,
      sim,
      selection,
      onSelect: (s) => {
        selection = s;
        drawStatic();
      },
      isInput: (t) => inputButtons.has(t),
      onPressInput: pressInput,
    });
    diagram.replaceChildren(ladder.svg);
  }

  function meter(name: string, frac: number, text: string, done: boolean): HTMLElement {
    const bar = h('div', { class: 'bar' });
    bar.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
    return h('div', { class: done ? 'meter done' : 'meter' }, h('span', {}, name), h('div', { class: 'track' }, bar), h('small', {}, text));
  }

  function drawDiagnostics() {
    diagList.replaceChildren();
    for (const d of diagnose(program)) {
      const item = h('div', { class: `diag ${d.severity}` }, `Rung ${d.rung + 1}: ${d.message}`);
      item.addEventListener('click', () => {
        selection = { rung: d.rung, path: null };
        drawStatic();
      });
      diagList.append(item);
    }
  }

  function drawStatic() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    buildIo();
    drawInspector();
    drawDiagnostics();
    drawDiagram();
    drawLive();
  }

  // ---------- text, import and export ----------
  function textOf(p: Program): string {
    return formatProgram({ rungs: p.rungs.filter((r) => r.logic.items.length > 0) });
  }

  function openTextDialog() {
    const area = h('textarea', { spellcheck: 'false', rows: '14' });
    area.value = textOf(program);
    const err = h('div', { class: 'error' });
    const dlg = h('dialog', { class: 'text-dialog' });
    const apply = button('Apply', () => {
      try {
        const p = parseProgram(area.value);
        commit(() => {
          program = p;
          selection = p.rungs.length ? { rung: 0, path: null } : null;
        });
        dlg.close();
      } catch (e) {
        err.textContent = e instanceof LadderSyntaxError ? e.message : String(e);
      }
    }, { class: 'primary' });
    dlg.append(
      h('h2', {}, 'Program text'),
      h('p', { class: 'small' }, 'Instructions in a row are in series, [a,b] is a parallel branch, and ; ends a rung. Lines starting with // are rung comments.'),
      area,
      err,
      h('div', { class: 'actions' }, apply, button('Cancel', () => dlg.close())),
    );
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  function exportProgram() {
    const blob = new Blob([textOf(program) + '\n'], { type: 'text/plain' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'ladder-program.txt' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importFile() {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    try {
      const p = parseProgram(await f.text());
      commit(() => {
        program = p;
        selection = p.rungs.length ? { rung: 0, path: null } : null;
      });
      sim.reset();
    } catch (e) {
      alert(`Could not read ${f.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // ---------- keyboard ----------
  const onKeyDown = (ev: KeyboardEvent) => {
    const t = ev.target as HTMLElement;
    const typing = t.closest('input, textarea, select, dialog');
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !typing) {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && !typing && selection) {
      ev.preventDefault();
      deleteSelection();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  // ---------- run loop ----------
  const SCAN_MS = 10;
  let last = performance.now();
  let lastDraw = 0;
  let owed = 0; // simulated ms not yet scanned
  function frame(now: number) {
    const dt = Math.min(200, now - last);
    last = now;
    if (running) {
      owed += dt * speed;
      while (owed >= SCAN_MS) {
        sim.scan(SCAN_MS);
        owed -= SCAN_MS;
      }
    }
    if (now - lastDraw > 33) {
      lastDraw = now;
      drawLive();
    }
    rafId = requestAnimationFrame(frame);
  }

  let rafId = 0;
  setRunning(true);
  drawStatic();
  rafId = requestAnimationFrame(frame);

  return {
    getProgram: () => cloneProgram(program),
    setProgram(p: Program) {
      commit(() => {
        program = cloneProgram(p);
        selection = program.rungs.length ? { rung: 0, path: null } : null;
      });
      sim.reset();
      held.clear();
      drawLive();
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('keydown', onKeyDown);
      root.replaceChildren();
    },
  };
}

