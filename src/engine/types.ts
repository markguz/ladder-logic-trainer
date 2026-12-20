/**
 * Core data model for ladder programs.
 *
 * Mnemonics follow the Allen-Bradley / Logix convention, which most
 * introductory ladder logic material uses:
 *
 *   XIC  examine if closed   (normally open contact)
 *   XIO  examine if open     (normally closed contact)
 *   ONS  one-shot            (passes power for one scan on a rising edge)
 *   OTE  output energize     (coil)
 *   OTL  output latch        (set)
 *   OTU  output unlatch      (reset)
 *   TON  timer on delay
 *   TOF  timer off delay
 *   RTO  retentive timer on
 *   CTU  count up
 *   CTD  count down
 *   RES  reset a timer or counter
 *   EQU NEQ GRT GEQ LES LEQ   comparisons
 */

export type ContactOp = 'XIC' | 'XIO' | 'ONS';
export type CoilOp = 'OTE' | 'OTL' | 'OTU';
export type TimerOp = 'TON' | 'TOF' | 'RTO';
export type CounterOp = 'CTU' | 'CTD';
export type CompareOp = 'EQU' | 'NEQ' | 'GRT' | 'GEQ' | 'LES' | 'LEQ';
export type Opcode = ContactOp | CoilOp | TimerOp | CounterOp | 'RES' | CompareOp;

/** A comparison operand: either a tag name or a literal number. */
export type Operand = { tag: string } | { value: number };

export interface ContactInstr {
  kind: 'contact';
  op: ContactOp;
  /** Bit to examine (for ONS, the storage bit that remembers the last state). */
  tag: string;
}

export interface CoilInstr {
  kind: 'coil';
  op: CoilOp;
  tag: string;
}

export interface TimerInstr {
  kind: 'timer';
  op: TimerOp;
  /** Timer name, e.g. "T1". Its members are T1.EN, T1.TT, T1.DN, T1.PRE, T1.ACC. */
  tag: string;
  /** Preset in milliseconds. */
  preset: number;
}

export interface CounterInstr {
  kind: 'counter';
  op: CounterOp;
  /** Counter name, e.g. "C1". Its members are C1.CU, C1.CD, C1.DN, C1.PRE, C1.ACC. */
  tag: string;
  preset: number;
}

export interface ResetInstr {
  kind: 'reset';
  op: 'RES';
  /** Timer or counter name to reset. */
  tag: string;
}

export interface CompareInstr {
  kind: 'compare';
  op: CompareOp;
  a: Operand;
  b: Operand;
}

export type Instruction =
  | ContactInstr
  | CoilInstr
  | TimerInstr
  | CounterInstr
  | ResetInstr
  | CompareInstr;

/** Elements placed one after another: power must pass through each in turn. */
export interface Series {
  kind: 'series';
  items: Element[];
}

/** Branches side by side: power out is the OR of every branch. */
export interface Parallel {
  kind: 'parallel';
  branches: Series[];
}

export type Element = Instruction | Series | Parallel;

export interface Rung {
  logic: Series;
  comment?: string;
}

export interface Program {
  rungs: Rung[];
}

export type TagValue = boolean | number;
