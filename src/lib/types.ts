export type Move = 'L' | 'R' | 'S';
export type Rule = [string, string, string, string, Move];
export type TestCase = [string, string | null];
export type LevelKind = 'build' | 'predict' | 'trace';
export type LevelSection = 'course' | 'functions' | 'library' | 'exam' | 'algorithms';

export interface MultipleChoice {
  q: string;
  options: string[];
  correct: number;
}

export interface Level {
  id: string;
  index: number;
  chapter: number;
  part: string;
  section: LevelSection;
  kind: LevelKind;
  title: string;
  goal: string;
  theory: string;
  idea: string;
  plan: string[];
  alphabet: string;
  states: string[];
  tests: TestCase[];
  solution: Rule[];
  hints: string[];
  notes?: Record<string, string>;
  start?: Rule[];
  rules?: Rule[];
  input?: string;
  items?: string[];
  mc?: MultipleChoice;
  warning?: string;
}

export type SimStatus = 'idle' | 'run' | 'done' | 'hang' | 'loop';
export interface Snapshot {
  t: Map<number, string>;
  pos: number;
  q: string;
  rule: number;
}
export interface Simulation {
  rules: Rule[];
  table: Map<string, number>;
  tape: Map<number, string>;
  limit: number;
  pos: number;
  q: string;
  steps: number;
  status: SimStatus;
  lastRule: number;
  lastMove: Move;
  missing: [string, string] | null;
  hist: Snapshot[];
  undo: { pos: number; q: string; prev: string; lastRule: number; lastMove: Move }[];
  seen: Set<string>;
  loopReason: '' | 'repeat' | 'limit';
}
export interface TestResult {
  input: string;
  expected: string | null;
  actual: string;
  ok: boolean;
  status: SimStatus;
  steps: number;
  tip: string;
}
export interface ProgressState {
  done: Record<string, boolean>;
  rules: Record<string, Rule[]>;
  current: number;
  xp: number;
  streak: number;
  bestStreak: number;
  freeMode: boolean;
  theme: 'light' | 'dark';
  editor: 'matrix' | 'list' | 'code';
  assisted: Record<string, boolean>;
  examCurrent: number;
  examDone: Record<string, boolean>;
  examStates: Record<string, string[]>;
  examSymbols: Record<string, string>;
}
