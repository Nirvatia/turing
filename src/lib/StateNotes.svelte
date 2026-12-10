<script lang="ts">
  import { onMount } from 'svelte';

  export let machine: string;
  export let states: string[];
  export let current: string;
  export let onNote: (state: string, value: string) => void;
  let notes = new Map<string, string>();
  let saved = true;
  $: key = `turing-notebook.notes.${machine}`;

  onMount(() => {
    try {
      const restored = Object.entries(JSON.parse(localStorage.getItem(key) ?? '{}'));
      notes = new Map(restored.filter((pair): pair is [string, string] => typeof pair[1] === 'string'));
      for (const [state, value] of notes) onNote(state, value);
    } catch { saved = false; }
  });

  function write(state: string, value: string) {
    notes = new Map(notes).set(state, value);
    onNote(state, value);
    try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(notes))); saved = true; }
    catch { saved = false; }
  }
</script>

<section class="memos" aria-labelledby="memoTitle">
  <div>
    <h2 id="memoTitle">Заметки к состояниям</h2>
    <p class="memo-status" role="status">{saved ? 'Сохраняются в этом браузере' : 'Записи пока доступны только на этой странице'}</p>
  </div>
  <div class="memo-lines">
    {#each [...states, 'q0'] as state (state)}
      <div class="memo-row" class:current-state={state === current}>
        <label for={`memo-${state}`}>{state}</label>
        <textarea rows="1" id={`memo-${state}`} aria-label={`Заметка о состоянии ${state}`} value={notes.get(state) ?? ''} on:input={e => write(state, e.currentTarget.value)}></textarea>
      </div>
    {/each}
  </div>
</section>
