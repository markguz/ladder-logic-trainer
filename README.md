# Ladder Logic Trainer

A browser-based tool for learning and practising PLC [ladder logic](https://en.wikipedia.org/wiki/Ladder_logic): guided lessons, challenges that check your answer, and a free sandbox with live power flow.

## Status

| Step | What | State |
| --- | --- | --- |
| 1 | Simulation engine (scan cycle, contacts, coils, latches, timers, counters, comparisons) | Done |
| 2 | Sandbox editor with live power flow | Done |
| 3 | Lessons and challenges | Done |
| 4 | Instruction reference, polish | Next |

Live at **https://markguz.github.io/ladder-logic-trainer/**.

## Lessons

The **Learn** tab has 20 lessons in four units (basics, memory, timers, counters and comparisons). Each explains one idea, then asks you to build a program, fix a broken one, or predict what a program does. Build answers are checked by running your program against a scripted sequence of inputs and showing which step failed and why. Hints and a worked solution are available, and progress is saved in the browser.

Lessons live in `src/lessons/curriculum.ts`. `curriculum.test.ts` checks that every solution passes its own test and every starter program fails it.

## Using the sandbox

- Click a rung or an instruction to select it, then click a palette button to add an instruction. Contacts go before outputs, outputs at the end.
- With an instruction selected, the panel on the right lets you change its tag, preset or operands, move it, delete it, put a **branch around** it (an OR path) or **add a path** to an existing branch.
- Inputs appear automatically for any contact tag that no coil writes. Press and hold one to push it like a button, or tick its box to make it a switch.
- Green wires carry power. Timers and counters show their accumulated value and bits live.
- Undo/redo with Ctrl+Z and Ctrl+Shift+Z. Your program is saved in the browser; **Export** and **Import** use the text format below.

## Instructions supported

Mnemonics follow the Allen-Bradley / Logix convention used by most teaching material.

| Group | Instructions |
| --- | --- |
| Contacts | `XIC` (normally open), `XIO` (normally closed), `ONS` (one-shot) |
| Coils | `OTE` (energize), `OTL` (latch), `OTU` (unlatch) |
| Timers | `TON` (on delay), `TOF` (off delay), `RTO` (retentive) with `.EN .TT .DN .PRE .ACC` |
| Counters | `CTU`, `CTD` with `.CU .CD .DN .PRE .ACC` |
| Reset | `RES` |
| Compare | `EQU NEQ GRT GEQ LES LEQ` |

## Text format

Programs can be written as text, modelled on Logix neutral text:

```
// Start/stop motor with a seal-in contact
[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);
XIC(Motor)TON(T1,2s);
XIC(T1.DN)OTE(Fan);
```

Instructions in a row are in series, `[a,b]` is a parallel branch, and `;` ends a rung.

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # engine unit tests
npm run build    # type-check and build to dist/
```

The engine lives in `src/engine/` and has no DOM dependencies. The sandbox editor is in `src/editor/`: `model.ts` (editing operations), `layout.ts` (grid layout), `render.ts` (SVG drawing) and `app.ts` (UI).
