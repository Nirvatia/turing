import { describe, expect, it } from 'vitest';
import { LEVELS, levelById } from './levels';
import { duplicates, verifyRules } from './engine';

const enc = (n: number) => '1'.repeat(n + 1);
const pair = (x: number, y: number) => `${enc(x)}*${enc(y)}`;

describe('100 уровней', () => {
  it('содержит 100 уникальных заданий с валидными таблицами', () => {
    expect(LEVELS).toHaveLength(100);
    expect(new Set(LEVELS.map(l => l.id)).size).toBe(100);
    for (const level of LEVELS) {
      expect(level.tests.length).toBeGreaterThan(0);
      expect(level.idea.length).toBeGreaterThan(10);
      expect(level.plan.length).toBeGreaterThan(0);
      expect(level.solution.length).toBeGreaterThan(0);
      expect(duplicates(level.solution), level.id).toEqual([]);
      for (const [from, read, to, write] of level.solution) {
        expect(level.states, level.id).toContain(from);
        expect(level.alphabet, level.id).toContain(read);
        expect(level.alphabet, level.id).toContain(write);
        expect(to === 'q0' || level.states.includes(to), level.id).toBe(true);
      }
    }
  });

  it('все эталонные решения проходят все контрольные входы', () => {
    let count = 0;
    for (const level of LEVELS) {
      const results = verifyRules(level.solution, level);
      for (const result of results) {
        count++;
        expect(result.ok, `${level.id}: ${result.input} → ${result.actual}; ${result.tip}`).toBe(true);
      }
    }
    expect(count).toBeGreaterThan(400);
  });

  it.each([1, 2, 3])('модуль |x − %sy| работает на диапазоне 0…7', k => {
    const level = levelById(`u-abs-${k}`)!;
    for (let x = 0; x <= 7; x++) for (let y = 0; y <= 7; y++) {
      const expected = enc(Math.abs(x - k * y));
      const result = verifyRules(level.solution, { ...level, tests: [[pair(x, y), expected]] })[0]!;
      expect(result.ok, `x=${x}, y=${y}: ${result.actual} вместо ${expected}; ${result.tip}`).toBe(true);
    }
  });

  it('округление ⌈x/3⌉ + ⌊y/2⌋ работает на диапазоне 0…8', () => {
    const level = levelById('u-ceil-floor')!;
    for (let x = 0; x <= 8; x++) for (let y = 0; y <= 8; y++) {
      const expected = enc(Math.ceil(x / 3) + Math.floor(y / 2));
      const result = verifyRules(level.solution, { ...level, tests: [[pair(x, y), expected]] })[0]!;
      expect(result.ok, `x=${x}, y=${y}: ${result.actual} вместо ${expected}; ${result.tip}`).toBe(true);
    }
  });
});
