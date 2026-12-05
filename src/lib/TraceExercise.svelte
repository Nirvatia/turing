<script lang="ts">
  import { cfgKey, cfgText, parseCfg, snapshots, sym } from './engine';
  import type { Level, Snapshot } from './types';
  export let level: Level;
  export let onSnapshot: (snapshot: Snapshot, index: number) => void;
  export let onComplete: () => void;
  let lastId = '', snaps: Snapshot[] = [], current = 0, wrong = 0, input = '', feedback = '';
  $: if (level.id !== lastId) resetTrace();
  function resetTrace() {
    lastId = level.id; snaps = snapshots(level.rules ?? [], level.input ?? ''); current = 0; wrong = 0; feedback = '';
    input = cfgText(snaps[0]!.t, snaps[0]!.pos, snaps[0]!.q);
    onSnapshot(snaps[0]!, 0);
  }
  function check() {
    const parsed = parseCfg(input, level.alphabet), next = snaps[current + 1];
    if (!next) return;
    if (parsed.err) { feedback = parsed.err; return; }
    if ('key' in parsed && parsed.key === cfgKey(next.t, next.pos, next.q)) {
      current++; wrong = 0; feedback = 'Верно. Конфигурация совпадает со следующим переходом.';
      const snap = snaps[current]!;
      input = cfgText(snap.t, snap.pos, snap.q); onSnapshot(snap, current);
      if (current === snaps.length - 1) onComplete();
    } else {
      wrong++; feedback = 'Пока не совпадает. Измените записанный символ, состояние и позицию головки.';
    }
  }
  function accept() {
    current++; wrong = 0; feedback = '';
    const snap = snaps[current]!; input = cfgText(snap.t, snap.pos, snap.q); onSnapshot(snap, current);
    if (current === snaps.length - 1) onComplete();
  }
  function insert(text: string) {
    const field = document.getElementById('trace-config') as HTMLInputElement;
    const start = field.selectionStart ?? input.length, end = field.selectionEnd ?? start;
    input = input.slice(0, start) + text + input.slice(end);
    requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + text.length, start + text.length); });
  }
</script>

<p class="check-intro">Предыдущая конфигурация уже подставлена. Измените её в соответствии с подсвеченной командой.</p>
<div class="trace-list">
  {#each snaps.slice(0, current + 1) as snap, i}
    <div class="trace-line" class:active={i === current}><span>{String(i).padStart(3, '0')}</span><span>{cfgText(snap.t, snap.pos, snap.q)}</span></div>
  {/each}
</div>
{#if current < snaps.length - 1}
  <div style="margin-top:12px">
    <label class="mono" for="trace-config" style="display:block;font-size:12px;margin-bottom:5px">Следующая конфигурация · шаг {current + 1} из {snaps.length - 1}</label>
    <input class="trace-input" id="trace-config" bind:value={input} on:keydown={e => { if (e.key === 'Enter') check(); }} autocomplete="off" spellcheck="false" />
    <div class="trace-palette">
      {#each [...level.alphabet] as a}<button on:click={() => insert(sym(a))}>{sym(a)}</button>{/each}
      {#each [...level.states, 'q0'] as q}<button on:click={() => insert(q)}>{q}</button>{/each}
    </div>
    <button class="btn primary" on:click={check}>Проверить шаг</button>
    {#if wrong >= 2}<button class="btn subtle" on:click={accept}>Показать правильную и продолжить</button>{/if}
  </div>
{/if}
{#if feedback}<div class="feedback" class:ok={feedback.startsWith('Верно')} class:bad={!feedback.startsWith('Верно')}>{feedback}</div>{/if}
{#if wrong >= 2}<div class="feedback">Правильная запись: <code>{cfgText(snaps[current + 1]!.t, snaps[current + 1]!.pos, snaps[current + 1]!.q)}</code></div>{/if}
