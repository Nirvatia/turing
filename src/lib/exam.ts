import { M } from './machine-builders';
import type { Level } from './types';

type Machine = Pick<Level, 'alphabet' | 'states' | 'solution'> & {
  stateNames: Record<string, string>;
};
type Pair = [number, number];
type Operation = 'compare' | 'abs' | 'add' | 'sub';
export type ExamLevel = Level & Machine & {
  proof: string[];
  source?: string;
  inputPattern: RegExp;
};
export const EXAM_CHECK_LIMIT = 12_000;

const blank = '_';
const unit = '|';
const pairs: Pair[] = [[5, 2], [0, 0], [0, 4], [4, 0], [3, 3], [2, 5], [12, 4], [13, 7], [8, 3], [16, 1]];

export function unaryAbs(weight: number): Machine {
  const b = new M.Builder('_|*ab#');
  b.same('start', '|', 'start', 'R');
  b.r('start', '*', 'takeY', '*', 'R');
  b.same('takeY', 'b', 'takeY', 'R');
  b.r('takeY', '|', 'toX', 'b', 'L');
  b.r('takeY', blank, 'eraseY', blank, 'L');
  b.r('eraseY', 'b', 'eraseY', blank, 'L');
  b.r('eraseY', '*', 'eraseMarkedX', blank, 'L');
  b.r('eraseMarkedX', 'a', 'eraseMarkedX', blank, 'L');
  b.same('eraseMarkedX', '|_', 'HALT', 'S');
  b.same('toX', 'b', 'toX', 'L');
  b.r('toX', '*', 'takeX1', '*', 'L');

  for (let count = 1; count <= weight; count++) {
    const take = 'takeX' + count;
    b.same(take, 'a', take, 'L');
    b.r(take, '|', count === weight ? 'returnY' : 'takeX' + (count + 1), 'a', count === weight ? 'R' : 'L');
    const deficit = 'endFor' + count;
    b.r(take, blank, deficit, blank, 'R');
    b.same(deficit, 'a*b|', deficit, 'R');
    b.r(deficit, blank, 'append' + (weight - count + 1), '#', 'R');
  }
  b.same('returnY', 'a', 'returnY', 'R');
  b.r('returnY', '*', 'takeY', '*', 'R');

  for (let remaining = 1; remaining <= weight; remaining++) {
    b.r('append' + remaining, blank, remaining === 1 ? 'outputHome' : 'append' + (remaining - 1), '|', remaining === 1 ? 'L' : 'R');
  }
  b.same('outputHome', '|', 'outputHome', 'L');
  b.r('outputHome', '#', 'scanY', '#', 'L');
  b.r('scanY', '|', 'outputEnd', 'b', 'R');
  b.same('scanY', 'b', 'scanY', 'L');
  b.r('scanY', '*', 'eraseHome', '*', 'L');
  b.same('outputEnd', 'b#|', 'outputEnd', 'R');
  b.r('outputEnd', blank, 'append' + weight, blank, 'S');
  b.same('eraseHome', 'a', 'eraseHome', 'L');
  b.r('eraseHome', blank, 'eraseInput', blank, 'R');
  for (const symbol of 'a*b') b.r('eraseInput', symbol, 'eraseInput', blank, 'R');
  b.r('eraseInput', '#', 'HALT', blank, 'R');
  return b.finish();
}

export function unaryQuotients(left: number, right: number, ceil: boolean): Machine {
  const b = new M.Builder('_|*x#');
  b.same('start', '|*', 'start', 'R');
  b.r('start', blank, 'homeX0', '#', 'L');
  for (const [side, divisor, terminator] of [['X', left, '*'], ['Y', right, '#']] as const) {
    for (let residue = 0; residue < divisor; residue++) {
      const scan = 'scan' + side + residue;
      b.same(scan, 'x', scan, 'R');
      b.r(scan, '|', residue + 1 === divisor ? 'end' + side : 'scan' + side + (residue + 1), 'x', 'R');
      b.r(scan, terminator, side === 'X' ? 'scanY0' : ceil && residue !== 0 ? 'roundEnd' : 'cleanHome', terminator, side === 'Y' && ceil && residue !== 0 ? 'R' : side === 'X' ? 'R' : 'L');
    }
    b.same('end' + side, '|*x#', 'end' + side, 'R');
    b.r('end' + side, blank, 'home' + side + '0', '|', 'L');
    b.same('home' + side + '0', '|*x#', 'home' + side + '0', 'L');
    b.r('home' + side + '0', blank, side === 'X' ? 'scanX0' : 'findY', blank, 'R');
  }
  b.same('findY', 'x', 'findY', 'R');
  b.r('findY', '*', 'scanY0', '*', 'R');
  if (ceil) {
    b.same('roundEnd', '|', 'roundEnd', 'R');
    b.r('roundEnd', blank, 'cleanHome', '|', 'L');
    b.same('cleanHome', '|#', 'cleanHome', 'L');
  }
  b.same('cleanHome', 'x*', 'cleanHome', 'L');
  b.r('cleanHome', blank, 'clean', blank, 'R');
  for (const symbol of 'x*') b.r('clean', symbol, 'clean', blank, 'R');
  b.r('clean', '#', 'HALT', blank, 'R');
  return b.finish();
}

const unaryFormat = 'Вход имеет вид <code>|ˣ*|ʸ</code>. Каждая черта — единица, а ноль обозначается отсутствием черт. После остановки на ленте должен остаться только ответ в той же записи. Для нулевого результата лента пуста.';
const unaryPattern = /^\|*\*\|*$/;
const unaryWord = (n: number) => unit.repeat(n);
const unaryInput = (x: number, y: number) => unaryWord(x) + '*' + unaryWord(y);
const quotient = (left: number, right: number, ceil: boolean, x: number, y: number) =>
  Math.floor(x / left) + (ceil ? Math.ceil(y / right) : Math.floor(y / right));

function weighted(weight: number, source?: string) {
  const formula = `|x − ${weight}y|`;
  return {
    id: `weighted-${weight}`, title: formula, part: 'Унарная разность', source,
    goal: `Постройте МТ, вычисляющую <code>f(x, y) = ${formula}</code>. ${unaryFormat}`,
    ...unaryAbs(weight), inputPattern: unaryPattern,
    tests: pairs.map(([x, y]) => [unaryInput(x, y), unaryWord(Math.abs(x - weight * y))] as [string, string]),
    proof: [
      `На входе x черт слева и y справа. После j полных сопоставлений слева помечено ровно ${weight}j черт (метка a), справа ровно j (метка b). Изначально j = 0. Состояние takeY помечает очередную правую черту, затем цепочка takeX1…takeX${weight} помечает по одной левой за шаг счёта. Если цепочка завершена, инвариант верен для j + 1.`,
      `Если правые черты кончились первыми, eraseY и eraseMarkedX стирают правую часть, разделитель и помеченный левый суффикс. Остаётся x − ${weight}y черт, в том числе пустое слово при равенстве.`,
      `Если при очередном сопоставлении нашли только i < ${weight} левых черт, то x = ${weight}j + i. За маркером # машина пишет ${weight} − i черт, затем дописывает ${weight} за каждую из y − j − 1 ещё не помеченных правых черт. Итого ${weight}y − x. eraseInput стирает исходный блок и #, поэтому выход состоит только из черт.`,
      'Каждое сопоставление помечает новую правую черту. После исчерпания левой части дописывание тоже помечает по одной новой правой черте. Все проходы идут до границы конечного блока, счёт внутри одного сопоставления ограничен коэффициентом, очистка конечна. Значит, каждый допустимый вход приводит в q0 с требуемым модулем.'
    ]
  };
}

function grouped(left: number, right: number, ceil: boolean, source?: string) {
  const formula = `⌊x/${left}⌋ + ${ceil ? `⌈y/${right}⌉` : `⌊y/${right}⌋`}`;
  return {
    id: `quotient-${left}-${right}-${ceil ? 'ceil' : 'floor'}`, title: formula, part: 'Унарное деление', source,
    goal: `Постройте МТ, вычисляющую <code>f(x, y) = ${formula}</code>. ${unaryFormat}`,
    ...unaryQuotients(left, right, ceil), inputPattern: unaryPattern,
    tests: pairs.map(([x, y]) => [unaryInput(x, y), unaryWord(quotient(left, right, ceil, x, y))] as [string, string]),
    proof: [
      `Машина добавляет # после входа. На проходе scanX или scanY метка x занимает место каждой прочитанной черты. После обработки t черт данного числа состояние хранит остаток t mod d, где d = ${left} слева и d = ${right} справа. После записи результата каждой полной группы за # находится по одной черте за каждую из ⌊t/d⌋ полных групп этой стороны, плюс накопленный результат предыдущей стороны.`,
      'Переход при остатке меньше d − 1 только увеличивает остаток на единицу. При остатке d − 1 переход в end дописывает одну черту к результату и возобновляет проход с остатком 0. Метки сохраняются, поэтому ни одна группа не считается дважды.',
      `На разделителе * левый остаток отбрасывается и начинается правая часть. На # ${ceil ? 'машина дописывает ровно одну черту при ненулевом правом остатке, так что вклад справа равен ⌈y/d⌉' : 'правый остаток также отбрасывается, так что вклад справа равен ⌊y/d⌋'}. Очистка стирает все метки, * и #. Остаётся только ${formula} черт.`,
      'Каждый цикл помечает новую входную черту, а переходы между проходами идут до границ конечного слова или результата. Дополнительное округление выполняется не более одного раза. Очистка проходит конечный блок и приводит в q0.'
    ]
  };
}

const operationInfo = {
  compare: { name: 'Сравнение', formula: 'a ⋚ b', instruction: 'Сравните числа и замените * на &lt;, &gt; или =. Оба числа должны сохраниться.' },
  abs: { name: 'Модуль разности', formula: '|a − b|', instruction: 'Вычислите |a − b|. После остановки оставьте только результат в той же системе счисления.' },
  add: { name: 'Сумма', formula: 'a + b', instruction: 'Вычислите a + b. После остановки оставьте только результат в той же системе счисления.' },
  sub: { name: 'Разность с отсечением', formula: 'max(a − b, 0)', instruction: 'Вычислите max(a − b, 0). После остановки оставьте только результат в той же системе счисления.' }
};

function positionalProof(base: number, operation: Operation) {
  if (operation === 'compare') return [
    `На канонической записи в базе ${base} число из n цифр (n ≥ 2) не меньше ${base}ⁿ⁻¹, а любая более короткая запись меньше ${base}ⁿ⁻¹. Поэтому при разных длинах знак определяется длиной.`,
    'В проходе takeA/takeB отмечаются по одной цифре слева и справа. После k полных проходов по обе стороны помечено k цифр. Если с одной стороны больше нечего помечать, машина определяет меньшую длину или равенство длин. Метки обратимы и сохраняют исходные цифры.',
    `При равной длине машина восстанавливает цифры и отмечает совпадающие пары от старшего разряда (lexA/lexB). Веса младших разрядов дают суммарную разность по модулю не больше ${base}ᵐ − 1, где m — число младших разрядов. Поэтому первая несовпавшая пара определяет знак, а отсутствие такой пары означает равенство.`,
    'В каждой фазе число непомеченных цифр убывает. Все сканирования ограничены концами слова или разделителем. В конце восстанавливаются все метки, заменяется только * и машина входит в q0.'
  ];
  return [
    `Состояния decB/decA выполняют вычитание единицы справа налево. На каждом нуле пишется ${base - 1}, а первая ненулевая цифра уменьшается. Замена k нулей добавляет ${base}ᵏ − 1, уменьшение следующей цифры вычитает ${base}ᵏ. Достижение разделителя или границы слева без ненулевой цифры означает ноль. Обратный перенос при прибавлении единицы обнуляет конечные цифры ${base - 1} и увеличивает следующую цифру либо пишет новую 1.`,
    operation === 'add'
      ? 'После k полных итераций слева записано a + k, справа b − k (с допустимыми рабочими ведущими нулями). Каждая итерация уменьшает правое число на 1 и увеличивает левое на 1. При правом нуле очистка оставляет каноническую запись суммы слева.'
      : 'После k полных итераций слева записано a − k, справа b − k. Каждая успешная итерация уменьшает оба числа на 1. Слева удаляется появившийся ведущий ноль, кроме единственного нуля. Когда справа ноль, машина стирает правый блок и *: остаётся a − b.',
    ...(operation === 'abs' ? ['Если первым исчерпано левое число, справа уже выполнено одно лишнее уменьшение. Машина прибавляет справа 1, восстанавливая b − a, стирает левый блок и разделитель и удаляет ведущие нули справа, сохраняя единственный ноль при необходимости. При одновременном исчерпании срабатывает проверка правого нуля и остаётся 0.'] : []),
    ...(operation === 'sub' ? ['Если левое число уже равно нулю, а справа удалось выполнить очередное уменьшение, то a < b. Машина стирает изменённые блоки и разделитель и оставляет единственную цифру 0.'] : []),
    'Правое число убывает в каждой полной итерации. Неудачное уменьшение сразу ведёт к финальной ветви. Каждый проход ограничен концом записи или разделителем, а очистка и удаление ведущих нулей конечны. Машина входит в q0 с требуемым ответом.'
  ];
}

function positional(base: number, operation: Operation, source?: string) {
  const { name, formula, instruction } = operationInfo[operation];
  const number = `(?:0|[1-${base - 1}][0-${base - 1}]*)`;
  const examples: Pair[] = [[base + 3, 2], [0, 0], [0, 1], [1, 0], [base - 1, base - 1], [1, base], [base, 1], [base + 1, base + 1], [base + 2, base + 1], [2, base + 2]];
  const inBase = (x: number) => x.toString(base);
  return {
    id: `${operation}-${base}`, title: `${name} в базе ${base}`, part: name, source,
    goal: `Постройте МТ для <code>${formula}</code>. Вход <code>a*b</code> состоит из двух неотрицательных чисел в базе ${base}. Ведущие нули не допускаются, ноль записывается цифрой 0. ${instruction}`,
    ...(operation === 'compare' ? M.compareMachine(M.digits(base), 'sign') : M.twoNumberMachine(base, operation)) as Machine,
    inputPattern: new RegExp(`^${number}\\*${number}$`),
    tests: examples.map(([a, b]) => [
      `${inBase(a)}*${inBase(b)}`,
      operation === 'compare' ? `${inBase(a)}${a < b ? '<' : a > b ? '>' : '='}${inBase(b)}` :
        inBase(operation === 'abs' ? Math.abs(a - b) : operation === 'add' ? a + b : Math.max(a - b, 0))
    ] as [string, string]),
    proof: positionalProof(base, operation)
  };
}

const tasks = [
  weighted(2, '1.1'), grouped(3, 2, true, '1.2'), positional(3, 'compare', '2.1'), positional(3, 'abs', '2.2'),
  ...[1, 3, 4, 5, 6, 7].map(weight => weighted(weight)),
  grouped(2, 2, false), grouped(2, 3, true), grouped(3, 3, false),
  grouped(4, 2, false), grouped(4, 3, true), grouped(5, 4, true),
  ...[2, 4, 5, 6, 7].map(base => positional(base, 'compare')),
  ...[2, 4, 5, 6].map(base => positional(base, 'abs')),
  ...[2, 3, 5].map(base => positional(base, 'add')),
  ...[2, 3].map(base => positional(base, 'sub'))
];

export const EXAM_LEVELS: ExamLevel[] = tasks.map((task, i) => ({
  ...task,
  id: 'exam-' + task.id,
  index: i + 1,
  chapter: Math.floor(i / 10) + 1,
  section: 'exam',
  kind: 'build',
  theory: '', idea: '', plan: [], hints: []
}));
