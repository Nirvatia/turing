import { M } from './machine-builders';

type Builder = InstanceType<typeof M.Builder>;
export type UnaryMachine = ReturnType<Builder['finish']>;
export type DivisionResult = 'quotient' | 'ceiling' | 'remainder' | 'pair';

const blank = '_';
const unit = '|';

function eraseInput(b: Builder, symbols: string) {
  b.same('cleanHome', symbols, 'cleanHome', 'L');
  b.r('cleanHome', blank, 'clean', blank, 'R');
  for (const symbol of symbols) b.r('clean', symbol, 'clean', blank, 'R');
  b.r('clean', '#', 'HALT', blank, 'R');
}

export function unaryAddition(): UnaryMachine {
  const b = new M.Builder('_|*');
  b.same('start', unit, 'start', 'R');
  b.r('start', '*', 'toEnd', unit, 'R');
  b.same('toEnd', unit, 'toEnd', 'R');
  b.r('toEnd', blank, 'eraseExtra', blank, 'L');
  b.r('eraseExtra', unit, 'rewind', blank, 'L');
  b.same('rewind', unit, 'rewind', 'L');
  b.r('rewind', blank, 'HALT', blank, 'R');
  return b.finish();
}

export function unaryProduct(): UnaryMachine {
  const b = new M.Builder('_|*ab#');
  const input = '|*ab';
  b.same('start', '|*', 'start', 'R');
  b.r('start', blank, 'findSeparator', '#', 'L');
  b.same('findSeparator', unit, 'findSeparator', 'L');
  b.r('findSeparator', '*', 'nextY', '*', 'R');
  b.same('nextY', 'b', 'nextY', 'R');
  b.r('nextY', unit, 'findXHome', 'b', 'L');
  b.r('nextY', '#', 'cleanHome', '#', 'L');
  b.same('findXHome', input, 'findXHome', 'L');
  b.r('findXHome', blank, 'nextX', blank, 'R');
  b.same('nextX', 'a', 'nextX', 'R');
  b.r('nextX', unit, 'appendX', 'a', 'R');
  b.r('nextX', '*', 'restoreX', '*', 'L');
  b.same('appendX', input + '#', 'appendX', 'R');
  b.r('appendX', blank, 'returnX', unit, 'L');
  b.same('returnX', input + '#', 'returnX', 'L');
  b.r('returnX', blank, 'nextX', blank, 'R');
  b.r('restoreX', 'a', 'restoreX', unit, 'L');
  b.r('restoreX', blank, 'nextSeparator', blank, 'R');
  b.same('nextSeparator', unit, 'nextSeparator', 'R');
  b.r('nextSeparator', '*', 'nextY', '*', 'R');
  eraseInput(b, input);
  return b.finish();
}

export function unaryDivisionByThree(ceiling: boolean): UnaryMachine {
  const b = new M.Builder('_|a#');
  b.same('start', unit, 'start', 'R');
  b.r('start', blank, 'rewind', '#', 'L');
  b.same('rewind', '|a#', 'rewind', 'L');
  b.r('rewind', blank, 'r0', blank, 'R');
  for (let residue = 0; residue < 3; residue++) {
    const state = 'r' + residue;
    b.same(state, 'a', state, 'R');
    b.r(state, unit, residue === 2 ? 'appendGroup' : 'r' + (residue + 1), 'a', 'R');
    b.r(state, '#', ceiling && residue > 0 ? 'roundUp' : 'cleanHome', '#', ceiling && residue > 0 ? 'R' : 'L');
  }
  b.same('appendGroup', '|a#', 'appendGroup', 'R');
  b.r('appendGroup', blank, 'rewind', unit, 'L');
  if (ceiling) {
    b.same('roundUp', unit, 'roundUp', 'R');
    b.r('roundUp', blank, 'returnToHash', unit, 'L');
    b.same('returnToHash', unit, 'returnToHash', 'L');
    b.r('returnToHash', '#', 'cleanHome', '#', 'L');
  }
  eraseInput(b, 'a');
  return b.finish();
}

export function unaryDivision(result: DivisionResult): UnaryMachine {
  const input = '|*abt';
  const b = new M.Builder('_' + input + '#');
  b.same('start', '|*', 'start', 'R');
  b.r('start', blank, 'findSeparator', '#', 'L');
  b.same('findSeparator', unit, 'findSeparator', 'L');
  b.r('findSeparator', '*', 'matchY', '*', 'R');
  b.same('matchY', 'b', 'matchY', 'R');
  b.r('matchY', unit, 'findXHome', 'b', 'L');
  b.r('matchY', '#', 'resetY', '#', 'L');
  b.same('findXHome', input, 'findXHome', 'L');
  b.r('findXHome', blank, 'matchX', blank, 'R');
  b.same('matchX', 'at', 'matchX', 'R');
  b.r('matchX', unit, 'crossX', 't', 'R');
  b.same('crossX', '|at', 'crossX', 'R');
  b.r('crossX', '*', 'matchY', '*', 'R');

  b.r('resetY', 'b', 'resetY', unit, 'L');
  b.r('resetY', '*', 'commitX', '*', 'L');
  b.r('commitX', 't', 'commitX', 'a', 'L');
  b.same('commitX', '|a', 'commitX', 'L');
  b.r('commitX', blank, result === 'remainder' ? 'findY' : 'appendQuotient', blank, 'R');
  if (result === 'remainder') {
    b.same('findY', '|a', 'findY', 'R');
    b.r('findY', '*', 'matchY', '*', 'R');
  } else {
    b.same('appendQuotient', input + '#', 'appendQuotient', 'R');
    b.r('appendQuotient', blank, 'backToHash', unit, 'L');
    b.same('backToHash', unit, 'backToHash', 'L');
    b.r('backToHash', '#', 'findSeparator', '#', 'L');
  }

  if (result === 'quotient') {
    b.r('matchX', '*', 'cleanHome', '*', 'L');
  } else if (result === 'ceiling') {
    b.r('matchX', '*', 'checkRemainder', '*', 'L');
    b.r('checkRemainder', 't', 'roundUp', 't', 'R');
    b.same('checkRemainder', 'a', 'cleanHome', 'L');
    b.r('checkRemainder', blank, 'clean', blank, 'R');
    b.same('roundUp', input + '#', 'roundUp', 'R');
    b.r('roundUp', blank, 'finishRounded', unit, 'L');
    b.same('finishRounded', unit, 'finishRounded', 'L');
    b.r('finishRounded', '#', 'cleanHome', '#', 'L');
  } else {
    if (result === 'pair') {
      b.r('matchX', '*', 'appendResultSeparator', '*', 'R');
      b.same('appendResultSeparator', '|b#', 'appendResultSeparator', 'R');
      b.r('appendResultSeparator', blank, 'remainderHome', '*', 'L');
    } else {
      b.r('matchX', '*', 'remainderHome', '*', 'L');
    }
    b.same('remainderHome', input + '#', 'remainderHome', 'L');
    b.r('remainderHome', blank, 'copyRemainder', blank, 'R');
    b.same('copyRemainder', 'a', 'copyRemainder', 'R');
    b.r('copyRemainder', 't', 'appendRemainder', 'a', 'R');
    b.r('copyRemainder', '*', 'cleanHome', '*', 'L');
    b.same('appendRemainder', input + '#', 'appendRemainder', 'R');
    b.r('appendRemainder', blank, 'remainderHome', unit, 'L');
  }
  eraseInput(b, input);
  return b.finish();
}

// The core programs leave a contiguous word and halt on it (or on its first cell for empty output).
export function withExtraUnit(core: UnaryMachine, arity: 1 | 2, paired: boolean): UnaryMachine {
  const b = new M.Builder(core.alphabet);
  const name = (q: string) => 'core:' + core.stateNames[q]!;
  b.r('start', unit, arity === 2 ? 'findLastUnit' : name('q1'), blank, 'R');
  if (arity === 2) {
    b.same('findLastUnit', '|*', 'findLastUnit', 'R');
    b.r('findLastUnit', blank, 'stripLastUnit', blank, 'L');
    b.r('stripLastUnit', unit, 'rewindInput', blank, 'L');
    b.same('rewindInput', '|*', 'rewindInput', 'L');
    b.r('rewindInput', blank, name('q1'), blank, 'R');
  }
  for (const [from, read, to, write, move] of core.solution) {
    b.r(name(from), read, to === 'q0' ? (paired ? 'padQuotient' : 'padLastNumber') : name(to), write, move);
  }
  if (paired) {
    b.same('padQuotient', '|*', 'writeLeftPad', 'L');
    b.r('writeLeftPad', blank, 'padLastNumber', unit, 'R');
  }
  b.same('padLastNumber', paired ? '|*' : unit, 'padLastNumber', 'R');
  b.r('padLastNumber', blank, 'HALT', unit, 'S');
  return b.finish();
}
