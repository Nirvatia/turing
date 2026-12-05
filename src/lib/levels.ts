// @ts-nocheck
import { DATA, PDF_TASKS, FUNC_TASKS } from './source-data';
import { M } from './machine-builders';
import { customFunctionLevels } from './custom-machines';
import type { Level } from './types';

const chapterNames = ['Первые шаги', 'Символы и состояния', 'Перенос и заём', 'Сдвиги и слова', 'Унарные вычисления', 'Позиционные числа', 'Сравнение и порядок', 'Функции', 'Сложные алгоритмы', 'Финальная мастерская'];
const baseTests = (base, operation, k) => [1, 2, 3, 5, 7, 10].map(n => {
  const value = operation === 'add' ? n + k : n * k;
  return [M.inBase(n, base), M.inBase(value, base)];
});
const familyText = {
  add: ['Обработайте разряды справа налево. Состояние хранит перенос: записываем младшую цифру, остаток несём влево.', ['Дойдите до λ справа.', 'Для каждой цифры вычислите digit + carry.', 'Запишите результат по модулю основания, новый перенос — в состояние.', 'На λ слева допишите оставшийся перенос и остановитесь.']],
  mul: ['Идите от младшего разряда к старшему. Для каждой цифры считайте digit × K + carry и повторяйте один и тот же шаблон.', ['Найдите последнюю цифру.', 'Записывайте (digit × K + carry) mod base.', 'Новый перенос сохраняйте состоянием.', 'После последней цифры выпишите остаток переноса.']],
  reverse: ['Челнок: берите символы справа налево, помечайте уже взятые x и дописывайте результат после #.', ['Поставьте # в конце.', 'Найдите правый непомеченный символ и замените его на x.', 'Перенесите его значение в состоянии и допишите в ответ.', 'Когда символы закончатся, сотрите x и #.']],
  sort: ['Пузырьковая сортировка: состояние помнит предыдущий символ. Каждая инверсия меняется местами, затем начинается новый проход.', ['Сравнивайте соседние символы.', 'При неправильном порядке выполните обмен.', 'Вернитесь в начало после обмена.', 'Проход без обменов означает завершение.']],
  unary: ['Помечайте исходные палочки группами и дописывайте за каждую группу нужное число новых. Метки предотвращают дырки.', ['Поставьте границу #.', 'Возьмите очередную группу и замените её палочки на x.', 'Допишите результат группы после #.', 'Удалите метки и границу.']],
  compare: ['Сначала сравните длины попарной разметкой. При равенстве восстановите цифры и сравнивайте пары слева направо.', ['Размечайте по одной цифре с каждой стороны.', 'Разная длина сразу даёт ответ.', 'При равной длине найдите первую различную пару.', 'Восстановите метки и замените * знаком.']],
  two: ['Повторяйте цикл: уменьшайте один аргумент и выполняйте обратное действие с другим. Натуральный аргумент-счётчик гарантирует остановку.', ['Найдите конец второго аргумента.', 'Выполните вычитание единицы.', 'Измените первый аргумент по правилу операции.', 'Когда второй аргумент стал нулём, очистите ленту.']],
  multiply: ['Умножение — повторное сложение. Временная копия сохраняет исходный сомножитель, результат начинается с нуля.', ['Создайте результат 0 и временную область.', 'Уменьшайте второй сомножитель.', 'Копируйте первый и прибавляйте его к результату.', 'Удалите аргументы и служебные разделители.']]
};
function generated(id, title, goal, family, machine, tests) {
  return { id, title, goal, kind: 'build', generated: true, source: 'generated', alphabet: machine.alphabet, states: machine.states, solution: machine.solution, tests, theory: `<p>${familyText[family][0]}</p>`, idea: familyText[family][0], plan: familyText[family][1], hints: familyText[family][1] };
}
const generatedLevels = [];
for (const [base, k] of [[4, 2], [4, 5], [5, 3], [5, 7], [6, 4], [7, 6]]) generatedLevels.push(generated(`g-add-${base}-${k}`, `${base}-ичная система: + ${k}`, `Увеличьте натуральное число в ${base}-ичной записи на ${k}.`, 'add', M.constantMachine(base, 'add', k), baseTests(base, 'add', k)));
for (const [base, k] of [[4, 2], [4, 3], [5, 2], [6, 3], [8, 2], [7, 2], [9, 3]]) generatedLevels.push(generated(`g-mul-${base}-${k}`, `${base}-ичная система: × ${k}`, `Умножьте натуральное число в ${base}-ичной записи на ${k}.`, 'mul', M.constantMachine(base, 'mul', k), baseTests(base, 'mul', k)));
for (const symbols of ['abcd', 'ab', '0123']) {
  const tests = symbols === 'abcd' ? [['dcba', 'abcd'], ['ab', 'ba'], ['cad', 'dac'], ['b', 'b']] : symbols === 'ab' ? [['abba', 'abba'], ['aab', 'baa'], ['b', 'b'], ['abab', 'baba']] : [['3210', '0123'], ['120', '021'], ['3', '3'], ['1032', '2301']];
  generatedLevels.push(generated(`g-rev-${symbols}`, `Реверс алфавита ${symbols}`, `Запишите слово над алфавитом ${symbols} в обратном порядке.`, 'reverse', M.reverseMachine(symbols), tests));
}
generatedLevels.push(generated('g-sort-abcd', 'Сортировка a / b / c / d', 'Упорядочьте слово из a, b, c, d по алфавиту.', 'sort', M.sortMachine('abcd'), [['dcba', 'abcd'], ['badc', 'abcd'], ['ab', 'ab'], ['caba', 'aabc']]));
for (const [group, output] of [[4, 1], [4, 3], [3, 4], [2, 5]]) generatedLevels.push(generated(`g-unary-${group}-${output}`, `Унарная группировка ${group} → ${output}`, `Для каждых ${group} исходных палочек запишите ${output} новых. Длина входа кратна ${group}.`, 'unary', M.unaryGroupMachine(group, output), [[1, 2, 3].map(n => ['|'.repeat(n * group), '|'.repeat(n * output)])].flat()));
for (const base of [3, 4, 5]) {
  const machine = M.compareMachine(M.digits(base), 'sign');
  const tests = [[1, 2], [2, 1], [3, 3], [4, 2], [2, 4]].map(([x, y]) => { const a = M.inBase(x, base), b = M.inBase(y, base); return [`${a}*${b}`, `${a}${x > y ? '>' : x < y ? '<' : '='}${b}`]; });
  const g = generated(`g-compare-${base}`, `Сравнение чисел в ${base}-ичной записи`, `Два числа разделены *. Сравните их и замените * на >, < или =.`, 'compare', machine, tests);
  generatedLevels.push(g);
}
for (const [base, operation] of [[3, 'add'], [3, 'sub'], [3, 'abs'], [4, 'add'], [4, 'abs']]) {
  const title = operation === 'add' ? 'Сложение' : operation === 'sub' ? 'Усечённая разность' : 'Модуль разности';
  const tests = [[1, 2], [2, 1], [3, 3], [4, 2], [2, 4]].map(([x, y]) => { const value = operation === 'add' ? x + y : operation === 'sub' ? Math.max(0, x - y) : Math.abs(x - y); return [`${M.inBase(x, base)}*${M.inBase(y, base)}`, M.inBase(value, base)]; });
  generatedLevels.push(generated(`g-two-${base}-${operation}`, `${title} в ${base}-ичной записи`, `${title} двух чисел, разделённых *.`, 'two', M.twoNumberMachine(base, operation), tests));
}
for (const [base, square] of [[4, false], [3, true], [4, true]]) {
  const tests = square ? [1, 2, 3, 4].map(n => [M.inBase(n, base), M.inBase(n * n, base)]) : [[1, 2], [2, 3], [3, 2], [4, 1]].map(([x, y]) => [`${M.inBase(x, base)}*${M.inBase(y, base)}`, M.inBase(x * y, base)]);
  generatedLevels.push(generated(`g-${square ? 'square' : 'multiply'}-${base}`, square ? `Квадрат в ${base}-ичной записи` : `Произведение в ${base}-ичной записи`, square ? 'Возведите натуральное число в квадрат.' : 'Вычислите произведение двух чисел, разделённых *.', 'multiply', M.multiplyMachine(base, square), tests));
}
for (const item of customFunctionLevels.slice(2)) generatedLevels.push({ ...item, kind: 'build', generated: true, source: 'generated', alphabet: item.machine.alphabet, states: item.machine.states, solution: item.machine.solution, theory: '<p>Разделите положительную и отрицательную части, затем попарно сокращайте их. Оставшаяся часть — модуль разности.</p>', idea: 'Представьте модуль как остаток после попарного сокращения двух групп единиц.', plan: ['Постройте положительную группу из x+1 единиц.', 'Постройте отрицательную группу из k(y+1) единиц.', 'Сокращайте пары и оставьте большую группу.', 'Скорректируйте кодировку и очистите метки.'], hints: ['Сначала разнесите положительную и отрицательную части в разные области.', 'Попарное сокращение не требует сравнения заранее.'] });
const [abs2, ceilFloor, compareTernary] = customFunctionLevels;
const materializeCustom = item => ({ ...item, alphabet: item.machine.alphabet, states: item.machine.states, solution: item.machine.solution });
const customTwo = [
  { ...materializeCustom(abs2), kind: 'build', source: 'func', theory: '<p>Считайте x+1 единиц положительной частью и 2(y+1) — отрицательной. Попарно сокращайте их. Если осталась положительная часть, допишите две единицы компенсации.</p>', idea: 'Модуль — это остаток после попарного сокращения. Отдельные метки c и d позволяют не потерять знак.', plan: ['Перенесите x+1 единиц в положительную область c.', 'Для каждой единицы y добавьте две единицы в отрицательную область d.', 'Сокращайте c и d попарно.', 'Если остались c, допишите две; затем восстановите всё в 1 и очистите служебные символы.'], hints: ['Сначала постройте две области с разными метками.', 'После сокращения остаётся только один знак.', 'Не забудьте компенсацию при положительном остатке.'] },
  { ...materializeCustom(ceilFloor), kind: 'build', source: 'func', theory: '<p>Для ⌈x/3⌉ каждая полная или неполная группа до трёх единиц даёт одну новую. Для ⌊y/2⌉ новая единица появляется только за полную пару; одиночный остаток отбрасывается.</p>', idea: 'Группируйте исходные единицы, не стирая их, а помечая. За неполную группу x всё равно дописывайте результат, за неполную пару y — нет.', plan: ['Помечайте x группами до трёх и за каждую дописывайте 1.', 'На * выполните последнюю допись за неполную группу.', 'Помечайте y парами и дописывайте 1 только за полную пару.', 'Сотрите все метки и разделители, оставив результат.'], hints: ['Ветка на * всегда дописывает одну единицу за x.', 'Одиночный остаток y не даёт результата.'] },
  { ...generatedLevels.find(l => l.id === 'g-compare-3'), id: 'u-compare-ternary' }
];
const raw = [...DATA.levels, ...generatedLevels, ...FUNC_TASKS, ...PDF_TASKS, ...customTwo];
export const LEVELS: Level[] = raw.map((item, index) => {
  const chapter = Math.floor(index / 10) + 1;
  return {
    ...item,
    index: index + 1,
    chapter,
    part: chapterNames[chapter - 1],
    section: item.source === 'func' ? 'functions' : item.source === 'pdf' || item.generated ? 'library' : 'course',
    kind: item.kind === 'func' ? 'build' : item.kind,
    tests: item.tests || (item.kind === 'predict' ? item.items.map(w => [w, null]) : item.kind === 'trace' ? [[item.input, null]] : []),
    solution: item.solution || item.rules || [],
    idea: item.idea || item.hints?.[0] || 'Разбейте алгоритм на фазы и назначьте каждой фазе своё состояние.',
    plan: item.plan?.length ? item.plan : item.hints?.length ? item.hints : ['Запишите инвариант цикла и меру, которая уменьшается на каждом шаге.'],
    hints: item.hints || item.plan || []
  };
});
if (LEVELS.length !== 100) throw new Error(`Ожидалось 100 уровней, получено ${LEVELS.length}`);
export const CHAPTERS = chapterNames.map((name, i) => ({ number: i + 1, name, levels: LEVELS.slice(i * 10, i * 10 + 10) }));
export const levelById = (id: string) => LEVELS.find(l => l.id === id);
