import { describe, expect, it } from 'vitest';
import { algorithmLevel, UNARY_ALGORITHMS } from './unary-algorithms';
import { contentOf, duplicates, parseRules, rulesToText, runWord } from './engine';

describe('Унарные алгоритмы', () => {
  it.each(UNARY_ALGORITHMS)('$title работает в обеих кодировках', algorithm => {
    for (const encoding of ['n', 'n+1'] as const) {
      const task = algorithmLevel(algorithm, encoding);
      const encode = (n: number) => '|'.repeat(n + Number(encoding === 'n+1'));
      expect(duplicates(task.solution)).toEqual([]);
      expect(parseRules(rulesToText(task.solution), task)).toEqual({ rules: task.solution, errors: [] });
      if (algorithm.positiveDivisor) expect(task.inputPattern.test(encode(5) + '*' + encode(0))).toBe(false);
      for (let x = 0; x <= 10; x++) {
        const startY = algorithm.positiveDivisor ? 1 : 0;
        const endY = algorithm.arity === 1 ? 0 : 7;
        for (let y = startY; y <= endY; y++) {
          const input = algorithm.arity === 1 ? encode(x) : encode(x) + '*' + encode(y);
          const result = algorithm.calculate(x, y);
          const expected = Array.isArray(result) ? result.map(encode).join('*') : encode(result);
          const sim = runWord(task.solution, input);
          expect(task.inputPattern.test(input)).toBe(true);
          expect([sim.status, contentOf(sim.tape)], input).toEqual(['done', expected]);
        }
      }
      for (const [input, expected] of task.tests) {
        const sim = runWord(task.solution, input);
        expect([sim.status, contentOf(sim.tape)], input).toEqual(['done', expected]);
        expect(sim.steps).toBeLessThan(400);
        expect(sim.hist.at(-1)?.q).toBe('q0');
      }
    }
  });
});
