// @ts-nocheck
import type { Move, Rule } from './types';

export const M = (() => {
  const B = '_';

  class Builder {
    private names = ['start'];
    private rules: Rule[] = [];

    constructor(private alphabet: string) {}

    private q(name: string) {
      if (name !== 'HALT' && !this.names.includes(name)) this.names.push(name);
    }

    r(from: string, read: string, to: string, write = read, move: Move = 'S') {
      this.q(from);
      this.q(to);
      this.rules.push([from, read, to, write, move]);
    }

    same(from: string, reads: string, to: string, move: Move) {
      for (const symbol of reads) this.r(from, symbol, to, symbol, move);
    }

    finish() {
      const ids = new Map(this.names.map((name, index) => [name, 'q' + (index + 1)]));
      const states = [...ids.values()];
      return {
        alphabet: this.alphabet,
        states,
        stateNames: Object.fromEntries(this.names.map((name, index) => [states[index]!, name])),
        solution: this.rules.map(([from, read, to, write, move]): Rule =>
          [ids.get(from)!, read, to === 'HALT' ? 'q0' : ids.get(to)!, write, move])
      };
    }
  }

  const digits = base => Array.from({length: base}, (_, i) => String(i)).join('');
  const valueOf = (word, base) => [...word].reduce((n, d) => n * base + Number(d), 0);
  const inBase = (n, base) => n.toString(base);

  function constantMachine(base, operation, amount) {
    const d = digits(base), last = d[base - 1];
    const b = new Builder(B + d);
    b.same('start', d, 'start', 'R');
    if (operation === 'sub') {
      b.r('start', B, 'borrow', B, 'L');
      b.r('borrow', '0', 'borrow', last, 'L');
      for (let i = 1; i < base; i++) b.r('borrow', String(i), 'checkLeft', String(i - 1), 'L');
      b.same('checkLeft', d, 'HALT', 'S');
      b.r('checkLeft', B, 'first', B, 'R');
      b.r('first', '0', 'hasRight', '0', 'R');
      for (let i = 1; i < base; i++) b.r('first', String(i), 'HALT', String(i), 'S');
      b.same('hasRight', d, 'eraseFirst', 'L');
      b.r('hasRight', B, 'HALT', B, 'S');
      b.r('eraseFirst', '0', 'HALT', B, 'S');
      return b.finish();
    }
    const initial = operation === 'add' ? amount : 0;
    b.r('start', B, 'carry' + initial, B, 'L');
    const maxCarry = operation === 'add' ? amount : amount - 1;
    for (let carry = 0; carry <= maxCarry; carry++) {
      for (let i = 0; i < base; i++) {
        const v = operation === 'add' ? i + carry : i * amount + carry;
        b.r('carry' + carry, String(i), 'carry' + Math.floor(v / base), String(v % base), 'L');
      }
      if (!carry) b.r('carry0', B, 'HALT', B, 'S');
      else b.r('carry' + carry, B, 'carry' + Math.floor(carry / base), String(carry % base), 'L');
    }
    return b.finish();
  }

  function reverseMachine(symbols) {
    const b = new Builder(B + symbols + '#x');
    b.same('start', symbols, 'start', 'R');
    b.r('start', B, 'take', '#', 'L');
    b.r('take', 'x', 'take', 'x', 'L');
    for (const a of symbols) {
      b.r('take', a, 'carry' + a, 'x', 'R');
      b.same('carry' + a, symbols + 'x#', 'carry' + a, 'R');
      b.r('carry' + a, B, 'return', a, 'L');
    }
    b.r('take', B, 'clean', B, 'R');
    b.same('return', symbols, 'return', 'L');
    b.r('return', '#', 'take', '#', 'L');
    b.r('clean', 'x', 'clean', B, 'R');
    b.r('clean', '#', 'HALT', B, 'R');
    return b.finish();
  }

  function sortMachine(symbols) {
    const b = new Builder(B + symbols);
    for (let i = 0; i < symbols.length; i++) {
      const previous = 'previous' + symbols[i];
      for (let j = 0; j < symbols.length; j++) {
        const current = symbols[j];
        if (j >= i) b.r(previous, current, 'previous' + current, current, 'R');
        else {
          b.r(previous, current, 'put' + current, symbols[i], 'L');
          b.r('put' + current, symbols[i], 'home', current, 'L');
        }
      }
      b.r(previous, B, 'stopHome', B, 'L');
    }
    b.same('start', symbols, 'previous' + symbols[0], 'S');
    b.r('start', B, 'stopHome', B, 'L');
    b.same('home', symbols, 'home', 'L');
    b.r('home', B, 'previous' + symbols[0], B, 'R');
    b.same('stopHome', symbols, 'stopHome', 'L');
    b.r('stopHome', B, 'HALT', B, 'R');
    return b.finish();
  }

  function unaryGroupMachine(group, output) {
    const b = new Builder(B + '|#x');
    b.same('start', '|', 'start', 'R');
    b.r('start', B, 'take1', '#', 'L');
    b.r('take1', 'x', 'take1', 'x', 'L');
    b.r('take1', B, 'clean', B, 'R');
    for (let i = 1; i <= group; i++) {
      b.r('take' + i, '|', i === group ? 'append1' : 'take' + (i + 1), 'x', i === group ? 'R' : 'L');
    }
    for (let i = 1; i <= output; i++) {
      b.same('append' + i, '|x#', 'append' + i, 'R');
      b.r('append' + i, B, i === output ? 'return' : 'append' + (i + 1), '|', i === output ? 'L' : 'R');
    }
    b.same('return', '|', 'return', 'L');
    b.r('return', '#', 'take1', '#', 'L');
    b.r('clean', 'x', 'clean', B, 'R');
    b.r('clean', '#', 'HALT', B, 'R');
    return b.finish();
  }

  function compareMachine(symbols, mode) {
    const marks = symbols === '|' ? {'|': 'x'} : Object.fromEntries([...symbols].map((a, i) => [a, String.fromCharCode(97 + i)]));
    const marked = Object.values(marks).join('');
    const b = new Builder(B + symbols + marked + '*' + (mode === 'sign' ? '<>=' : '#$'));
    b.same('start', symbols, 'start', 'R');
    b.r('start', '*', 'takeA', '*', 'L');
    b.same('takeA', marked, 'takeA', 'L');
    for (const a of symbols) b.r('takeA', a, 'crossA', marks[a], 'R');
    b.r('takeA', B, 'checkLeftEmpty', B, 'R');
    b.same('crossA', symbols + marked, 'crossA', 'R');
    b.r('crossA', '*', 'takeB', '*', 'R');
    b.same('takeB', marked, 'takeB', 'R');
    for (const a of symbols) b.r('takeB', a, 'returnStar', marks[a], 'L');
    b.r('takeB', B, 'gtHome', B, 'L');
    b.same('returnStar', symbols + marked, 'returnStar', 'L');
    b.r('returnStar', '*', 'takeA', '*', 'L');
    b.same('checkLeftEmpty', symbols + marked, 'checkLeftEmpty', 'R');
    b.r('checkLeftEmpty', '*', 'checkRightEmpty', '*', 'R');
    b.same('checkRightEmpty', marked, 'checkRightEmpty', 'R');
    for (const a of symbols) b.r('checkRightEmpty', a, 'ltHome', a, 'S');
    b.r('checkRightEmpty', B, symbols.length === 1 ? 'eqHome' : 'equalLengthHome', B, 'L');

    const restore = (name, action) => {
      b.same(name + 'Home', symbols + marked + '*', name + 'Home', 'L');
      b.r(name + 'Home', B, name, B, 'R');
      b.same(name, symbols, name, 'R');
      for (const a of symbols) b.r(name, marks[a], name, a, 'R');
      action(name);
    };
    const finalAction = sign => name => {
      const swap = mode !== 'sign' && ((mode === 'asc' && sign === '>') || (mode === 'desc' && sign === '<'));
      const after = name + 'After';
      b.r(name, '*', after, mode === 'sign' ? sign : '*', 'R');
      b.same(after, symbols, after, 'R');
      for (const a of symbols) b.r(after, marks[a], after, a, 'R');
      b.r(after, B, swap ? 'swapEnd' : 'HALT', B, 'S');
    };
    restore('lt', finalAction('<'));
    restore('gt', finalAction('>'));
    restore('eq', finalAction('='));

    if (symbols.length > 1) {
      restore('equalLength', name => {
        b.r(name, '*', 'equalLengthAfter', '*', 'R');
        b.same('equalLengthAfter', symbols, 'equalLengthAfter', 'R');
        for (const a of symbols) b.r('equalLengthAfter', marks[a], 'equalLengthAfter', a, 'R');
        b.r('equalLengthAfter', B, 'lexHome', B, 'L');
      });
      b.same('lexHome', symbols + marked + '*', 'lexHome', 'L');
      b.r('lexHome', B, 'lexA', B, 'R');
      b.same('lexA', marked, 'lexA', 'R');
      for (const a of symbols) {
        b.r('lexA', a, 'lexCross' + a, marks[a], 'R');
        b.same('lexCross' + a, symbols + marked, 'lexCross' + a, 'R');
        b.r('lexCross' + a, '*', 'lexB' + a, '*', 'R');
        b.same('lexB' + a, marked, 'lexB' + a, 'R');
        for (const c of symbols) {
          const destination = a < c ? 'ltHome' : a > c ? 'gtHome' : 'lexHome';
          b.r('lexB' + a, c, destination, a === c ? marks[c] : c, a === c ? 'L' : 'S');
        }
      }
      b.r('lexA', '*', 'eqHome', '*', 'S');
    }

    if (mode !== 'sign') {
      b.same('swapEnd', symbols + '*', 'swapEnd', 'R');
      b.r('swapEnd', B, 'swapHashHome', '$', 'L');
      b.same('swapHashHome', symbols + '*', 'swapHashHome', 'L');
      b.r('swapHashHome', B, 'swapA', '#', 'R');
      b.same('swapB', marked, 'swapB', 'R');
      b.r('swapB', '|', 'pipeBToHash', 'x', 'L');
      b.r('swapB', '$', 'swapCleanMiddle', B, 'L');
      b.same('swapA', marked, 'swapA', 'R');
      b.r('swapA', '|', 'pipeAToHash', 'x', 'L');
      b.r('swapA', '*', 'separatorToHash', '*', 'L');

      const prepend = (prefix, symbol, returnState) => {
        b.same(prefix + 'ToHash', symbols + marked + '*', prefix + 'ToHash', 'L');
        b.r(prefix + 'ToHash', '#', prefix + 'Out', '#', 'L');
        b.same(prefix + 'Out', '|*', prefix + 'Out', 'L');
        b.r(prefix + 'Out', B, returnState, symbol, 'R');
      };
      prepend('pipeB', '|', 'swapReturnB');
      prepend('separator', '*', 'swapReturnB');
      prepend('pipeA', '|', 'swapReturnA');
      b.same('swapReturnB', '|*', 'swapReturnB', 'R');
      b.r('swapReturnB', '#', 'swapSourceB', '#', 'R');
      b.same('swapSourceB', symbols + marked + B, 'swapSourceB', 'R');
      b.r('swapSourceB', '*', 'swapB', '*', 'R');
      b.same('swapReturnA', '|*', 'swapReturnA', 'R');
      b.r('swapReturnA', '#', 'swapA', '#', 'R');
      b.r('swapCleanMiddle', B, 'swapCleanMiddle', B, 'L');
      b.r('swapCleanMiddle', 'x', 'swapCleanMiddle', B, 'L');
      b.r('swapCleanMiddle', '*', 'swapCleanLeft', B, 'L');
      b.r('swapCleanLeft', 'x', 'swapCleanLeft', B, 'L');
      b.r('swapCleanLeft', '#', 'HALT', B, 'S');
    }
    return b.finish();
  }

  function twoNumberMachine(base, operation) {
    const d = digits(base), last = d[base - 1];
    const b = new Builder(B + d + '*');
    b.same('start', d + '*', 'start', 'R');
    b.r('start', B, 'decB', B, 'L');
    b.r('decB', '0', 'decB', last, 'L');
    for (let i = 1; i < base; i++) {
      b.r('decB', String(i), operation === 'add' ? 'toAIncrement' : 'toADecrement', String(i - 1), 'L');
    }
    b.r('decB', '*', 'clearB', '*', 'R');
    b.r('clearB', B, 'clearSeparator', B, 'L');
    for (const a of d) b.r('clearB', a, 'clearB', B, 'R');
    b.r('clearSeparator', B, 'clearSeparator', B, 'L');
    b.r('clearSeparator', '*', 'HALT', B, 'L');

    if (operation === 'add') {
      b.same('toAIncrement', d, 'toAIncrement', 'L');
      b.r('toAIncrement', '*', 'incA', '*', 'L');
      b.r('incA', last, 'incA', '0', 'L');
      for (let i = 0; i < base - 1; i++) b.r('incA', String(i), 'start', String(i + 1), 'R');
      b.r('incA', B, 'start', '1', 'R');
      return b.finish();
    }

    b.same('toADecrement', d, 'toADecrement', 'L');
    b.r('toADecrement', '*', 'decA', '*', 'L');
    b.r('decA', '0', 'decA', last, 'L');
    for (let i = 1; i < base; i++) b.r('decA', String(i), 'aCheckLeft', String(i - 1), 'L');
    b.same('aCheckLeft', d, 'start', 'S');
    b.r('aCheckLeft', B, 'aFirst', B, 'R');
    b.r('aFirst', '0', 'aHasRight', '0', 'R');
    for (let i = 1; i < base; i++) b.r('aFirst', String(i), 'start', String(i), 'S');
    b.same('aHasRight', d, 'aErase', 'L');
    b.r('aHasRight', '*', 'start', '*', 'S');
    b.r('aErase', '0', 'start', B, 'R');

    if (operation === 'sub') {
      b.r('decA', B, 'clearAll', '0', 'R');
      for (const a of d + '*') b.r('clearAll', a, 'clearAll', B, 'R');
      b.r('clearAll', B, 'HALT', B, 'S');
    } else {
      b.r('decA', B, 'absToEnd', B, 'R');
      b.same('absToEnd', d + '*', 'absToEnd', 'R');
      b.r('absToEnd', B, 'incB', B, 'L');
      b.r('incB', last, 'incB', '0', 'L');
      for (let i = 0; i < base - 1; i++) b.r('incB', String(i), 'absHome', String(i + 1), 'L');
      b.same('absHome', d + '*', 'absHome', 'L');
      b.r('absHome', B, 'absClearA', B, 'R');
      for (const a of d) b.r('absClearA', a, 'absClearA', B, 'R');
      b.r('absClearA', '*', 'stripB', B, 'R');
      b.r('stripB', '0', 'stripCheck', '0', 'R');
      for (let i = 1; i < base; i++) b.r('stripB', String(i), 'HALT', String(i), 'S');
      b.same('stripCheck', d, 'stripErase', 'L');
      b.r('stripCheck', B, 'HALT', B, 'S');
      b.r('stripErase', '0', 'stripB', B, 'R');
    }
    return b.finish();
  }

  function multiplyMachine(base, square = false) {
    const d = digits(base), last = d[base - 1];
    const marks = Object.fromEntries([...d].map((a, i) => [a, String.fromCharCode(97 + i)]));
    const marked = Object.values(marks).join('');
    const all = d + marked + '*#$';
    const b = new Builder(B + all);

    if (square) {
      b.same('start', d, 'start', 'R');
      b.r('start', B, 'dupHome', '*', 'L');
      b.same('dupHome', d, 'dupHome', 'L');
      b.r('dupHome', B, 'dupFind', B, 'R');
      b.same('dupFind', marked, 'dupFind', 'R');
      for (const a of d) {
        b.r('dupFind', a, 'dupCarry' + a, marks[a], 'R');
        b.same('dupCarry' + a, d + marked + '*', 'dupCarry' + a, 'R');
        b.r('dupCarry' + a, B, 'dupReturn', a, 'L');
      }
      b.r('dupFind', '*', 'dupRestore', '*', 'L');
      b.same('dupReturn', d + marked + '*', 'dupReturn', 'L');
      b.r('dupReturn', B, 'dupFind', B, 'R');
      for (const a of d) b.r('dupRestore', marks[a], 'dupRestore', a, 'L');
      b.r('dupRestore', B, 'workEnd', B, 'R');
    } else b.same('start', d + '*', 'workEnd', 'R');

    b.same('workEnd', d + '*', 'workEnd', 'R');
    b.r('workEnd', B, 'initZero', '#', 'R');
    b.r('initZero', B, 'initDollar', '0', 'R');
    b.r('initDollar', B, 'reserveHome', '$', 'L');
    b.same('reserveHome', all, 'reserveHome', 'L');
    b.r('reserveHome', B, 'reserveFind', B, 'R');
    b.same('reserveFind', marked, 'reserveFind', 'R');
    b.r('reserveFind', '*', 'reserveFind', '*', 'R');
    for (const a of d) b.r('reserveFind', a, 'reserveCarry', marks[a], 'R');
    b.same('reserveCarry', d + marked + '*#', 'reserveCarry', 'R');
    b.r('reserveCarry', '$', 'reserveNewDollar', '0', 'R');
    b.r('reserveNewDollar', B, 'reserveReturn', '$', 'L');
    b.same('reserveReturn', all, 'reserveReturn', 'L');
    b.r('reserveReturn', B, 'reserveFind', B, 'R');
    b.r('reserveFind', '#', 'reserveRestore', '#', 'L');
    b.r('reserveRestore', '*', 'reserveRestore', '*', 'L');
    for (const a of d) b.r('reserveRestore', marks[a], 'reserveRestore', a, 'L');
    b.r('reserveRestore', B, 'outerToHash', B, 'R');
    b.same('coreHome', all, 'coreHome', 'L');
    b.r('coreHome', B, 'outerToHash', B, 'R');
    b.same('outerToHash', d + marked + '*$', 'outerToHash', 'R');
    b.r('outerToHash', '#', 'decB', '#', 'L');
    b.r('decB', '0', 'decB', last, 'L');
    for (let i = 1; i < base; i++) b.r('decB', String(i), 'copyHome', String(i - 1), 'L');
    b.r('decB', '*', 'finalClearB', '*', 'R');

    b.same('copyHome', all, 'copyHome', 'L');
    b.r('copyHome', B, 'copyFind', B, 'R');
    b.same('copyFind', marked, 'copyFind', 'R');
    for (const a of d) {
      b.r('copyFind', a, 'copyCarry' + a, marks[a], 'R');
      b.same('copyCarry' + a, all, 'copyCarry' + a, 'R');
      b.r('copyCarry' + a, B, 'copyReturn', a, 'L');
    }
    b.r('copyFind', '*', 'copyRestore', '*', 'L');
    b.same('copyReturn', all, 'copyReturn', 'L');
    b.r('copyReturn', B, 'copyFind', B, 'R');
    for (const a of d) b.r('copyRestore', marks[a], 'copyRestore', a, 'L');
    b.r('copyRestore', B, 'cFindEnd', B, 'R');

    b.same('cFindEnd', all, 'cFindEnd', 'R');
    b.r('cFindEnd', B, 'decC', B, 'L');
    b.r('decC', '0', 'decC', last, 'L');
    for (let i = 1; i < base; i++) b.r('decC', String(i), 'incFindDollar', String(i - 1), 'L');
    b.r('decC', '$', 'clearC', '$', 'R');
    b.same('incFindDollar', d, 'incFindDollar', 'L');
    b.r('incFindDollar', '$', 'incR', '$', 'L');
    b.r('incR', last, 'incR', '0', 'L');
    for (let i = 0; i < base - 1; i++) b.r('incR', String(i), 'cReturnHome', String(i + 1), 'L');
    b.same('cReturnHome', all, 'cReturnHome', 'L');
    b.r('cReturnHome', B, 'cFindEnd', B, 'R');
    for (const a of d) b.r('clearC', a, 'clearC', B, 'R');
    b.r('clearC', B, 'afterClearC', B, 'L');
    b.r('afterClearC', B, 'afterClearC', B, 'L');
    b.same('afterClearC', all, 'coreHome', 'L');

    for (const a of d) b.r('finalClearB', a, 'finalClearB', B, 'R');
    b.r('finalClearB', '#', 'finalFindDollar', '#', 'R');
    b.same('finalFindDollar', d, 'finalFindDollar', 'R');
    b.r('finalFindDollar', '$', 'finalBackHash', B, 'L');
    b.same('finalBackHash', d, 'finalBackHash', 'L');
    b.r('finalBackHash', '#', 'finalSkipB', B, 'L');
    b.r('finalSkipB', B, 'finalSkipB', B, 'L');
    b.r('finalSkipB', '*', 'finalClearA', B, 'L');
    for (const a of d) b.r('finalClearA', a, 'finalClearA', B, 'L');
    b.r('finalClearA', B, 'stripR', B, 'R');
    b.r('stripR', B, 'stripR', B, 'R');
    b.r('stripR', '0', 'stripRCheck', '0', 'R');
    for (let i = 1; i < base; i++) b.r('stripR', String(i), 'HALT', String(i), 'S');
    b.same('stripRCheck', d, 'stripRErase', 'L');
    b.r('stripRCheck', B, 'HALT', B, 'S');
    b.r('stripRErase', '0', 'stripR', B, 'R');
    return b.finish();
  }

  return {Builder,constantMachine,reverseMachine,sortMachine,unaryGroupMachine,compareMachine,twoNumberMachine,multiplyMachine,digits,valueOf,inBase};
})();

