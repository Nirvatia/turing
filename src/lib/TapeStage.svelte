<script lang="ts">
  import { bounds, getCell, sym } from './engine';
  import type { Simulation } from './types';
  export let sim: Simulation;
  export let mood = '';
  let previousSteps = 0, changedPos = -1;
  let scroller: HTMLDivElement;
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
  $: viewKey = `${sim.steps}:${sim.pos}:${range.lo}:${range.hi}`;
  $: if (scroller && viewKey) {
    requestAnimationFrame(() => {
      const head = scroller.querySelector<HTMLElement>('.tape-cell.head');
      if (head) {
        const headRect = head.getBoundingClientRect();
        const scrollRect = scroller.getBoundingClientRect();
        scroller.scrollLeft += headRect.left - scrollRect.left - (scroller.clientWidth - headRect.width) / 2;
      }
    });
  }
  $: robotLabel = mood === 'happy' ? 'работа завершена' : mood === 'thinking' ? 'нужна проверка' : mood === 'sleepy' ? 'ожидает действия' : sim.status === 'run' && sim.steps > 0 ? 'выполняет программу' : 'ожидает команду';
</script>

<div class="tape-stage">
  <div class="tape-machine-line"><span>Исполнитель <b>T-1</b></span><span>Ленту можно прокручивать</span></div>
  <figure class="machine-robot" class:thinking={mood === 'thinking'} class:happy={mood === 'happy'} class:sleepy={mood === 'sleepy'}>
    <svg viewBox="0 0 88 88" role="img" aria-label={`Робот: ${robotLabel}`}>
      <g fill="none" stroke="currentColor" stroke-width="1.6">
        <rect x="22" y="24" width="44" height="34"/>
        <path d="M44 24V14M39 14h10M30 58v12M58 58v12M22 37H14v18M66 37h8v18M29 70h-8M67 70h-8"/>
        <circle class="robot-eye" cx="34" cy="39" r="2" fill="currentColor"/>
        <circle class="robot-eye" cx="54" cy="39" r="2" fill="currentColor"/>
        <path class="robot-mouth" d="M37 49h14"/>
      </g>
    </svg>
    <figcaption>{robotLabel}</figcaption>
  </figure>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tape-scroll" bind:this={scroller} tabindex="0" role="region" aria-label="Лента машины, доступна горизонтальная прокрутка">
    <div class="tape" class:thinking={mood === 'thinking'} class:happy={mood === 'happy'} class:sleepy={mood === 'sleepy'} data-direction={sim.lastMove}>
      {#each cells as position}
        {@const value = getCell(sim.tape, position)}
        <div class="tape-cell" class:blank={value === '_'} class:head={position === sim.pos} class:changed={position === changedPos}>
          {#if position === sim.pos}<span class="qhead">{sim.q}</span>{/if}
          {sym(value)}
        </div>
      {/each}
    </div>
  </div>
</div>
