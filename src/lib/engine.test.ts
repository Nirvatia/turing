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
    stepSim(s);
    expect(s.status).toBe('run');
    expect(s.pos).toBe(1);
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

  it('сохраняет пользовательские имена состояний при разборе текста и запуске', () => {
    const level = { ...levelById('l2')!, states: ['Началоλ', 'Финиш₂'] };
    const { rules, errors } = parseRules('Началоλ, 0 → Финиш₂, 1, R\nФиниш₂, λ → q0, λ, S', level);
    expect(errors).toEqual([]);
    const sim = runWord(rules, '0', '1', 'Началоλ');
    expect([sim.status, sim.steps, contentOf(sim.tape)]).toEqual(['done', 2, '1']);
  });

  it('отменяет последний, а не ранний шаг после заполнения истории', () => {
    const rules: Rule[] = [['q1', '_', 'q1', '_', 'R']];
    const sim = createSim(rules, '0');
    sim.pos = 1;
    for (let i = 0; i < 1601; i++) stepSim(sim);
    expect(sim.pos).toBe(1602);
    expect(undoSim(sim)).toBe(true);
    expect([sim.steps, sim.pos]).toEqual([1600, 1601]);
  });

  it('нормализует запись конфигурации', () => {
    expect(parseCfg('λ q₁ 1 λ', '_01')).toHaveProperty('key');
    expect(cfgText(new Map([[0, '1']]), 0, 'q1')).toBe('λq11λ');
  });
});
