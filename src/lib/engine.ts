import type { Level, Move, Rule, Simulation, Snapshot, TestResult } from './types';

export const BLANK = '_';
export const LOOP = '∞';
export const sym = (s: string) => s === BLANK ? 'λ' : s;
export const dx = (m: Move) => m === 'L' ? -1 : m === 'R' ? 1 : 0;
export const getCell = (t: Map<number, string>, p: number) => t.get(p) ?? BLANK;

export function bounds(t: Map<number, string>): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const [k, v] of t) if (v !== BLANK) { lo = Math.min(lo, k); hi = Math.max(hi, k); }
  return [lo, hi];
}
export function contentOf(t: Map<number, string>) {
  const [lo, hi] = bounds(t);
  if (lo === Infinity) return '';
  let out = '';
  for (let i = lo; i <= hi; i++) out += getCell(t, i);
  return out;
}
export function cfgKey(t: Map<number, string>, pos: number, q: string) {
  let [lo, hi] = bounds(t);
  if (lo === Infinity) lo = hi = pos;
  lo = Math.min(lo, pos); hi = Math.max(hi, pos);
  let cells = '';
  for (let i = lo; i <= hi; i++) cells += getCell(t, i);
  return `${q}|${pos - lo}|${cells}`;
}
export function cfgText(t: Map<number, string>, pos: number, q: string) {
  let [lo, hi] = bounds(t);
  if (lo === Infinity) lo = hi = pos;
  lo = Math.min(lo - 1, pos); hi = Math.max(hi + 1, pos);
  let out = '';
  for (let i = lo; i <= hi; i++) out += (i === pos ? q : '') + sym(getCell(t, i));
  return out;
}
export function createSim(rules: Rule[], word: string, limit = 100000, start = 'q1'): Simulation {
  const tape = new Map<number, string>();
  [...word].forEach((c, i) => tape.set(i, c));
  const table = new Map<string, number>();
  rules.forEach((r, i) => { const key = `${r[0]}|${r[1]}`; if (!table.has(key)) table.set(key, i); });
  return {
    rules, table, tape, limit, pos: 0, q: start, steps: 0, status: 'idle', lastRule: -1,
    lastMove: 'R', missing: null, hist: [{ t: new Map(tape), pos: 0, q: start, rule: -1 }],
    undo: [], seen: new Set([cfgKey(tape, 0, start)]), loopReason: ''
  };
}
export function stepSim(s: Simulation) {
  if (['done', 'hang', 'loop'].includes(s.status) || s.q === 'q0') return;
  const a = getCell(s.tape, s.pos), idx = s.table.get(`${s.q}|${a}`);
  if (idx === undefined) { s.status = 'hang'; s.missing = [s.q, a]; return; }
  const r = s.rules[idx]; if (!r) return;
  if (s.undo.length === 1600) s.undo.splice(0, 100);
  s.undo.push({ pos: s.pos, q: s.q, prev: a, lastRule: s.lastRule, lastMove: s.lastMove });
  s.tape.set(s.pos, r[3]); s.pos += dx(r[4]); s.q = r[2]; s.steps++; s.lastRule = idx;
  if (r[4] !== 'S') s.lastMove = r[4];
  if (s.hist.length < 400) s.hist.push({ t: new Map(s.tape), pos: s.pos, q: s.q, rule: idx });
  if (s.q === 'q0') { s.status = 'done'; return; }
  const key = cfgKey(s.tape, s.pos, s.q);
  if (s.seen.has(key)) { s.status = 'loop'; s.loopReason = 'repeat'; return; }
  if (s.seen.size < 30000) s.seen.add(key);
  s.status = s.steps >= s.limit ? 'loop' : 'run';
  if (s.status === 'loop') s.loopReason = 'limit';
}
export function undoSim(s: Simulation) {
  const u = s.undo.pop(); if (!u) return false;
  if (s.loopReason !== 'repeat') s.seen.delete(cfgKey(s.tape, s.pos, s.q));
  s.tape.set(u.pos, u.prev); s.pos = u.pos; s.q = u.q; s.lastRule = u.lastRule; s.lastMove = u.lastMove;
  s.steps = Math.max(0, s.steps - 1); s.status = s.steps === 0 ? 'idle' : 'run'; s.missing = null;
  s.loopReason = '';
  if (s.hist.length > s.steps + 1) s.hist.pop();
  return true;
}
export function runWord(rules: Rule[], word: string, expected?: string | null, start = 'q1', limit = expected === LOOP ? 20000 : 1000000) {
  const s = createSim(rules, word, limit, start);
  while (s.status === 'idle' || s.status === 'run') stepSim(s);
  return s;
}
export function snapshots(rules: Rule[], word: string): Snapshot[] {
  const s = createSim(rules, word), out: Snapshot[] = [{ t: new Map(s.tape), pos: s.pos, q: s.q, rule: -1 }];
  while ((s.status === 'idle' || s.status === 'run') && out.length < 200) {
    stepSim(s);
    if (['hang', 'loop'].includes(s.status as string)) break;
    out.push({ t: new Map(s.tape), pos: s.pos, q: s.q, rule: s.lastRule });
  }
  return out;
}
export function duplicates(rules: Rule[]) {
  const counts = new Map<string, number>();
  for (const r of rules) { const key = `${r[0]}|${r[1]}`; counts.set(key, (counts.get(key) ?? 0) + 1); }
  return [...counts.entries()].filter(([, n]) => n > 1).map(([key]) => key);
}
export function diagnose(s: Simulation, expected: string | null, word: string) {
  if (expected == null) return s.status === 'done' ? '' : 'Машина должна остановиться в q0.';
  if (expected === LOOP && s.status === 'done') return 'Функция здесь не определена: нужен бесконечный цикл, а не остановка.';
  if (expected === LOOP && s.status === 'loop') return '';
  if (s.status === 'hang' && s.missing) return `Нет команды для (${s.missing[0]}, ${sym(s.missing[1])}).`;
  if (s.status === 'loop') return s.loopReason === 'repeat' ? 'Конфигурация повторилась: машина попала в бесконечный цикл.' : 'Достигнут предел шагов, остановки всё ещё нет.';
  if (s.status === 'done') {
    const got = contentOf(s.tape);
    if (got === expected) return '';
    if (got.includes(BLANK)) return 'Внутри ответа осталась пустая клетка λ (дырка).';
    if (got === word) return 'Лента не изменилась.';
    if (got.length !== expected.length) return `Длина ответа ${got.length} вместо ${expected.length}.`;
    let i = 0; while (got[i] === expected[i]) i++;
    return `Символ №${i + 1}: получилось «${sym(got[i] ?? BLANK)}» вместо «${sym(expected[i] ?? BLANK)}».`;
  }
  return '';
}
export function verifyRules(rules: Rule[], level: Level, start = 'q1', limit?: number): TestResult[] {
  if (duplicates(rules).length) return level.tests.map(([input, expected]) => ({ input, expected, actual: '', ok: false, status: 'hang', steps: 0, tip: 'Для одной пары «состояние + символ» задано несколько команд.' }));
  return level.tests.map(([input, expected]) => {
    const s = runWord(rules, input, expected, start, limit), actual = contentOf(s.tape);
    const ok = expected == null ? s.status === 'done' : expected === LOOP ? s.status === 'loop' : s.status === 'done' && actual === expected;
    return { input, expected, actual, ok, status: s.status, steps: s.steps, tip: ok ? '' : diagnose(s, expected, input) };
  });
}
export function parseCfg(text: string, alphabet: string) {
  const source = text.replace(/\s+/g, '').replace(/[₀-₉]/g, d => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)));
  const cells: string[] = []; let q = '', head = -1;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if ((c === 'q' || c === 'Q') && /[0-9]/.test(source[i + 1] ?? '')) {
      if (q) return { err: 'Состояние должно встречаться один раз.' };
      q = 'q' + source[i + 1]; head = cells.length; i++; continue;
    }
    if (c === 'λ' || c === '_' || c === 'Λ') { cells.push(BLANK); continue; }
    if (alphabet.includes(c)) { cells.push(c); continue; }
    return { err: `Неизвестный символ «${c}».` };
  }
  if (!q) return { err: 'Укажите состояние, например q1, перед клеткой под головкой.' };
  if (head === cells.length) cells.push(BLANK);
  const t = new Map<number, string>(); cells.forEach((c, i) => t.set(i, c));
  return { key: cfgKey(t, head, q) };
}
export const rulesToText = (rules: Rule[]) => rules.map(r => `${r[0]}, ${sym(r[1])} → ${r[2]}, ${sym(r[3])}, ${r[4]}`).join('\n');
export function parseRules(text: string, level: Level) {
  const rules: Rule[] = [], errors: string[] = [], seen = new Set<string>();
  text.split(/\r?\n/).forEach((source, index) => {
    if (!source.trim()) return;
    const parts = source.replace(/->|=>|→/g, ' ').trim().split(/[\s,;]+/).filter(Boolean);
    const n = index + 1;
    if (parts.length !== 5) { errors.push(`Строка ${n}: нужно пять полей.`); return; }
    const normalizeDigits = (value: string) => value.replace(/[₀-₉]/g, d => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)));
    const state = (name: string) => level.states.includes(name) ? name : normalizeDigits(name).toLowerCase();
    const symbol = (value: string) => /^[λΛ]$/u.test(value) ? BLANK : [...level.alphabet].includes(value) ? value : normalizeDigits(value);
    const r = [state(parts[0]!), symbol(parts[1]!), state(parts[2]!), symbol(parts[3]!), parts[4]!.toUpperCase()] as Rule;
    if (!level.states.includes(r[0])) { errors.push(`Строка ${n}: состояние ${r[0]} недоступно.`); return; }
    if (![...level.alphabet].includes(r[1]) || ![...level.alphabet].includes(r[3])) { errors.push(`Строка ${n}: символ вне алфавита.`); return; }
    if (r[2] !== 'q0' && !level.states.includes(r[2])) { errors.push(`Строка ${n}: новое состояние ${r[2]} недоступно.`); return; }
    if (!['L', 'R', 'S'].includes(r[4])) { errors.push(`Строка ${n}: движение должно быть L, R или S.`); return; }
    const key = `${r[0]}|${r[1]}`;
    if (seen.has(key)) { errors.push(`Строка ${n}: условие уже задано.`); return; }
    seen.add(key); rules.push(r);
  });
  return { rules, errors };
}
