<script lang="ts">
  import { BLANK, duplicates, parseRules, rulesToText, sym } from './engine';
  import type { Level, Move, Rule } from './types';

  export let level: Level;
  export let rules: Rule[];
  export let activeRule = -1;
  export let view: 'matrix' | 'list' | 'code';
  export let onChange: (rules: Rule[]) => void;
  export let onView: (view: 'matrix' | 'list' | 'code') => void;
  export let onHint: () => void;
  export let onAssist: () => void;

  let selected = { q: 'q1', a: '0' };
  let lastId = '', hintN = 0, confirmClear = false, confirmSolution = false;
  let code = '', codeErrors: string[] = [];
  $: readonly = level.kind !== 'build';
  $: symbols = [...level.alphabet];
  $: stateOptions = [...level.states, 'q0'];
  $: duplicateKeys = duplicates(rules);
  $: selectedIndex = rules.findIndex(r => r[0] === selected.q && r[1] === selected.a);
  $: selectedRule = rules[selectedIndex] ?? [selected.q, selected.a, selected.q, selected.a, 'R'] as Rule;
  $: if (level.id !== lastId) {
    lastId = level.id; hintN = 0; confirmClear = false; confirmSolution = false;
    selected = { q: level.states[0] ?? 'q1', a: symbols[1] ?? symbols[0] ?? BLANK };
    code = rulesToText(rules); codeErrors = [];
  }

  function option(value: string, current: string, label = value) {
    return `<option value="${value}"${value === current ? ' selected' : ''}>${label}</option>`;
  }
  function selectPair(q: string, a: string) { selected = { q, a }; }
  function changeSelected(key: 2 | 3 | 4, value: string) {
    const copy = rules.map(r => r.slice() as Rule);
    let index = copy.findIndex(r => r[0] === selected.q && r[1] === selected.a);
    if (index < 0) { copy.push([selected.q, selected.a, selected.q, selected.a, 'R']); index = copy.length - 1; }
    const rule = copy[index]; if (!rule) return;
    if (key === 4) rule[key] = value as Move; else rule[key] = value;
    onChange(copy);
  }
  function removeSelected() { onChange(rules.filter((_, i) => i !== selectedIndex)); }
  function changeRule(index: number, key: number, value: string) {
    const copy = rules.map(r => r.slice() as Rule), rule = copy[index]; if (!rule) return;
    rule[key] = value as never; onChange(copy);
  }
  function setView(next: 'matrix' | 'list' | 'code') {
    if (next === 'code') { code = rulesToText(rules); codeErrors = []; }
    onView(next);
  }
  function applyCode() {
    const parsed = parseRules(code, level); codeErrors = parsed.errors;
    if (!parsed.errors.length) { onChange(parsed.rules); onView('matrix'); }
  }
  async function copyRules() { await navigator.clipboard.writeText(rulesToText(rules)); }
</script>

{#if readonly}
  <div class="readonly-note">Это готовая программа. Читайте ячейки слева направо: новое состояние · записываемый символ · движение.</div>
{/if}

<div class="legend-strip" aria-label="Символы и состояния">
  <span class="legend-chip">Старт q1</span><span class="legend-chip">Стоп q0</span>
  {#each symbols as a}<span class="legend-chip">{sym(a)}</span>{/each}
</div>

{#if view === 'matrix'}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="matrix-scroll" tabindex="0" role="region" aria-label="Матрица команд, доступна прокрутка">
    <table class="mx">
      <thead><tr><th>q × a</th>{#each symbols as a}<th>{sym(a)}</th>{/each}</tr></thead>
      <tbody>
        {#each level.states as q}
          <tr>
            <th>{q}</th>
            {#each symbols as a}
              {@const index = rules.findIndex(r => r[0] === q && r[1] === a)}
              {@const r = rules[index]}
              <td>
                <button
                  class="mx-btn"
                  class:empty={!r}
                  class:fired={index === activeRule}
                  class:editing={!readonly && selected.q === q && selected.a === a}
                  aria-label={`${q}, ${sym(a)}${r ? `: ${r[2]}, ${sym(r[3])}, ${r[4]}` : ': пусто'}`}
                  on:click={() => selectPair(q, a)}
                  disabled={readonly}
                >
                  {#if r}
                    <span class:halt={r[2] === 'q0'}>{r[2]}</span><span>{sym(r[3])}</span><span>{r[4]}</span>
                  {:else}+{/if}
                </button>
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if !readonly}
    <div class="mx-popover">
      <span class="pop-title">{selected.q}, {sym(selected.a)}</span>
      <label>Новое <select value={selectedRule[2]} on:change={e => changeSelected(2, e.currentTarget.value)}>{#each stateOptions as q}{@html option(q, selectedRule[2])}{/each}</select></label>
      <label>Пишет <select value={selectedRule[3]} on:change={e => changeSelected(3, e.currentTarget.value)}>{#each symbols as a}{@html option(a, selectedRule[3], sym(a))}{/each}</select></label>
      <label>Ход <select value={selectedRule[4]} on:change={e => changeSelected(4, e.currentTarget.value)}>{#each ['L', 'R', 'S'] as m}{@html option(m, selectedRule[4])}{/each}</select></label>
      {#if selectedIndex >= 0}<button class="btn sm subtle" on:click={removeSelected}>Удалить</button>{/if}
    </div>
  {/if}
{:else if view === 'list'}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="rules-scroll" tabindex="0" role="region" aria-label="Список команд, доступна прокрутка">
  <table class="rlist">
    <thead><tr><th>#</th><th>Состояние</th><th>Читает</th><th></th><th>Новое</th><th>Пишет</th><th>Ход</th><th></th></tr></thead>
    <tbody>
      {#each rules as r, i}
        <tr class:fired={i === activeRule} class:dup={duplicateKeys.includes(`${r[0]}|${r[1]}`)}>
          <td>{i + 1}</td>
          <td><select value={r[0]} disabled={readonly} on:change={e => changeRule(i, 0, e.currentTarget.value)}>{#each level.states as q}<option value={q}>{q}</option>{/each}</select></td>
          <td><select value={r[1]} disabled={readonly} on:change={e => changeRule(i, 1, e.currentTarget.value)}>{#each symbols as a}<option value={a}>{sym(a)}</option>{/each}</select></td>
          <td>→</td>
          <td><select value={r[2]} disabled={readonly} on:change={e => changeRule(i, 2, e.currentTarget.value)}>{#each stateOptions as q}<option value={q}>{q}</option>{/each}</select></td>
          <td><select value={r[3]} disabled={readonly} on:change={e => changeRule(i, 3, e.currentTarget.value)}>{#each symbols as a}<option value={a}>{sym(a)}</option>{/each}</select></td>
          <td><select value={r[4]} disabled={readonly} on:change={e => changeRule(i, 4, e.currentTarget.value)}>{#each ['L', 'R', 'S'] as m}<option value={m}>{m}</option>{/each}</select></td>
          <td>{#if !readonly}<button class="del" aria-label={`Удалить команду ${i + 1}`} on:click={() => onChange(rules.filter((_, n) => n !== i))}>×</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  </div>
{:else}
  <textarea class="code-box" bind:value={code} aria-label="Программа текстом" spellcheck="false" readonly={readonly}></textarea>
  <p class="code-help">Одна строка: q1, 0 → q1, 1, R. Пустая клетка — λ или _. Состояния и символы проверяются при применении.</p>
  {#if codeErrors.length}<div class="code-err">{codeErrors.join('\n')}</div>{/if}
  {#if !readonly}<button class="btn primary sm" on:click={applyCode}>Применить программу</button>{/if}
{/if}

<div class="utility-strip">
  {#if !readonly}
    <button class="btn sm" on:click={() => onChange([...rules, ['q1', BLANK, 'q0', BLANK, 'S']])}>+ Команда</button>
    <button class="btn sm subtle" on:click={copyRules}>Копировать</button>
  {/if}
  {#if level.hints.length}
    <button class="btn sm subtle" disabled={hintN >= level.hints.length} on:click={() => { hintN++; onHint(); }}>Подсказка {hintN + 1}/{level.hints.length}</button>
  {/if}
  {#if !readonly && level.solution.length}
    <button class="btn sm subtle" on:click={() => {
      if (!confirmSolution) { confirmSolution = true; return; }
      onAssist(); onChange(level.solution.map(r => r.slice() as Rule)); confirmSolution = false;
    }}>{confirmSolution ? 'Подтвердить решение' : 'Показать решение'}</button>
    <button class="btn sm subtle danger-action" on:click={() => {
      if (!confirmClear) { confirmClear = true; return; }
      onChange([]); confirmClear = false;
    }}>{confirmClear ? 'Подтвердить очистку' : 'Очистить'}</button>
  {/if}
</div>
{#if hintN > 0}<ol class="hints-ol">{#each level.hints.slice(0, hintN) as hint}<li>{hint}</li>{/each}</ol>{/if}
