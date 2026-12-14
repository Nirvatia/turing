import { EXAM_LEVELS, unaryAbs } from './exam';
import { unaryAddition, unaryDivision, unaryDivisionByThree, unaryProduct, withExtraUnit, type UnaryMachine } from './unary-machines';
import type { Level, TestCase } from './types';

type Values = [number, number];
type Output = number | Values;
type Encoding = 'n' | 'n+1';
type Algorithm = {
  id: string;
  title: string;
  formula: string;
  arity: 1 | 2;
  positiveDivisor?: boolean;
  paired?: boolean;
  exam?: number;
  machine: UnaryMachine;
  calculate: (x: number, y: number) => Output;
  examples: Values[];
  plan: string[];
  invariant: string;
  phases?: Record<string, string>;
};

const examples: Values[] = [[2, 3], [3, 0], [0, 3], [3, 3]];
const divisionExamples: Values[] = [[5, 2], [6, 3], [2, 3], [0, 2]];
const thirdsExamples: Values[] = [[5, 0], [6, 0], [4, 0], [0, 0]];
const divisionPlan = [
  'За разделителем # начните накапливать результат. Попробуйте снять с делимого одну группу длины y. Для каждой черты делителя временно пометьте одну черту делимого знаком t.',
  'Если хватило черт на весь делитель, замените t на постоянные метки a и восстановите делитель. Полная группа даёт одну черту частного. Повторите попытку.',
  'Если делимое кончилось раньше делителя, количество временных меток t в последней попытке равно остатку. Что с ним делать, зависит от требуемого результата.'
];
const divisionInvariant = 'После k полных проходов постоянно погашено ky черт. Каждая полная группа расходует y > 0 черт, поэтому неудачная попытка неизбежна. При ней число временных меток равно r = x − ky < y, откуда k = ⌊x/y⌋.';
const divisionPhases = {
  matchY: 'Берём следующую черту делителя',
  matchX: 'Ищем черту делимого для пары',
  commitX: 'Закрепляем метки полной группы',
  appendQuotient: 'Записываем черту частного',
  checkRemainder: 'Проверяем, была ли неполная группа',
  copyRemainder: 'Переносим остаток в ответ'
};

function third(ceiling: boolean): Algorithm {
  return {
    id: ceiling ? 'ceil-third' : 'floor-third',
    title: ceiling ? 'Деление на 3 вверх' : 'Деление на 3 вниз',
    formula: ceiling ? '⌈x/3⌉' : '⌊x/3⌋',
    arity: 1, machine: unaryDivisionByThree(ceiling), examples: thirdsExamples,
    calculate: x => ceiling ? Math.ceil(x / 3) : Math.floor(x / 3),
    plan: [
      'Допишите за входом #. Отмечайте по одной входной черте, переходя между состояниями r0, r1 и r2. Они хранят число черт в незавершённой тройке.',
      'Когда r2 читает черту, третья черта найдена. Перейдите к дописыванию, добавьте одну черту справа от # и вернитесь к подсчёту в r0.',
      ceiling
        ? 'Когда r1 или r2 читает #, вход закончился на неполной тройке. Допишите ещё одну черту. При r0 добавлять ничего не нужно. Сотрите исходные метки и #.'
        : 'Как только r0, r1 или r2 читает #, вход закончился. Сотрите исходные метки и #, оставив по черте за каждую полную тройку.'
    ],
    invariant: 'После обработки k черт уже выделено ⌊k/3⌋ полных троек, а r0, r1 или r2 хранит k mod 3. Каждый цикл помечает новую черту. При достижении # по остатку определяется, нужна ли дополнительная черта.',
    phases: { r0: 'В незавершённой тройке 0 черт', r1: 'В незавершённой тройке 1 черта', r2: 'В незавершённой тройке 2 черты', appendGroup: 'Тройка полная. Ищем конец ответа', roundUp: 'Остаток ненулевой. Дописываем черту' }
  };
}

const weighted = EXAM_LEVELS[0]!;
const grouped = EXAM_LEVELS[1]!;

export const UNARY_ALGORITHMS: Algorithm[] = [
  {
    id: 'division', title: 'Деление с остатком', formula: 'x = qy + r', arity: 2, positiveDivisor: true, paired: true,
    machine: unaryDivision('pair'), examples: divisionExamples,
    calculate: (x, y) => [Math.floor(x / y), x % y],
    plan: [...divisionPlan, 'После частного поставьте *. Перенесите за него по одной черте за каждую временную метку t. Удалите вход и #. Если r = 0, деление нацело. Иначе x/y = q + r/y.'],
    invariant: divisionInvariant, phases: divisionPhases
  },
  {
    id: 'floor', title: 'Округление вниз', formula: '⌊x/y⌋', arity: 2, positiveDivisor: true,
    machine: unaryDivision('quotient'), examples: divisionExamples, calculate: (x, y) => Math.floor(x / y),
    plan: [...divisionPlan, 'Оставьте частное. Временные метки неполной группы сотрите вместе с входом и #.'],
    invariant: divisionInvariant, phases: divisionPhases
  },
  {
    id: 'ceil', title: 'Округление вверх', formula: '⌈x/y⌉', arity: 2, positiveDivisor: true,
    machine: unaryDivision('ceiling'), examples: divisionExamples, calculate: (x, y) => Math.ceil(x / y),
    plan: [...divisionPlan, 'Посмотрите на клетку слева от *. Если там t, осталась неполная группа и к частному нужно дописать одну черту. Если там a или λ, деление нацело. Сотрите вход и #.'],
    invariant: divisionInvariant, phases: divisionPhases
  },
  third(false), third(true),
  {
    id: 'multiply', title: 'Умножение', formula: 'x × y', arity: 2, machine: unaryProduct(), examples,
    calculate: (x, y) => x * y,
    plan: [
      'Поставьте # после правого числа. Пометьте одну ещё не использованную черту правого числа.',
      'Перенесите вправо от # по копии каждой левой черты, помечая её временно. Когда дошли до *, восстановите левый блок и перейдите к следующей правой черте.',
      'Когда правых черт больше нет, сотрите оба исходных блока и разделители.'
    ],
    invariant: 'После k использованных черт справа машина дописала k копий левого блока, то есть kx черт. Левый блок после каждого цикла восстановлен. Через y циклов остаётся xy черт.',
    phases: { nextY: 'Выбираем следующую черту множителя', nextX: 'Копируем очередную черту x', restoreX: 'Восстанавливаем x для следующего цикла' }
  },
  {
    id: 'add', title: 'Сложение', formula: 'x + y', arity: 2, machine: unaryAddition(), examples,
    calculate: (x, y) => x + y,
    plan: ['Замените разделитель * на черту. Получится один непрерывный блок.', 'Дойдите до правого края и сотрите крайнюю черту. Вернитесь к началу результата.'],
    invariant: 'После замены * в рабочем блоке x + y + 1 черт. Одно стирание даёт ровно x + y. При x = y = 0 стирается единственная черта, появившаяся на месте *.'
  },
  {
    id: 'absolute', title: 'Модуль разности', formula: '|x − y|', arity: 2, machine: unaryAbs(1), examples,
    calculate: (x, y) => Math.abs(x - y),
    plan: ['Попарно помечайте по одной черте с каждой стороны от *.', 'Если правый блок закончился, оставьте непомеченный остаток слева. Если закончился левый, перенесите в ответ правый остаток, включая черту, которой не хватило пары.', 'Сотрите помеченные клетки и разделители.'],
    invariant: 'Каждая полная пара убирает по единице из обоих чисел. После исчерпания меньшего остаётся разность длин. Пар не больше min(x, y), поэтому каждый вход приводит к остановке.'
  },
  {
    id: 'remainder', title: 'Остаток от деления', formula: 'x mod y', arity: 2, positiveDivisor: true,
    machine: unaryDivision('remainder'), examples: divisionExamples, calculate: (x, y) => x % y,
    plan: [...divisionPlan, 'Скопируйте в ответ только черты из неполной группы, помеченные t. Сотрите вход и #.'],
    invariant: divisionInvariant, phases: divisionPhases
  },
  {
    id: 'weighted', title: 'Модуль взвешенной разности', formula: '|x − 2y|', arity: 2, exam: 1,
    machine: weighted, examples: [[3, 2], [4, 2], [5, 2], [0, 1]], calculate: (x, y) => Math.abs(x - 2 * y),
    plan: weighted.proof.slice(0, 3),
    invariant: 'После k полных циклов погашено k черт справа и 2k слева. Каждая полная пара слева расходует одну правую черту. Если пара слева неполная, её недостающая часть и ещё по две черты за каждую неиспользованную правую дают 2y − x.'
  },
  {
    id: 'grouped', title: 'Сумма округлённых частных', formula: '⌊x/3⌋ + ⌈y/2⌉', arity: 2, exam: 2,
    machine: grouped, examples: [[4, 1], [3, 2], [1, 3], [0, 0]],
    calculate: (x, y) => Math.floor(x / 3) + Math.ceil(y / 2),
    plan: ['Сгруппируйте левый блок по три черты. За каждую полную тройку допишите одну черту за #.', 'После * считайте правые черты парами и дописывайте по черте за каждую пару. Если последняя правая черта осталась без пары, допишите ещё одну.', 'Удалите все исходные метки и разделители.'],
    invariant: 'При обработке каждого блока состояние хранит остаток от его делителя, а каждая полная группа даёт ровно одну черту. В конце обрабатывается только ненулевой правый остаток. Число непомеченных черт уменьшается, поэтому машина останавливается.'
  }
];

export type AlgorithmLevel = Level & {
  algorithm: Algorithm;
  inputPattern: RegExp;
  exampleLabels: string[];
  stateNames: Record<string, string>;
  stateNotes: Record<string, string>;
};

function encode(value: Output, encoding: Encoding): string {
  return Array.isArray(value) ? value.map(n => encode(n, encoding)).join('*') : '|'.repeat(value + Number(encoding === 'n+1'));
}

export function algorithmLevel(algorithm: Algorithm, encoding: Encoding): AlgorithmLevel {
  const padded = encoding === 'n+1';
  const machine = padded ? withExtraUnit(algorithm.machine, algorithm.arity, !!algorithm.paired) : algorithm.machine;
  const operand = padded ? '\\|+' : '\\|*';
  const divisor = algorithm.positiveDivisor ? (padded ? '\\|{2,}' : '\\|+') : operand;
  const tests: TestCase[] = algorithm.examples.map(([x, y]) => [
    encode(algorithm.arity === 1 ? x : [x, y], encoding),
    encode(algorithm.calculate(x, y), encoding)
  ]);
  const stateNotes = Object.fromEntries(Object.entries(machine.stateNames).flatMap(([state, name]) => {
    const note = algorithm.phases?.[name.replace(/^core:/, '')];
    return note ? [[state, note]] : [];
  }));
  const format = padded
    ? 'Число n кодируется n + 1 чертами, ноль — одной чертой.'
    : 'Число n кодируется n чертами, ноль — пустым блоком λ.';
  const input = algorithm.arity === 1 ? 'На ленте один блок для x.' : 'На ленте два блока <code>x*y</code>.';
  const output = algorithm.paired ? 'Результат записан как <code>q*r</code>, где q — частное, r — остаток.' : 'На ленте остаётся код результата.';
  return {
    ...machine, algorithm, stateNotes, tests, exampleLabels: algorithm.examples.map(([x, y]) =>
      algorithm.arity === 1 ? `x = ${x}` : `x = ${x}, y = ${y}`),
    inputPattern: new RegExp(algorithm.arity === 1 ? `^${operand}$` : `^${operand}\\*${divisor}$`),
    id: `algorithm-${algorithm.id}-${encoding}`, index: 0, chapter: 0, section: 'algorithms', kind: 'build',
    title: algorithm.title, part: 'Унарные функции', theory: '', idea: '', plan: algorithm.plan, hints: [],
    goal: `<code>${algorithm.formula}</code>. ${input} ${format} ${algorithm.positiveDivisor ? 'Делитель y должен быть больше нуля. ' : ''}${output}`
  };
}
