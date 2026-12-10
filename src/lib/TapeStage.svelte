<script lang="ts">
  import { getCell, sym } from './engine';
  import type { Simulation } from './types';

  export let sim: Simulation;
  export let mood = '';
  export let note = '';

  $: cells = Array.from({ length: 31 }, (_, i) => sim.pos + i - 15);
  $: lastRule = sim.rules[sim.lastRule];
  $: written = lastRule ? sim.pos - (lastRule[4] === 'R' ? 1 : lastRule[4] === 'L' ? -1 : 0) : null;
</script>

<div class="annotated-stage">
  <div class="notebook-tape" role="img" aria-label={`Лента. Состояние ${sim.q}, позиция ${sim.pos}, под головкой ${sym(getCell(sim.tape, sim.pos))}.`} data-mood={mood}>
    <div class="notebook-cells" aria-hidden="true">
      {#each cells as position (position)}
        {@const value = getCell(sim.tape, position)}
        <div class="notebook-cell" class:blank={value === '_'} class:active={position === sim.pos} class:written={position === written}>
          {sym(value)}<small>{position}</small>
        </div>
      {/each}
    </div>
    <div class="notebook-head" aria-hidden="true"><i></i><span>{sim.q}</span></div>
  </div>
  {#if note}<button class="head-note" title={note} on:click={() => document.getElementById(`memo-${sim.q}`)?.focus()}>{note}</button>{/if}
</div>
