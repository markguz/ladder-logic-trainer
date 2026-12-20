/** Example programs for the sandbox, in text form. */
export interface Example {
  name: string;
  source: string;
}

export const EXAMPLES: Example[] = [
  {
    name: 'Start/stop motor (seal-in)',
    source: `// Press Start to run the motor. The Motor contact keeps it running after you let go.
[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);`,
  },
  {
    name: 'Delayed start',
    source: `// Hold Start: the fan comes on after 3 seconds
XIC(Start)TON(Delay,3s);
XIC(Delay.DN)OTE(Fan);`,
  },
  {
    name: 'Flashing lamp',
    source: `// Two timers reset each other to make a 1 second on, 1 second off flasher
XIC(Enable)XIO(OffTime.DN)TON(OnTime,1s);
XIC(OnTime.DN)TON(OffTime,1s);
XIC(Enable)XIO(OnTime.DN)OTE(Lamp);`,
  },
  {
    name: 'Box counter',
    source: `// Each pulse on Sensor counts a box. After 5 boxes the batch is done.
XIC(Sensor)CTU(Boxes,5);
XIC(Boxes.DN)OTE(BatchDone);
XIC(ResetBtn)RES(Boxes);`,
  },
  {
    name: 'Traffic light',
    source: `// One 10 second timer drives the whole cycle; comparisons pick the lamp
XIC(Run)XIO(Cycle.DN)TON(Cycle,10s);
XIC(Run)LES(Cycle.ACC,5000)OTE(Green);
XIC(Run)GEQ(Cycle.ACC,5000)LES(Cycle.ACC,6500)OTE(Amber);
XIC(Run)GEQ(Cycle.ACC,6500)OTE(Red);`,
  },
  {
    name: 'Latch and unlatch',
    source: `// OTL turns Alarm on and it stays on until OTU turns it off
XIC(HighLevel)OTL(Alarm);
XIC(Acknowledge)XIO(HighLevel)OTU(Alarm);`,
  },
];
