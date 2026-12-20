# Ladder Logic Trainer

A browser-based tool for learning and practising PLC [ladder logic](https://en.wikipedia.org/wiki/Ladder_logic): guided lessons, challenges that check your answer, and a free sandbox with live power flow.

## Status

| Step | What | State |
| --- | --- | --- |
| 1 | Simulation engine (scan cycle, contacts, coils, latches, timers, counters, comparisons) | Done |
| 2 | Sandbox editor with live power flow | Next |
| 3 | Lessons and challenges | Planned |
| 4 | Hints, instruction reference, GitHub Pages deploy | Planned |

Right now the page is a text playground for the engine.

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

The engine lives in `src/engine/` and has no DOM dependencies.
