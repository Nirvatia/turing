// @ts-nocheck
import { M } from './machine-builders';
import { LOOP } from './source-data';

const B = '_';
const enc = n => '1'.repeat(n + 1);
const pair = (x, y) => `${enc(x)}*${enc(y)}`;

export function absXMinusKY(k) {
  const b = new M.Builder('_1*abcdef#$');
  const all = '1*abcdef#$';
  b.same('start', '1*', 'start', 'R');
  b.r('start', B, 'initC1', '#', 'R');
  b.r('initC1', B, 'initC2', 'c', 'R'); b.r('initC2', B, 'initD1', 'c', 'R');
  b.r('initD1', B, 'initD2', 'd', 'R'); b.r('initD2', B, 'homeXStart', 'd', 'L');
  b.same('homeXStart', all, 'homeXStart', 'L'); b.r('homeXStart', B, 'xSkip', B, 'R');
  b.r('xSkip', '1', 'x1', 'a', 'R');
  b.same('homeX', all, 'homeX', 'L'); b.r('homeX', B, 'x1', B, 'R');
  b.r('x1', '1', 'appX', 'a', 'R'); b.r('x1', 'a', 'x1', 'a', 'R'); b.r('x1', '*', 'ySkip', '*', 'R');
  b.r('ySkip', '1', 'y1', 'b', 'R');
  b.same('appX', all, 'appX', 'R'); b.r('appX', B, 'homeX', 'c', 'L');
  b.same('homeY', all, 'homeY', 'L'); b.r('homeY', B, 'y1', B, 'R');
  b.r('y1', '1', 'appY1', 'b', 'R'); b.r('y1', 'a', 'y1', 'a', 'R'); b.r('y1', 'b', 'y1', 'b', 'R'); b.r('y1', '*', 'y1', '*', 'R'); b.r('y1', '#', 'homeCancel', '#', 'L'); b.r('y1', B, 'homeCancel', B, 'L');
  for (let i = 1; i <= k; i++) {
    const state = 'appY' + i;
    b.same(state, all, state, 'R');
    b.r(state, B, i === k ? 'homeY' : 'appY' + (i + 1), 'd', i === k ? 'L' : 'R');
  }
  b.same('homeCancel', all, 'homeCancel', 'L'); b.r('homeCancel', B, 'findC', B, 'R');
  b.same('findC', 'abdef#*', 'findC', 'R');
  b.r('findC', 'c', 'homeD', 'e', 'L'); b.r('findC', B, 'compactStart', B, 'S');
  b.same('homeD', all, 'homeD', 'L'); b.r('homeD', B, 'findD', B, 'R');
  b.same('findD', 'abcef#*', 'findD', 'R');
  b.r('findD', 'd', 'homeCancel', 'f', 'L'); b.r('findD', B, 'compactStart', 'c', 'S');
  b.same('compactStart', all, 'compactStart', 'R'); b.r('compactStart', B, 'initResult', '$', 'R');
  b.r('initResult', B, 'homeCompact', '1', 'L');
  b.same('homeCompact', all, 'homeCompact', 'L'); b.r('homeCompact', B, 'compactFind', B, 'R');
  b.same('compactFind', 'abef#*' + B, 'compactFind', 'R');
  b.r('compactFind', 'c', 'appendCompact', 'e', 'R'); b.r('compactFind', 'd', 'appendCompact', 'f', 'R');
  b.r('compactFind', '$', 'cleanHome', '$', 'L');
  b.same('appendCompact', all, 'appendCompact', 'R'); b.r('appendCompact', B, 'homeCompact', '1', 'L');
  b.same('cleanHome', all, 'cleanHome', 'L'); b.r('cleanHome', B, 'clean', B, 'R');
  for (const a of 'abef#*$') b.r('clean', a, 'clean', B, 'R');
  b.r('clean', 'c', 'clean', B, 'R'); b.r('clean', 'd', 'clean', B, 'R');
  b.same('clean', '1', 'clean', 'R'); b.r('clean', B, 'HALT', B, 'S');
  const machine = b.finish(); machine.names = b.names.slice(); return machine;
}

export function ceilThirdFloorHalf() {
  const b = new M.Builder('_1*ab#');
  const all = '1*ab#';
  b.same('start', '1*', 'start', 'R'); b.r('start', B, 'homeXStart', '#', 'L');
  b.same('homeXStart', all, 'homeXStart', 'L'); b.r('homeXStart', B, 'xEmpty', B, 'R');
  b.same('homeX', all, 'homeX', 'L'); b.r('homeX', B, 'xStart', B, 'R');
  b.r('xEmpty', '1', 'xStart', 'a', 'R'); b.r('xEmpty', '*', 'homeYStart', '*', 'S');
  b.r('xStart', '1', 'x2', 'a', 'R'); b.r('xStart', 'a', 'xStart', 'a', 'R'); b.r('xStart', '*', 'homeYStart', '*', 'S');
  b.r('x1', '1', 'x2', 'a', 'R'); b.r('x2', '1', 'x3', 'a', 'R'); b.r('x3', '1', 'appX', 'a', 'R');
  for (const state of ['x1', 'x2', 'x3']) {
    b.r(state, 'a', state, 'a', 'R');
    b.r(state, '*', 'appXFinal', '*', 'R');
  }
  b.same('appX', all, 'appX', 'R'); b.r('appX', B, 'homeX', '1', 'L');
  b.same('appXFinal', all, 'appXFinal', 'R'); b.r('appXFinal', B, 'homeYStart', '1', 'L');
  b.same('homeYStart', all, 'homeYStart', 'L'); b.r('homeYStart', B, 'yEmpty', B, 'R');
  b.r('yEmpty', '1', 'y1', 'b', 'R'); b.r('yEmpty', '#', 'homeClean', '#', 'L');
  b.same('yEmpty', 'a*', 'yEmpty', 'R');
  b.r('y1', '1', 'y2', 'b', 'R'); b.r('y2', '1', 'appY', 'b', 'R');
  b.r('y1', 'a', 'y1', 'a', 'R'); b.r('y2', 'a', 'y2', 'a', 'R'); b.r('y1', 'b', 'y1', 'b', 'R'); b.r('y2', 'b', 'y2', 'b', 'R');
  b.r('y1', '*', 'y1', '*', 'R'); b.r('y2', '*', 'y2', '*', 'R');
  b.r('y1', '#', 'homeClean', '#', 'L'); b.r('y2', '#', 'homeClean', '#', 'L');
  b.r('y1', B, 'homeClean', B, 'L'); b.r('y2', B, 'homeClean', B, 'L');
  b.same('appY', all, 'appY', 'R'); b.r('appY', B, 'homeY', '1', 'L');
  b.same('homeY', all, 'homeY', 'L'); b.r('homeY', B, 'y1', B, 'R');
  b.same('homeClean', all, 'homeClean', 'L'); b.r('homeClean', B, 'clean', B, 'R');
  for (const a of 'ab*#') b.r('clean', a, 'clean', B, 'R');
  b.same('clean', '1', 'clean', 'R'); b.r('clean', B, 'HALT', '1', 'S');
  const machine = b.finish(); machine.names = b.names.slice(); return machine;
}

export const customFunctionLevels = [
  {
    id: 'u-abs-2', title: 'f(x, y) = |x − 2y|', goal: 'Вычислить f(x, y) = |x − 2y| в кодировке n+1 единиц.',
    machine: absXMinusKY(2),
    tests: [[5, 2], [1, 3], [4, 0], [0, 2], [3, 1], [2, 1]].map(([x, y]) => [pair(x, y), enc(Math.abs(x - 2 * y))])
  },
  {
    id: 'u-ceil-floor', title: 'f(x, y) = ⌈x / 3⌉ + ⌊y / 2⌋', goal: 'Вычислить f(x, y) = ⌈x / 3⌉ + ⌊y / 2⌋ в кодировке n+1 единиц.',
    machine: ceilThirdFloorHalf(),
    tests: [[5, 5], [3, 3], [1, 1], [0, 0], [6, 2], [2, 4], [4, 1]].map(([x, y]) => [pair(x, y), enc(Math.ceil(x / 3) + Math.floor(y / 2))])
  },
  {
    id: 'u-abs-1', title: 'f(x, y) = |x − y|', goal: 'Вычислить модуль разности в кодировке n+1 единиц.',
    machine: absXMinusKY(1),
    tests: [[4, 1], [1, 4], [0, 0], [2, 2], [5, 3]].map(([x, y]) => [pair(x, y), enc(Math.abs(x - y))])
  },
  {
    id: 'u-abs-3', title: 'f(x, y) = |x − 3y|', goal: 'Вычислить f(x, y) = |x − 3y| в кодировке n+1 единиц.',
    machine: absXMinusKY(3),
    tests: [[6, 2], [2, 3], [7, 1], [0, 2], [4, 0], [3, 1]].map(([x, y]) => [pair(x, y), enc(Math.abs(x - 3 * y))])
  }
];
