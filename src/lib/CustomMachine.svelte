<script lang="ts">
  import { onMount } from 'svelte';
  import { BLANK, contentOf, cfgText, createSim, duplicates, stepSim, sym, undoSim } from './engine';
  import type { Level, Rule, Simulation } from './types';
  import RuleEditor from './RuleEditor.svelte';
  import TapeStage from './TapeStage.svelte';
  import StateNotes from './StateNotes.svelte';
  import { PLAYBACK_SPEEDS, playbackDelay } from './playback';

  export let onToast: (text: string) => void = () => {};
  const KEY = 'turing-custom-machine-v1';
  const defaultRules = (): Rule[] => [
    ['q1', '0', 'q1', '0', 'R'], ['q1', '1', 'q1', '1', 'R'], ['q1', BLANK, 'q2', BLANK, 'L'],
    ['q2', '1', 'q2', '0', 'L'], ['q2', '0', 'q0', '1', 'S'], ['q2', BLANK, 'q0', '1', 'S']
  ];
  const makeStates = (count: number) => Array.from({ length: count }, (_, i) => `q${i + 1}`);
  const makeLevel = (alphabet: string, states: string[]): Level => ({
    id: 'custom-machine', index: 0, chapter: 0, part: 'Своя машина', section: 'library', kind: 'build',
    title: 'Своя машина', goal: '', theory: '', idea: '', plan: [], alphabet: BLANK + alphabet,
    states, tests: [], solution: [], hints: []
  });
  const normalizeAlphabet = (value: string) => [...new Set([...value.replace(/\s+/g, '')].filter(c => !['_', 'λ', 'Λ'].includes(c)))].join('');
  const cloneRules = (value: Rule[]) => value.map(rule => rule.slice() as Rule);
  const tapeText = (state: Simulation) => [...contentOf(state.tape)].map(sym).join('');
  const formatSteps = (count: number) => {
    const lastTwo = count % 100, last = count % 10;
    const word = lastTwo >= 11 && lastTwo <= 14 ? 'шагов' : last === 1 ? 'шаг' : last >= 2 && last <= 4 ? 'шага' : 'шагов';
    return `${count} ${word}`;
  };

  let alphabet = '01', alphabetInput = '01', stateInput = 2, states = makeStates(2);
  let word = '101', wordInput = '101', rules = defaultRules();
  let editor: 'matrix' | 'list' | 'code' = 'list';
  let sim: Simulation = createSim(rules, word, 50000);
  let speed = 1, timer: ReturnType<typeof setTimeout> | null = null, machineMood = '';
  let configMessage = '', configError = false, inputMessage = '', pendingSettings = '';
  let notes = new Map<string, string>();
  let journal: HTMLDialogElement;
  $: level = makeLevel(alphabet, states);
  $: readout = machineReadout(sim);
  $: output = tapeText(sim);

  function stop() { if (timer) clearTimeout(timer); timer = null; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ alphabet, states: stateInput, word, rules, editor })); }
    catch { onToast('Не удалось сохранить машину в браузере.'); }
  }
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (!data || typeof data !== 'object') return;
      const nextAlphabet = normalizeAlphabet(String(data.alphabet ?? '01'));
      const count = Math.max(1, Math.min(20, Number(data.states) || 2));
      if (nextAlphabet && [...nextAlphabet].length <= 12) { alphabet = nextAlphabet; alphabetInput = nextAlphabet; }
      stateInput = count; states = makeStates(count);
      const nextLevel = makeLevel(alphabet, states);
      if (Array.isArray(data.rules)) {
        rules = data.rules.filter((rule: unknown): rule is Rule => Array.isArray(rule) && rule.length === 5 &&
          nextLevel.states.includes(rule[0]) && nextLevel.alphabet.includes(rule[1]) &&
          (rule[2] === 'q0' || nextLevel.states.includes(rule[2])) && nextLevel.alphabet.includes(rule[3]) &&
          ['L', 'R', 'S'].includes(rule[4])).map((rule: Rule) => rule.slice() as Rule);
      }
      const candidate = typeof data.word === 'string' ? data.word : '101';
      if ([...candidate].length <= 80 && [...candidate].every(c => alphabet.includes(c))) word = candidate;
      wordInput = word;
      if (['matrix', 'list', 'code'].includes(data.editor)) editor = data.editor;
    } catch { onToast('Сохранённую машину не удалось прочитать. Загружена начальная.'); }
  }
  function reset() {
    stop(); sim = createSim(rules, word, 50000); machineMood = '';
  }
  function applyConfig() {
    const normalizedAlphabet = normalizeAlphabet(alphabetInput), count = Number(stateInput);
    if (!normalizedAlphabet || [...normalizedAlphabet].length > 12) {
      configMessage = 'Укажите от 1 до 12 символов алфавита. Пробелы и λ добавлять не нужно.'; configError = true; return;
    }
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      configMessage = 'Количество состояний должно быть целым числом от 1 до 20.'; configError = true; return;
    }
    const nextStates = makeStates(count), nextAlphabet = BLANK + normalizedAlphabet;
    const compatible = rules.filter(rule => nextStates.includes(rule[0]) && nextAlphabet.includes(rule[1]) &&
      (rule[2] === 'q0' || nextStates.includes(rule[2])) && nextAlphabet.includes(rule[3]));
    const removed = rules.length - compatible.length, key = `${normalizedAlphabet}:${count}`;
    if (removed && pendingSettings !== key) {
      pendingSettings = key; configError = true;
      configMessage = `С новыми настройками несовместимы ${removed} команд(ы). Нажмите «Применить» ещё раз, чтобы удалить их.`; return;
    }
    pendingSettings = ''; alphabet = normalizedAlphabet; alphabetInput = normalizedAlphabet; stateInput = count; states = nextStates; rules = compatible;
    const inputReset = ![...word].every(c => alphabet.includes(c));
    if (inputReset) { word = ''; wordInput = ''; }
    configError = false;
    configMessage = `Настройки применены.${removed ? ` Удалено несовместимых команд: ${removed}.` : ''}${inputReset ? ' Вход очищен: он содержал символы вне нового алфавита.' : ''}`;
    reset(); save();
  }
  function loadWord() {
    const candidate = wordInput.trim();
    if ([...candidate].length > 80 || [...candidate].some(c => !alphabet.includes(c))) {
      inputMessage = `Вход: до 80 символов из алфавита «${alphabet}». Пустой вход допустим.`; return;
    }
    stop(); word = candidate; wordInput = candidate; inputMessage = candidate ? 'Вход загружен.' : 'Загружен пустой вход λ.';
    reset(); save();
  }
  function changeRules(next: Rule[]) { stop(); rules = cloneRules(next); reset(); save(); }
  function setEditor(next: 'matrix' | 'list' | 'code') { editor = next; save(); }
  function doStep() {
    if (['done', 'hang', 'loop'].includes(sim.status)) return false;
    if (duplicates(rules).length) { onToast('Удалите повторяющиеся условия перед запуском.'); stop(); return false; }
    stepSim(sim); sim = sim;
    machineMood = sim.status === 'hang' || sim.status === 'loop' ? 'thinking' : sim.status === 'done' ? 'happy' : '';
    if (sim.status !== 'run') stop();
    return sim.status === 'run';
  }
  function run() {
    if (timer) { stop(); return; }
    if (['done', 'hang', 'loop'].includes(sim.status)) { onToast('Сбросьте машину перед новым запуском.'); return; }
    tick();
  }
  function tick() {
    const burst = speed === -1 ? 400 : 1;
    let alive = true;
    for (let i = 0; i < burst && alive; i++) alive = doStep();
    if (alive) timer = setTimeout(tick, playbackDelay(speed));
    else stop();
  }
  function changeSpeed(event: Event & { currentTarget: HTMLSelectElement }) {
    speed = Number(event.currentTarget.value);
    if (!timer) return;
    clearTimeout(timer);
    timer = setTimeout(tick, playbackDelay(speed));
  }
  function undo() { if (undoSim(sim)) { sim = sim; machineMood = ''; } }
  function machineReadout(state: Simulation) {
    if (state.status === 'idle') return `Начало: q1 на первой клетке. Вход: ${word || 'λ'}.`;
    if (state.status === 'hang' && state.missing) return `Нет команды для ${state.missing[0]}, ${sym(state.missing[1])}. Добавьте переход или измените программу.`;
    if (state.status === 'loop') return state.loopReason === 'repeat' ? 'Конфигурация повторилась: обнаружен бесконечный цикл.' : 'Достигнут предел 50 000 шагов. Машина остановлена.';
    if (state.status === 'done') return `Остановка в q0 за ${formatSteps(state.steps)}. Результат: ${tapeText(state) || 'λ'}.`;
    const rule = rules[state.lastRule];
    return rule ? `Шаг ${state.steps}: ${rule[0]}, ${sym(rule[1])} → ${rule[2]}, ${sym(rule[3])}, ${rule[4]}` : `Шаг ${state.steps}`;
  }
  async function copyLog() {
    try {
      await navigator.clipboard.writeText(sim.hist.map(snapshot => cfgText(snapshot.t, snapshot.pos, snapshot.q)).join(' ⊢\n'));
      onToast('Журнал конфигураций скопирован.');
    } catch { onToast('Не удалось получить доступ к буферу обмена.'); }
  }
  function keyboard(event: KeyboardEvent) {
    if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
    if (event.key === 'Escape') { stop(); return; }
    if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); run(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input,textarea,select,button')) return;
    if (event.code === 'Space') { event.preventDefault(); if (event.shiftKey) { stop(); undo(); } else doStep(); }
    if (event.code === 'KeyR') { event.preventDefault(); reset(); }
  }
  onMount(() => {
    load(); reset();
    document.addEventListener('keydown', keyboard);
    return () => { stop(); document.removeEventListener('keydown', keyboard); };
  });
</script>

<section class="task-hero">
    <div>
      <h1 id="task-title" tabindex="-1">Своя машина</h1>
      <p class="task-goal">Задайте алфавит, вход и команды. Старт в q1 на первой клетке, остановка в q0.</p>
      <details class="theory-details"><summary>Формат команд ↓</summary><div class="theory-body"><p>Команда читается так: <code>q1, 1 → q2, 0, L</code>. Если в q1 прочитана 1, записать 0, перейти в q2 и сдвинуться влево. R — вправо, S — остаться.</p></div></details>
    </div>
    <div class="custom-setup">
      <form class="sandbox-form" on:submit|preventDefault={applyConfig}>
        <div class="sandbox-fields">
          <label class="sandbox-field"><span>Алфавит</span><input class="sandbox-input" bind:value={alphabetInput} aria-label="Символы алфавита" maxlength="24" spellcheck="false" autocomplete="off" /></label>
          <label class="sandbox-field"><span>Состояний</span><input class="sandbox-input" bind:value={stateInput} type="number" min="1" max="20" step="1" aria-label="Количество состояний" /></label>
        </div>
        <button class="btn sm subtle sandbox-apply" type="submit">Применить настройки</button>
      </form>
      <form class="sandbox-form" on:submit|preventDefault={loadWord}>
        <label class="sandbox-field" for="sandbox-word"><span>Входное слово</span></label>
        <div class="custom-loader"><input id="sandbox-word" bind:value={wordInput} placeholder="Пустой вход — λ" autocomplete="off" spellcheck="false" /><button type="submit">Загрузить</button></div>
      </form>
      {#if configMessage}<p class="sandbox-message" class:sandbox-error={configError} role="status">{configMessage}</p>{/if}
      {#if inputMessage}<p class="sandbox-message" role="status">{inputMessage}</p>{/if}
    </div>
</section>

<div class="notebook-workspace">
{#snippet tapePanel()}
<section class="notebook-machine" aria-label="Лента своей машины">
  <div class="notebook-machine-title"><h2>Лента машины</h2><code>{word || 'λ'}</code></div>
  <TapeStage {sim} mood={machineMood} note={notes.get(sim.q) ?? ''} />
  <div class="notebook-transport">
    <div class="t-controls">
      <button class="btn subtle" on:click={undo} disabled={!sim.undo.length || !!timer}>↶ Назад</button>
      <button class="btn primary" on:click={doStep} disabled={!!timer || ['done', 'hang', 'loop'].includes(sim.status)}>Шаг</button>
      <button class="btn subtle" on:click={run} disabled={!timer && ['done', 'hang', 'loop'].includes(sim.status)}>{timer ? 'Пауза' : 'Пуск'}</button>
      <button class="btn subtle" on:click={reset}>Сброс</button>
      <select aria-label="Скорость исполнения" value={speed} on:change={changeSpeed}>
        {#each PLAYBACK_SPEEDS as mode}<option value={mode.value}>{mode.label}</option>{/each}
      </select>
    </div>
    <div class="t-readout" role="status"><button class="journal-link" on:click={() => journal.showModal()} aria-haspopup="dialog">Шаг {sim.steps}</button><span class="readout-msg">{readout}</span></div>
  </div>
</section>
{/snippet}

<section class="notebook-work">
  <div class="notebook-program">
    <div class="notebook-subhead"><h2>Таблица команд</h2><div class="u-tabs" role="group" aria-label="Вид редактора">{#each ['matrix', 'list', 'code'] as mode}<button class="u-tab" aria-pressed={editor === mode} on:click={() => setEditor(mode as 'matrix' | 'list' | 'code')}>{mode === 'matrix' ? 'Матрица' : mode === 'list' ? 'Список' : 'Текст'}</button>{/each}</div></div>
    {#key `${alphabet}:${states.length}`}<RuleEditor {level} {rules} activeRule={sim.lastRule} view={editor} onChange={changeRules} onView={setEditor} onHint={() => {}} onAssist={() => {}} />{/key}
  </div>
  <div class="notebook-check">
    <div class="notebook-subhead"><h2>Содержимое ленты</h2></div>
    <div class="sandbox-output">{output || 'λ'}</div>
  </div>
</section>
{@render tapePanel()}
</div>
<StateNotes machine="custom-machine" {states} current={sim.q} onNote={(state, value) => notes = new Map(notes).set(state, value)} />
<dialog class="notebook-dialog" bind:this={journal} aria-labelledby="customJournalTitle">
  <div class="notebook-subhead"><h2 id="customJournalTitle">Журнал конфигураций</h2><button class="btn subtle" aria-label="Закрыть" on:click={() => journal.close()}>×</button></div>
  <div class="trace-list">{#each sim.hist as snapshot, i}<div class="trace-line"><span>{i}</span><span>{cfgText(snapshot.t, snapshot.pos, snapshot.q)}</span></div>{/each}</div>
  <button class="btn sm" on:click={copyLog}>Копировать журнал</button>
</dialog>
