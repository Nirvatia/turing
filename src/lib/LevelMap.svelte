<script lang="ts">
  import { CHAPTERS } from './levels';
  import type { Level, ProgressState } from './types';
  export let current: number;
  export let progress: ProgressState;
  export let onSelect: (index: number) => void;
  export let onClose: () => void;
  export let onFree: (value: boolean) => void;
  export let onExport: () => void;
  export let onImport: (file: File) => void;
  let query = '', filter = 'all';
  $: doneCount = Object.keys(progress.done).length;
  function matches(level: Level) {
    const done = !!progress.done[level.id];
    const open = progress.freeMode || done || level.index === 1 || level.index === current + 1;
    const text = `${level.index} ${level.title} ${level.part}`.toLowerCase();
    if (query && !text.includes(query.toLowerCase())) return false;
    if (filter === 'done') return done;
    if (filter === 'open') return open && !done;
    return true;
  }
</script>

<button class="backdrop" aria-label="Закрыть карту" on:click={onClose}></button>
<div class="drawer" aria-label="Выбор уровня" role="dialog" aria-modal="true">
  <div class="drawer-head"><b>Задания мастерской</b><button class="btn sm subtle" on:click={onClose}>Закрыть</button></div>
  <div class="drawer-tools">
    <input class="drawer-search" bind:value={query} placeholder="Номер или название…" aria-label="Поиск уровня" />
    <select class="drawer-filter" bind:value={filter} aria-label="Фильтр уровней"><option value="all">Все</option><option value="open">Доступные</option><option value="done">Пройденные</option></select>
  </div>
  <div class="drawer-list">
    {#each CHAPTERS as chapter}
      {@const visible = chapter.levels.filter(matches)}
      {#if visible.length}
        <div class="chapter-head"><span>{String(chapter.number).padStart(2, '0')}</span><b>{chapter.name}</b><small>{chapter.levels.filter(l => progress.done[l.id]).length}/10</small></div>
        <div class="map-grid">
          {#each visible as level}
            {@const done = !!progress.done[level.id]}
            {@const open = progress.freeMode || done || level.index === 1 || level.index === current + 1}
            <button class="map-level" class:done class:current={level.index === current} class:next={!done && open && level.index !== current} class:locked={!open} on:click={() => onSelect(level.index)} title={level.title}>
              {String(level.index).padStart(3, '0')}<small>{done ? 'ПРОЙДЕН' : level.index === current ? 'СЕЙЧАС' : open ? 'ДОСТУПЕН' : 'ЗАКРЫТ'}</small>
            </button>
          {/each}
        </div>
      {/if}
    {/each}
  </div>
  <div class="drawer-footer">
    <label class="free-toggle"><input type="checkbox" checked={progress.freeMode} on:change={e => onFree(e.currentTarget.checked)} />Свободный режим</label>
    <button class="btn sm subtle" on:click={onExport}>Экспорт</button>
    <label class="btn sm subtle" for="progress-import">Импорт</label><input id="progress-import" type="file" accept="application/json" hidden on:change={e => { const file = e.currentTarget.files?.[0]; if (file) onImport(file); e.currentTarget.value = ''; }} />
  </div>
</div>
