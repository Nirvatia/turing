<script lang="ts">
  import { bounds, getCell, sym } from './engine';
  import type { Simulation } from './types';
  export let sim: Simulation;
  export let mood = '';
  let previousSteps = 0, changedPos = -1;
  $: if (sim.steps !== previousSteps) {
    changedPos = sim.steps > previousSteps ? (sim.lastMove === 'L' ? sim.pos + 1 : sim.lastMove === 'R' ? sim.pos - 1 : sim.pos) : -1;
    previousSteps = sim.steps;
  }
  $: range = (() => {
    let [lo, hi] = bounds(sim.tape);
    if (lo === Infinity) lo = hi = sim.pos;
    lo = Math.min(lo, sim.pos) - 3; hi = Math.max(hi, sim.pos) + 3;
    return { lo, hi };
  })();
  $: cells = Array.from({ length: range.hi - range.lo + 1 }, (_, i) => range.lo + i);
</script>

<div class="tape-stage">
  <div class="tape-machine-line"><span>ИСПОЛНИТЕЛЬ <b>T-1</b> · ГОЛОВКА СЛЕДИТ ЗА ПЕРЕХОДОМ</span><span>ПЕРЕТАЩИТЬ ЛЕНТУ МОЖНО ПРОКРУТКОЙ</span></div>
  <div class="tape-scroll">
    <div class="tape" class:thinking={mood === 'thinking'} class:happy={mood === 'happy'} class:sleepy={mood === 'sleepy'} data-direction={sim.lastMove}>
      {#each cells as position}
        {@const value = getCell(sim.tape, position)}
        <div class="tape-cell" class:blank={value === '_'} class:head={position === sim.pos} class:changed={position === changedPos}>
          {#if position === sim.pos}
            <span class="qhead"><span class="mini-face"><i class="eye"></i><i class="eye"></i><i class="mouth"></i></span><span>{sim.q}</span></span>
          {/if}
          {sym(value)}
        </div>
      {/each}
    </div>
  </div>
</div>
