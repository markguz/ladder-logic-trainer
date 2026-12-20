/**
 * Temporary text playground for the engine. The graphical sandbox editor
 * replaces this in step 2 of the plan.
 */
import './style.css';
import { LadderSyntaxError, Simulator, diagnose, parseProgram, tagUsage } from './engine';

const EXAMPLE = `// Start/stop motor with a seal-in contact
[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);
// Fan starts 2 seconds after the motor
XIC(Motor)TON(T1,2s);
XIC(T1.DN)OTE(Fan);`;

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
<main>
  <h1>Ladder Logic Trainer</h1>
  <p class="note">Early preview: type a program in text form, then click inputs to toggle them. The drag-and-drop editor and lessons are on the way.</p>
  <textarea id="src" spellcheck="false"></textarea>
  <div id="msg"></div>
  <h3>Inputs</h3><div class="row" id="inputs"></div>
  <h3>Outputs</h3><div class="row" id="outputs"></div>
  <h3>Tags</h3><pre id="tags"></pre>
</main>`;

const src = app.querySelector<HTMLTextAreaElement>('#src')!;
const msg = app.querySelector<HTMLDivElement>('#msg')!;
const inputsEl = app.querySelector<HTMLDivElement>('#inputs')!;
const outputsEl = app.querySelector<HTMLDivElement>('#outputs')!;
const tagsEl = app.querySelector<HTMLPreElement>('#tags')!;

let sim: Simulator | null = null;

function load() {
  msg.replaceChildren();
  inputsEl.replaceChildren();
  try {
    const program = parseProgram(src.value);
    sim = new Simulator(program);
    for (const d of diagnose(program)) {
      const p = document.createElement('div');
      p.className = d.severity === 'error' ? 'error' : 'warn';
      p.textContent = `Rung ${d.rung + 1}: ${d.message}`;
      msg.append(p);
    }
    for (const tag of tagUsage(program).inputs) {
      const b = document.createElement('button');
      b.textContent = tag;
      b.addEventListener('click', () => {
        sim?.set(tag, !sim.getBool(tag));
        b.classList.toggle('on', sim?.getBool(tag));
      });
      inputsEl.append(b);
    }
  } catch (e) {
    sim = null;
    const p = document.createElement('div');
    p.className = 'error';
    p.textContent = e instanceof LadderSyntaxError ? e.message : String(e);
    msg.append(p);
  }
}

function render() {
  if (!sim) return;
  outputsEl.replaceChildren(
    ...tagUsage(sim.program).outputs.map((tag) => {
      const s = document.createElement('span');
      s.className = sim!.getBool(tag) ? 'lamp on' : 'lamp';
      s.textContent = tag;
      return s;
    }),
  );
  tagsEl.textContent = Object.entries(sim.snapshot())
    .map(([k, v]) => `${k} = ${v}`)
    .join('\n');
}

let last = performance.now();
function tick(now: number) {
  const dt = Math.min(250, now - last);
  last = now;
  sim?.scan(dt);
  render();
  requestAnimationFrame(tick);
}

src.value = EXAMPLE;
src.addEventListener('input', load);
load();
requestAnimationFrame(tick);
