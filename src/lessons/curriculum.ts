/**
 * The course. Every build lesson's solution must pass its tests and every
 * starter must fail them; curriculum.test.ts checks this.
 */
import type { SequenceStep, TagValue } from '../engine';
import type { Lesson, Unit } from './types';

/** Press and release a push button: two steps. */
function pulse(tag: string, label: string, expectAfter: Record<string, TagValue> = {}): SequenceStep[] {
  return [
    { label: `${label}: press ${tag}`, set: { [tag]: true } },
    { label: `${label}: release ${tag}`, set: { [tag]: false }, expect: expectAfter },
  ];
}

const sealInTests = (out: string): SequenceStep[] => [
  { label: 'Nothing pressed', expect: { [out]: false } },
  { label: 'Press Start', set: { Start: true }, expect: { [out]: true } },
  { label: 'Release Start', set: { Start: false }, wait: 200, expect: { [out]: true } },
  { label: 'Press Stop', set: { Stop: true }, expect: { [out]: false } },
  { label: 'Release Stop', set: { Stop: false }, wait: 200, expect: { [out]: false } },
  { label: 'Press Start and Stop together', set: { Start: true, Stop: true }, expect: { [out]: false } },
  { label: 'Release Stop while still holding Start', set: { Stop: false }, expect: { [out]: true } },
];

const basics: Lesson[] = [
  {
    id: 'rails-and-rungs',
    title: 'Rails, rungs and the scan',
    badge: 'Learn',
    intro: `A ladder diagram looks like a ladder: two vertical **rails** with horizontal **rungs** between them. Think of the left rail as the power supply. If power can flow from the left rail along a rung, the output at the end of that rung turns on.

A PLC doesn't really push electricity through your drawing. It runs a **scan** over and over, hundreds of times a second: read the inputs, solve every rung from top to bottom, then update the outputs.

The simplest rung has one **contact** and one **coil**:
- \`XIC\` (examine if closed) is drawn \`┤ ├\`. It passes power when its tag is ON.
- \`OTE\` (output energize) is drawn \`( )\`. Its tag turns ON while power reaches it, and OFF when it doesn't.

Every instruction has a **tag**: the name of the bit it reads or writes. Inputs like switches and outputs like lamps are just tags.`,
    exercise: {
      kind: 'build',
      brief: 'Make the lamp `Lamp` light whenever the switch `Switch` is on.',
      allowedOps: ['XIC', 'OTE'],
      inputModes: { Switch: true },
      requiredTags: ['Switch', 'Lamp'],
      tests: [
        { label: 'Switch off', expect: { Lamp: false } },
        { label: 'Switch on', set: { Switch: true }, expect: { Lamp: true } },
        { label: 'Switch off again', set: { Switch: false }, expect: { Lamp: false } },
      ],
      solution: 'XIC(Switch)OTE(Lamp);',
      hints: [
        'Click the empty rung to select it, then click XIC in the palette. Type Switch in the Tag box on the right and press Enter.',
        'Now click OTE and name it Lamp. Then flick Switch (in the Inputs panel or on the diagram) to try it before you press Check.',
      ],
    },
  },
  {
    id: 'normally-closed',
    title: 'Normally closed contacts',
    badge: 'Learn',
    intro: `\`XIO\` (examine if open) is the opposite of XIC. It is drawn \`┤/├\` and passes power when its tag is **OFF**.

The name comes from relay logic: it behaves like a contact that is closed until the coil it belongs to is energised. Use it whenever you want "do this while something is **not** happening".`,
    exercise: {
      kind: 'build',
      brief: 'A fridge light `Light` should be on while the door switch `DoorClosed` is OFF, that is, while the door is open.',
      allowedOps: ['XIC', 'XIO', 'OTE'],
      inputModes: { DoorClosed: true },
      requiredTags: ['DoorClosed', 'Light'],
      tests: [
        { label: 'Door open (DoorClosed off)', set: { DoorClosed: false }, expect: { Light: true } },
        { label: 'Door shut (DoorClosed on)', set: { DoorClosed: true }, expect: { Light: false } },
        { label: 'Door open again', set: { DoorClosed: false }, expect: { Light: true } },
      ],
      solution: 'XIO(DoorClosed)OTE(Light);',
      hints: ['You need one XIO contact on DoorClosed, then an OTE coil for Light.'],
    },
  },
  {
    id: 'series-and',
    title: 'AND: contacts in series',
    badge: 'Learn',
    intro: `Contacts placed one after another on a rung are in **series**. Power has to get through every one of them, so the output is on only when **all** the conditions are true. That is a logical **AND**.

You can mix XIC and XIO in series: "A is on AND B is off".`,
    exercise: {
      kind: 'build',
      brief: 'A hydraulic press `Press` may only run while the operator holds **both** `LeftHand` and `RightHand`, so their hands are safely out of the way.',
      allowedOps: ['XIC', 'XIO', 'OTE'],
      inputModes: { LeftHand: true, RightHand: true },
      requiredTags: ['LeftHand', 'RightHand', 'Press'],
      tests: [
        { label: 'Neither hand', expect: { Press: false } },
        { label: 'Left hand only', set: { LeftHand: true }, expect: { Press: false } },
        { label: 'Both hands', set: { RightHand: true }, expect: { Press: true } },
        { label: 'Right hand only', set: { LeftHand: false }, expect: { Press: false } },
      ],
      solution: 'XIC(LeftHand)XIC(RightHand)OTE(Press);',
      hints: ['Put two XIC contacts on the same rung, one for each hand, before the Press coil.'],
    },
  },
  {
    id: 'parallel-or',
    title: 'OR: parallel branches',
    badge: 'Learn',
    intro: `A **branch** gives power more than one path. If **any** path conducts, power gets through, so parallel paths make a logical **OR**.

To make a branch, select a contact and click **Branch around**. A new path appears below it with its own contact. Click **Add path** to add a third.`,
    exercise: {
      kind: 'build',
      brief: 'The hall light `HallLight` should be on if either `Switch1` (downstairs) or `Switch2` (upstairs) is on.',
      allowedOps: ['XIC', 'XIO', 'OTE'],
      inputModes: { Switch1: true, Switch2: true },
      requiredTags: ['Switch1', 'Switch2', 'HallLight'],
      tests: [
        { label: 'Both off', expect: { HallLight: false } },
        { label: 'Switch1 on', set: { Switch1: true }, expect: { HallLight: true } },
        { label: 'Both on', set: { Switch2: true }, expect: { HallLight: true } },
        { label: 'Switch2 only', set: { Switch1: false }, expect: { HallLight: true } },
        { label: 'Both off again', set: { Switch2: false }, expect: { HallLight: false } },
      ],
      solution: '[XIC(Switch1),XIC(Switch2)]OTE(HallLight);',
      hints: [
        'Start with XIC(Switch1) and OTE(HallLight). Then select the Switch1 contact and click Branch around.',
        'Rename the new contact on the lower path to Switch2.',
      ],
    },
  },
  {
    id: 'predict-basics',
    title: 'Read the rungs',
    badge: 'Predict',
    intro: `Reading ladder is as important as writing it. Trace each rung from the left rail: which paths can power take, and does it reach the coil?`,
    exercise: {
      kind: 'predict',
      program: `[XIC(A),XIC(B)]XIO(C)OTE(X);
XIC(A)XIC(C)OTE(Y);
XIO(A)XIO(B)OTE(Z);`,
      scenario: [{ label: 'A is ON, B is OFF, C is ON', set: { A: true, B: false, C: true } }],
      outputs: ['X', 'Y', 'Z'],
      explanation: `X: power gets through the A branch, but XIO(C) blocks it because C is on, so X is OFF. Y: A and C are both on, so Y is ON. Z: XIO(A) blocks because A is on, so Z is OFF.`,
    },
  },
];

const memory: Lesson[] = [
  {
    id: 'seal-in',
    title: 'The seal-in circuit',
    badge: 'Learn',
    intro: `Most machine buttons are **push buttons**: they are ON only while you hold them. So how does a motor keep running after you let go of Start?

The answer is the **seal-in** (or latching) circuit. Put a contact for the motor's own coil in parallel with Start. Once the motor is on, that contact keeps the rung powered even after Start is released. A normally closed Stop contact in series breaks the seal.

In these lessons Stop is a normally open button wired to an input, so its tag is ON while pressed. That's why the rung uses \`XIO(Stop)\`.`,
    exercise: {
      kind: 'build',
      brief: '`Start` and `Stop` are push buttons. Make `Motor` start when Start is pressed, keep running after Start is released, and stop when Stop is pressed. If both are pressed, Stop must win.',
      allowedOps: ['XIC', 'XIO', 'OTE'],
      inputModes: { Start: false, Stop: false },
      requiredTags: ['Start', 'Stop', 'Motor'],
      tests: sealInTests('Motor'),
      solution: '[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);',
      hints: [
        'Build XIC(Start), XIO(Stop), OTE(Motor) on one rung first. Try it: the motor stops as soon as you let go of Start.',
        'Now select the Start contact, click Branch around, and name the new contact Motor. That contact is the seal.',
      ],
    },
  },
  {
    id: 'fix-conveyor',
    title: 'Fix the conveyor',
    badge: 'Fix it',
    intro: `Someone wrote this conveyor rung, but the conveyor never starts. Press Start and watch where the power stops on the diagram.`,
    exercise: {
      kind: 'build',
      brief: 'Fix the rung so `Conveyor` behaves like the motor in the last lesson: Start (push button) starts it, it keeps running, and Stop (push button) stops it.',
      starter: '[XIC(Start),XIC(Conveyor)]XIC(Stop)OTE(Conveyor);',
      allowedOps: ['XIC', 'XIO', 'OTE'],
      inputModes: { Start: false, Stop: false },
      requiredTags: ['Start', 'Stop', 'Conveyor'],
      tests: sealInTests('Conveyor'),
      solution: '[XIC(Start),XIC(Conveyor)]XIO(Stop)OTE(Conveyor);',
      hints: ['Look at the Stop contact. Power only passes it while Stop is pressed.', 'Select the Stop contact and change its instruction from XIC to XIO.'],
    },
  },
  {
    id: 'latch-unlatch',
    title: 'Latch and unlatch',
    badge: 'Learn',
    intro: `\`OTL\` (output latch, drawn \`(L)\`) turns its bit ON when power reaches it, and then **leaves it on** even when the rung goes false. \`OTU\` (output unlatch, \`(U)\`) turns the bit OFF.

Unlike OTE, these are usually used in pairs, on different rungs. They're handy for alarms and anything that must stay set until someone deals with it.`,
    exercise: {
      kind: 'build',
      brief: '`Alarm` must turn on when `HighLevel` comes on, and stay on after the level drops. Pressing `Ack` (a push button) clears it, but only once HighLevel is off again.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'OTL', 'OTU'],
      inputModes: { HighLevel: true, Ack: false },
      requiredTags: ['HighLevel', 'Ack', 'Alarm'],
      tests: [
        { label: 'Normal level', expect: { Alarm: false } },
        { label: 'HighLevel comes on', set: { HighLevel: true }, expect: { Alarm: true } },
        { label: 'Ack pressed while still high', set: { Ack: true }, expect: { Alarm: true } },
        { label: 'Ack released', set: { Ack: false }, expect: { Alarm: true } },
        { label: 'Level drops', set: { HighLevel: false }, wait: 200, expect: { Alarm: true } },
        ...pulse('Ack', 'Acknowledge', { Alarm: false }),
      ],
      solution: 'XIC(HighLevel)OTL(Alarm);\nXIC(Ack)XIO(HighLevel)OTU(Alarm);',
      hints: [
        'Rung 1: XIC(HighLevel) then OTL(Alarm). Add a second rung with + New rung.',
        'Rung 2: XIC(Ack), XIO(HighLevel), then OTU(Alarm).',
      ],
    },
  },
  {
    id: 'predict-double-coil',
    title: 'The double coil trap',
    badge: 'Predict',
    intro: `Remember the scan: rungs are solved top to bottom, and each OTE writes its bit every single scan. What happens when two rungs drive the same OTE coil?`,
    exercise: {
      kind: 'predict',
      program: `// Q is driven twice. The diagnostics panel warns about this.
XIC(A)OTE(Q);
XIC(B)OTE(Q);`,
      scenario: [{ label: 'A is ON, B is OFF', set: { A: true, B: false } }],
      outputs: ['Q'],
      explanation: `Rung 1 sets Q ON, but rung 2 runs later in the same scan and sets Q OFF because B is off. The last write wins, so Q is OFF. To turn Q on from A or B, use one rung with a branch: [XIC(A),XIC(B)]OTE(Q).`,
    },
  },
  {
    id: 'push-on-push-off',
    title: 'Push on, push off',
    badge: 'Challenge',
    intro: `\`ONS\` (one-shot) passes power for **one scan only**, when the power reaching it goes from OFF to ON. It needs a spare storage bit to remember what it saw last scan.

Without a one-shot, anything that "flips" on a button would flip every scan, hundreds of times a second, for as long as the button is held.`,
    exercise: {
      kind: 'build',
      brief: 'Each press of the push button `Button` should flip `Lamp`: the first press turns it on, the next turns it off, and so on. Holding the button must not make it flicker.',
      allowedOps: ['XIC', 'XIO', 'ONS', 'OTE', 'OTL', 'OTU'],
      inputModes: { Button: false },
      requiredTags: ['Button', 'Lamp'],
      tests: [
        { label: 'Start off', expect: { Lamp: false } },
        { label: 'Press Button', set: { Button: true }, expect: { Lamp: true } },
        { label: 'Keep holding Button', wait: 300, expect: { Lamp: true } },
        { label: 'Release Button', set: { Button: false }, expect: { Lamp: true } },
        { label: 'Press again', set: { Button: true }, expect: { Lamp: false } },
        { label: 'Keep holding', wait: 300, expect: { Lamp: false } },
        { label: 'Release', set: { Button: false }, expect: { Lamp: false } },
        ...pulse('Button', 'Third press', { Lamp: true }),
      ],
      solution: `XIC(Button)ONS(ButtonMem)OTE(Pulse);
[XIC(Pulse)XIO(Lamp),XIO(Pulse)XIC(Lamp)]OTE(Lamp);`,
      hints: [
        'Rung 1: XIC(Button), ONS(ButtonMem), OTE(Pulse). Pulse is now ON for exactly one scan per press.',
        'Rung 2 should make Lamp = Pulse XOR Lamp: one path XIC(Pulse) XIO(Lamp), another path XIO(Pulse) XIC(Lamp), into OTE(Lamp).',
      ],
    },
  },
];

const timers: Lesson[] = [
  {
    id: 'on-delay',
    title: 'On-delay timer (TON)',
    badge: 'Learn',
    intro: `A \`TON\` timer counts up while its rung is true. Its accumulator \`.ACC\` grows until it reaches the preset \`.PRE\`, and then the done bit \`.DN\` turns ON. If the rung goes false, the timer resets to zero straight away.

You use the timer's bits on contacts elsewhere: \`XIC(T1.DN)\` passes power once timer T1 is done. \`.TT\` (timer timing) is on while it counts, and \`.EN\` (enabled) follows the rung.`,
    exercise: {
      kind: 'build',
      brief: '`Fan` should come on 3 seconds after the switch `Start` is turned on, and go off as soon as Start is turned off.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'TON'],
      inputModes: { Start: true },
      requiredTags: ['Start', 'Fan'],
      tests: [
        { label: 'Start on, 2.9 s later', set: { Start: true }, wait: 2900, expect: { Fan: false } },
        { label: 'At 3.1 s', wait: 200, expect: { Fan: true } },
        { label: 'Start off', set: { Start: false }, expect: { Fan: false } },
        { label: 'Start on again, 1 s later', set: { Start: true }, wait: 1000, expect: { Fan: false } },
      ],
      solution: 'XIC(Start)TON(T1,3s);\nXIC(T1.DN)OTE(Fan);',
      hints: ['Rung 1: XIC(Start) then a TON with a 3 second preset.', 'Rung 2: XIC on the timer\'s done bit (for example T1.DN), then OTE(Fan).'],
    },
  },
  {
    id: 'off-delay',
    title: 'Off-delay timer (TOF)',
    badge: 'Learn',
    intro: `A \`TOF\` is the mirror image of a TON. Its \`.DN\` bit turns ON the moment the rung goes true, and stays on for the preset time **after** the rung goes false.

It's perfect for "keep running for a while afterwards": cooling fans, stair lights, purge cycles.`,
    exercise: {
      kind: 'build',
      brief: 'The stair light `Light` comes on while the motion sensor `Motion` is on, and stays on for 5 seconds after motion stops.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'TON', 'TOF'],
      inputModes: { Motion: true },
      requiredTags: ['Motion', 'Light'],
      tests: [
        { label: 'No motion', expect: { Light: false } },
        { label: 'Motion', set: { Motion: true }, expect: { Light: true } },
        { label: 'Motion stops, 4.9 s later', set: { Motion: false }, wait: 4900, expect: { Light: true } },
        { label: 'At 5.1 s', wait: 200, expect: { Light: false } },
        { label: 'Motion again', set: { Motion: true }, expect: { Light: true } },
      ],
      solution: 'XIC(Motion)TOF(T1,5s);\nXIC(T1.DN)OTE(Light);',
      hints: ['Use a TOF with a 5 second preset, driven by XIC(Motion).', 'Then light the lamp from the TOF\'s done bit.'],
    },
  },
  {
    id: 'start-warning',
    title: 'Start-up warning horn',
    badge: 'Challenge',
    intro: `Real machines often sound a horn when they start, so anyone nearby knows to stand clear. Combine a seal-in circuit with a TON, and use XIO on the timer's done bit for "until the timer finishes".`,
    exercise: {
      kind: 'build',
      brief: 'Build a Start/Stop seal-in for `Motor` (both push buttons). For the first 2 seconds after the motor starts, `Horn` must sound. It must sound again every time the motor is restarted.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'TON'],
      inputModes: { Start: false, Stop: false },
      requiredTags: ['Start', 'Stop', 'Motor', 'Horn'],
      tests: [
        { label: 'Press Start', set: { Start: true }, expect: { Motor: true, Horn: true } },
        { label: 'Release Start, 1.8 s in', set: { Start: false }, wait: 1800, expect: { Motor: true, Horn: true } },
        { label: 'After 2 s', wait: 300, expect: { Motor: true, Horn: false } },
        { label: 'Press Stop', set: { Stop: true }, expect: { Motor: false, Horn: false } },
        { label: 'Release Stop', set: { Stop: false }, expect: { Motor: false, Horn: false } },
        { label: 'Press Start again', set: { Start: true }, expect: { Motor: true, Horn: true } },
      ],
      solution: `[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);
XIC(Motor)TON(HornTimer,2s);
XIC(Motor)XIO(HornTimer.DN)OTE(Horn);`,
      hints: [
        'Rung 1 is the seal-in from earlier. Rung 2: XIC(Motor) drives a 2 second TON.',
        'Rung 3: Horn is on while the motor runs AND the timer is not done yet: XIC(Motor), XIO(timer.DN), OTE(Horn).',
      ],
    },
  },
  {
    id: 'flasher',
    title: 'Build a flasher',
    badge: 'Challenge',
    intro: `Two timers can drive each other in a loop: the first times the ON part, the second times the OFF part, and when the second one finishes it resets the first. This is one of the most common patterns in ladder logic.`,
    exercise: {
      kind: 'build',
      brief: 'While the switch `Enable` is on, `Lamp` flashes: on for 1 second, then off for 1 second, repeating, starting with on. When Enable is off the lamp is off.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'TON'],
      inputModes: { Enable: true },
      requiredTags: ['Enable', 'Lamp'],
      tests: [
        { label: 'Enable on, 0.5 s', set: { Enable: true }, wait: 500, expect: { Lamp: true } },
        { label: 'At 1.5 s', wait: 1000, expect: { Lamp: false } },
        { label: 'At 2.5 s', wait: 1000, expect: { Lamp: true } },
        { label: 'At 3.5 s', wait: 1000, expect: { Lamp: false } },
        { label: 'At 4.5 s', wait: 1000, expect: { Lamp: true } },
        { label: 'Enable off', set: { Enable: false }, wait: 100, expect: { Lamp: false } },
      ],
      solution: `XIC(Enable)XIO(OffTime.DN)TON(OnTime,1s);
XIC(OnTime.DN)TON(OffTime,1s);
XIC(Enable)XIO(OnTime.DN)OTE(Lamp);`,
      hints: [
        'Timer OnTime runs while Enable is on and OffTime is not done. Timer OffTime runs once OnTime is done.',
        'When OffTime finishes, it breaks OnTime\'s rung, which resets both. The lamp is on while Enable is on and OnTime is not yet done.',
      ],
    },
  },
  {
    id: 'retentive',
    title: 'Retentive timer (RTO)',
    badge: 'Learn',
    intro: `An \`RTO\` times like a TON, but when its rung goes false it **keeps** its accumulated time instead of resetting. Only a \`RES\` instruction clears it.

That makes it a running-hours meter: total up how long something has run across many starts and stops.`,
    exercise: {
      kind: 'build',
      brief: '`Pump` is an input that is ON while the pump is running (the check switches it, so don\'t give it a coil). Once the pump has run for 5 seconds in total, even across several runs, turn on `Service`. Service stays on whether the pump is running or stopped, until `ServiceDone` (a push button) is pressed. Pressing it, at any time, clears the light and the running time so the count starts again from zero.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'TON', 'RTO', 'RES'],
      inputModes: { Pump: true, ServiceDone: false },
      requiredTags: ['Pump', 'Service', 'ServiceDone'],
      tests: [
        { label: 'Pump runs 3 s', set: { Pump: true }, wait: 3000, expect: { Service: false } },
        { label: 'Pump stops for 2 s', set: { Pump: false }, wait: 2000, expect: { Service: false } },
        { label: 'Pump runs another 1.9 s', set: { Pump: true }, wait: 1900, expect: { Service: false } },
        { label: 'Total passes 5 s', wait: 200, expect: { Service: true } },
        { label: 'Pump keeps running', wait: 500, expect: { Service: true } },
        { label: 'Pump stops: Service stays on', set: { Pump: false }, wait: 500, expect: { Service: true } },
        { label: 'Pump starts again: Service still on', set: { Pump: true }, wait: 500, expect: { Service: true } },
        { label: 'Press ServiceDone while the pump runs', set: { ServiceDone: true }, wait: 100, expect: { Service: false } },
        { label: 'Release ServiceDone', set: { ServiceDone: false }, expect: { Service: false } },
        { label: 'Pump runs 4.8 s after the service', wait: 4800, expect: { Service: false } },
        { label: 'Pump stops before reaching 5 s again', set: { Pump: false }, wait: 1000, expect: { Service: false } },
        { label: 'Pump runs 0.4 s more: 5 s total since the service', set: { Pump: true }, wait: 400, expect: { Service: true } },
      ],
      solution: `XIC(Pump)RTO(RunTime,5s);
XIC(RunTime.DN)OTE(Service);
XIC(ServiceDone)RES(RunTime);`,
      hints: ['XIC(Pump) drives an RTO with a 5 second preset. Its DN bit lights Service.', 'Add a rung: XIC(ServiceDone) then RES on your RTO.'],
    },
  },
];

const counters: Lesson[] = [
  {
    id: 'count-up',
    title: 'Counting up (CTU)',
    badge: 'Learn',
    intro: `A \`CTU\` adds 1 to its accumulator \`.ACC\` each time its rung goes from false to true. Holding the rung true doesn't count again. When ACC reaches the preset, \`.DN\` turns on. Use \`RES\` to put it back to zero.`,
    exercise: {
      kind: 'build',
      brief: 'Each pulse on `Sensor` is a box going past. After 5 boxes, turn on `Full`. The push button `Reset` clears the count.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'CTU', 'RES'],
      inputModes: { Sensor: false, Reset: false },
      requiredTags: ['Sensor', 'Full', 'Reset'],
      tests: [
        ...[1, 2, 3, 4].flatMap((n) => pulse('Sensor', `Box ${n}`, { Full: false })),
        ...pulse('Sensor', 'Box 5', { Full: true }),
        ...pulse('Reset', 'Reset', { Full: false }),
        ...pulse('Sensor', 'One box after reset', { Full: false }),
      ],
      solution: 'XIC(Sensor)CTU(Boxes,5);\nXIC(Boxes.DN)OTE(Full);\nXIC(Reset)RES(Boxes);',
      hints: ['XIC(Sensor) drives a CTU with preset 5. Its DN bit lights Full.', 'A third rung: XIC(Reset), RES on your counter.'],
    },
  },
  {
    id: 'car-park',
    title: 'Car park counter',
    badge: 'Learn',
    intro: `\`CTD\` subtracts 1 on each false-to-true transition. Point a CTU and a CTD at the **same** counter and it tracks a quantity that goes up and down.

Comparison instructions such as \`GEQ\` (greater than or equal) pass power when the comparison is true. \`GEQ(Cars.ACC,3)\` passes power when the counter holds 3 or more.`,
    exercise: {
      kind: 'build',
      brief: '`Entry` and `Exit` pulse once per car. `FullSign` lights while 3 or more cars are inside.',
      allowedOps: ['XIC', 'XIO', 'OTE', 'CTU', 'CTD', 'RES', 'EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ'],
      inputModes: { Entry: false, Exit: false },
      requiredTags: ['Entry', 'Exit', 'FullSign'],
      tests: [
        ...pulse('Entry', 'Car 1 in', { FullSign: false }),
        ...pulse('Entry', 'Car 2 in', { FullSign: false }),
        ...pulse('Entry', 'Car 3 in', { FullSign: true }),
        ...pulse('Exit', 'A car leaves', { FullSign: false }),
        ...pulse('Entry', 'Another car in', { FullSign: true }),
        ...pulse('Entry', 'And one more', { FullSign: true }),
      ],
      solution: 'XIC(Entry)CTU(Cars,3);\nXIC(Exit)CTD(Cars,3);\nGEQ(Cars.ACC,3)OTE(FullSign);',
      hints: ['One CTU on Entry and one CTD on Exit, both using the same counter name.', 'Then GEQ(counter.ACC, 3) into OTE(FullSign).'],
    },
  },
  {
    id: 'traffic-light',
    title: 'Traffic light',
    badge: 'Challenge',
    intro: `One timer can run a whole sequence. Let it run a full cycle and reset itself with its own done bit, then use comparisons on \`.ACC\` to decide which step you're in. \`LES\` is "less than".`,
    exercise: {
      kind: 'build',
      brief: 'While the switch `Run` is on: `Green` for 5 seconds, then `Amber` for 2 seconds, then `Red` for 3 seconds, and repeat. Only one lamp at a time. All lamps off when Run is off.',
      inputModes: { Run: true },
      requiredTags: ['Run', 'Green', 'Amber', 'Red'],
      tests: [
        { label: 'Run on, 1 s', set: { Run: true }, wait: 1000, expect: { Green: true, Amber: false, Red: false } },
        { label: 'At 4.5 s', wait: 3500, expect: { Green: true, Amber: false, Red: false } },
        { label: 'At 5.5 s', wait: 1000, expect: { Green: false, Amber: true, Red: false } },
        { label: 'At 6.8 s', wait: 1300, expect: { Green: false, Amber: true, Red: false } },
        { label: 'At 7.5 s', wait: 700, expect: { Green: false, Amber: false, Red: true } },
        { label: 'At 9.5 s', wait: 2000, expect: { Green: false, Amber: false, Red: true } },
        { label: 'At 10.5 s, next cycle', wait: 1000, expect: { Green: true, Amber: false, Red: false } },
        { label: 'Run off', set: { Run: false }, expect: { Green: false, Amber: false, Red: false } },
      ],
      solution: `XIC(Run)XIO(Cycle.DN)TON(Cycle,10s);
XIC(Run)LES(Cycle.ACC,5000)OTE(Green);
XIC(Run)GEQ(Cycle.ACC,5000)LES(Cycle.ACC,7000)OTE(Amber);
XIC(Run)GEQ(Cycle.ACC,7000)OTE(Red);`,
      hints: [
        'Rung 1: XIC(Run), XIO(Cycle.DN), TON(Cycle) with a 10 second preset. The XIO makes it restart itself.',
        'Green: ACC below 5000. Amber: ACC at least 5000 and below 7000. Red: ACC at least 7000. Put XIC(Run) on each lamp rung too.',
      ],
    },
  },
  {
    id: 'predict-counter',
    title: 'Read the counter',
    badge: 'Predict',
    intro: `Counters count transitions, not time. Work out the accumulator first, then each output.`,
    exercise: {
      kind: 'predict',
      program: `XIC(Pb)CTU(C1,3);
XIC(C1.DN)OTE(Done);
GRT(C1.ACC,1)OTE(More);
EQU(C1.ACC,0)OTE(Empty);`,
      scenario: [
        { label: 'Press and hold Pb for 2 seconds', set: { Pb: true }, wait: 2000 },
        { label: 'Release Pb', set: { Pb: false } },
        { label: 'Press Pb again', set: { Pb: true } },
        { label: 'Release Pb', set: { Pb: false } },
      ],
      outputs: ['Done', 'More', 'Empty'],
      explanation: `Holding Pb only counts once, so after two presses C1.ACC is 2. Done needs 3, so it is OFF. More (ACC > 1) is ON. Empty (ACC = 0) is OFF.`,
    },
  },
  {
    id: 'tank-filler',
    title: 'Final challenge: tank filler',
    badge: 'Challenge',
    intro: `Time to put it all together. Level sensors are switches: \`LowLevel\` is on while the tank is nearly empty, and \`HighLevel\` is on while it is full.`,
    exercise: {
      kind: 'build',
      brief: 'While the switch `Auto` is on, start `Pump` when `LowLevel` comes on and keep it running until `HighLevel` comes on. Turning Auto off stops the pump. Count each fill, and after 3 fills light `ServiceLamp`.',
      inputModes: { Auto: true, LowLevel: true, HighLevel: true },
      requiredTags: ['Auto', 'LowLevel', 'HighLevel', 'Pump', 'ServiceLamp'],
      tests: [
        { label: 'Auto on, tank half full', set: { Auto: true }, expect: { Pump: false } },
        { label: 'Level drops low', set: { LowLevel: true }, expect: { Pump: true } },
        { label: 'Level rises off the low sensor', set: { LowLevel: false }, wait: 500, expect: { Pump: true } },
        { label: 'Tank full', set: { HighLevel: true }, expect: { Pump: false, ServiceLamp: false } },
        { label: 'Level drops off high', set: { HighLevel: false }, wait: 500, expect: { Pump: false } },
        { label: 'Fill 2 starts', set: { LowLevel: true }, expect: { Pump: true } },
        { label: 'Auto off', set: { Auto: false }, expect: { Pump: false } },
        { label: 'Auto on again', set: { Auto: true }, expect: { Pump: true } },
        { label: 'Fill 2 completes', set: { LowLevel: false, HighLevel: true }, expect: { Pump: false, ServiceLamp: false } },
        { label: 'Level drops', set: { HighLevel: false }, expect: { Pump: false } },
        { label: 'Fill 3 starts', set: { LowLevel: true }, expect: { Pump: true } },
        { label: 'Fill 3 completes', set: { LowLevel: false, HighLevel: true }, expect: { Pump: false, ServiceLamp: true } },
      ],
      solution: `[XIC(LowLevel),XIC(Pump)]XIO(HighLevel)XIC(Auto)OTE(Pump);
XIC(HighLevel)CTU(Fills,3);
XIC(Fills.DN)OTE(ServiceLamp);`,
      hints: [
        'The pump rung is a seal-in: LowLevel starts it, the Pump contact holds it, and XIO(HighLevel) and XIC(Auto) can break it.',
        'Count fills on HighLevel coming on (CTU), and light ServiceLamp from the counter\'s DN bit. Counting starts of the pump would double count the restart after Auto off.',
      ],
    },
  },
];

export const CURRICULUM: Unit[] = [
  { title: 'Basics', lessons: basics },
  { title: 'Memory', lessons: memory },
  { title: 'Timers', lessons: timers },
  { title: 'Counters and comparisons', lessons: counters },
];

export const ALL_LESSONS: Lesson[] = CURRICULUM.flatMap((u) => u.lessons);

export function findLesson(id: string): { lesson: Lesson; index: number; unit: Unit } | null {
  const index = ALL_LESSONS.findIndex((l) => l.id === id);
  if (index === -1) return null;
  const lesson = ALL_LESSONS[index];
  return { lesson, index, unit: CURRICULUM.find((u) => u.lessons.includes(lesson))! };
}
