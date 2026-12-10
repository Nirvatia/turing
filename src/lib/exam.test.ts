import { describe, expect, it } from 'vitest';
import { EXAM_CHECK_LIMIT, EXAM_LEVELS } from './exam';
import { contentOf, duplicates, parseRules, rulesToText, runWord, verifyRules } from './engine';

function reference(id: string, a: number, b: number): [string, string] {
  const [, operation, first, second, rounding] = id.split('-');
  const n = Number(first);
  if (operation === 'weighted' || operation === 'quotient') {
    const result = operation === 'weighted'
      ? Math.abs(a - n * b)
      : Math.floor(a / n) + Math.floor((b + (rounding === 'ceil' ? Number(second) - 1 : 0)) / Number(second));
    return ['|'.repeat(a) + '*' + '|'.repeat(b), '|'.repeat(result)];
  }
  const left = a.toString(n), right = b.toString(n);
  const output = operation === 'compare' ? left + (a === b ? '=' : a > b ? '>' : '<') + right
    : (operation === 'add' ? a + b : operation === 'sub' ? Math.max(a - b, 0) : Math.abs(a - b)).toString(n);
  return [left + '*' + right, output];
}

describe('Экзамен', () => {
  it('содержит 30 разных задач и четыре исходных пункта', () => {
    expect(EXAM_LEVELS).toHaveLength(30);
    expect(new Set(EXAM_LEVELS.map(task => task.id)).size).toBe(30);
    expect(EXAM_LEVELS.flatMap(task => task.source ?? [])).toEqual(['1.1', '1.2', '2.1', '2.2']);
  });

  it.each(EXAM_LEVELS)('$id: таблица команд и независимая проверка результата', task => {
    expect(duplicates(task.solution)).toEqual([]);
    expect(parseRules(rulesToText(task.solution), task)).toEqual({ rules: task.solution, errors: [] });
    expect(task.proof.length).toBeGreaterThanOrEqual(3);
    expect(new Set(task.tests.map(([input]) => input)).size).toBe(10);
    expect(verifyRules(task.solution, task, 'q1', EXAM_CHECK_LIMIT).filter(result => !result.ok)).toEqual([]);
    for (let a = 0; a <= 12; a++) {
      for (let b = 0; b <= 12; b++) {
        const [input, output] = reference(task.id, a, b);
        expect(task.inputPattern.test(input)).toBe(true);
        const sim = runWord(task.solution, input);
        expect([sim.status, contentOf(sim.tape)], input).toEqual(['done', output]);
      }
    }
    const base = Number(task.id.split('-')[2]);
    for (const [a, b] of [[base ** 3, 1], [1, base ** 2], [base ** 2 - 1, 1], [base ** 2 + 1, base ** 2 + 2]]) {
      const [input, output] = reference(task.id, a!, b!);
      const sim = runWord(task.solution, input);
      expect([sim.status, contentOf(sim.tape)], input).toEqual(['done', output]);
    }
  });
});
