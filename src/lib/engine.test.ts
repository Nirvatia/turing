import { describe, expect, it } from 'vitest';
import { cfgText, contentOf, createSim, parseCfg, parseRules, runWord, stepSim, undoSim } from './engine';
import { levelById } from './levels';
import type { Rule } from './types';

describe('Исполнитель и редактор', () => {
  it('выполняет шаг и полностью отменяет его', () => {
    const level = levelById('l2')!;
    const s = createSim(level.solution, '01');
    stepSim(s);
    expect(contentOf(s.tape)).toBe('11');
    expect(s.pos).toBe(1);
    expect(undoSim(s)).toBe(true);
    expect(contentOf(s.tape)).toBe('01');
    expect(s.pos).toBe(0);
    expect(s.q).toBe('q1');
    expect(s.steps).toBe(0);
  });

  it('распознаёт точный бесконечный цикл по повтору конфигурации', () => {
    const rules: Rule[] = [['q1', '0', 'q1', '0', 'S']];
    const s = runWord(rules, '0');
    expect(s.status).toBe('loop');
    expect(s.loopReason).toBe('repeat');
    expect(s.steps).toBe(1);
  });

  it('разбирает текст программы и отклоняет дубликаты', () => {
    const level = levelById('l2')!;
    expect(parseRules('q1, 0 → q1, 1, R\nq1, λ → q0, λ, S', level).errors).toEqual([]);
    expect(parseRules('q1, 0 → q1, 1, R\nq1, 0 → q0, 0, S', level).errors[0]).toContain('уже задано');
  });

  it('нормализует запись конфигурации', () => {
    expect(parseCfg('λ q₁ 1 λ', '_01')).toHaveProperty('key');
    expect(cfgText(new Map([[0, '1']]), 0, 'q1')).toBe('λq11λ');
  });
});
