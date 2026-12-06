<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { LEVELS } from '$lib/levels';
  import { cfgText, createSim, diagnose, duplicates, LOOP, runWord, stepSim, sym, undoSim, verifyRules } from '$lib/engine';
  import type { Level, ProgressState, Rule, Simulation, Snapshot, TestResult } from '$lib/types';
  import RuleEditor from '$lib/RuleEditor.svelte';
  import TapeStage from '$lib/TapeStage.svelte';
  import LevelMap from '$lib/LevelMap.svelte';
  import Quiz from '$lib/Quiz.svelte';
  import TraceExercise from '$lib/TraceExercise.svelte';
  import CustomMachine from '$lib/CustomMachine.svelte';

  const KEY = 'turing-workshop-v1';
  const ranks = [[0, 'Стажёр'], [300, 'Оператор'], [700, 'Конструктор'], [1200, 'Инженер'], [2000, 'Исследователь'], [3500, 'Мастер ленты']] as const;
  const defaults = (): ProgressState => ({ done: {}, rules: {}, current: 1, xp: 0, streak: 0, bestStreak: 0, freeMode: false, theme: 'light', editor: 'matrix', assisted: {} });
  let progress = defaults();
  let level: Level = LEVELS[0]!;
  let rules: Rule[] = (level.start ?? []).map(r => r.slice() as Rule);
  let sim: Simulation = createSim(rules, level.tests[0]?.[0] ?? '');
  let inputIdx = 0, customWord = '', speed = 1, hintsUsed = 0, traceIndex = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let editor: 'matrix' | 'list' | 'code' = 'matrix', rightTab: 'check' | 'configs' = 'check';
  let results: TestResult[] = [], completed = false, mapOpen = false, refOpen = false;
  let workspace: 'course' | 'custom' = 'course';
  let toastText = '', machineMood = '', traceSnapshot: Snapshot | null = null, lastAction = Date.now();
  let lastXpGain = 0;
  $: doneCount = Object.keys(progress.done).length;
  $: rank = [...ranks].reverse().find(([min]) => progress.xp >= min)?.[1] ?? 'Стажёр';
  $: displaySim = traceSnapshot ? { ...sim, tape: traceSnapshot.t, pos: traceSnapshot.pos, q: traceSnapshot.q, steps: traceIndex, lastRule: traceSnapshot.rule, status: traceSnapshot.q === 'q0' ? 'done' : 'run' } as Simulation : sim;
  $: chapterStart = Math.floor((level.index - 1) / 10) * 10;
  $: chapterLevels = LEVELS.slice(chapterStart, chapterStart + 10);
  $: chapterDone = chapterLevels.filter(item => progress.done[item.id]).length;
  $: readout = machineReadout(displaySim);
  $: if (browser) document.body.style.overflow = mapOpen || refOpen ? 'hidden' : '';

  function cloneRules(value: Rule[]) { return value.map(r => r.slice() as Rule); }
  function currentWord() {
    if (inputIdx === -1) return customWord;
    if (level.kind === 'predict') return level.items?.[inputIdx] ?? level.items?.[0] ?? '';
    if (level.kind === 'trace') return level.input ?? '';
    return level.tests[inputIdx]?.[0] ?? level.tests[0]?.[0] ?? '';
  }
  function currentExpected() { return inputIdx === -1 || level.kind !== 'build' ? null : level.tests[inputIdx]?.[1] ?? null; }
  function saveProgress() {
    progress = progress;
    try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* работа продолжается и без storage */ }
  }
  function loadProgress() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (parsed && typeof parsed === 'object') progress = { ...defaults(), ...parsed, done: parsed.done ?? {}, rules: parsed.rules ?? {}, assisted: parsed.assisted ?? {} };
    } catch { progress = defaults(); }
    editor = progress.editor;
    applyTheme(progress.theme);
  }
  function applyTheme(theme: 'light' | 'dark') {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#090909' : '#ffffff');
  }
  function canOpen(index: number) {
    return progress.freeMode || index === 1 || !!progress.done[LEVELS[index - 1]?.id ?? ''] || !!progress.done[LEVELS[index - 2]?.id ?? ''];
  }
  function openLevel(index: number) {
    const target = LEVELS[index - 1];
    if (!target) return;
    if (!canOpen(index)) { showToast('Сначала завершите предыдущий уровень или включите свободный режим.'); return; }
    stopRun(); level = target; progress.current = index; inputIdx = 0; customWord = ''; results = []; hintsUsed = 0;
    completed = !!progress.done[level.id]; traceSnapshot = null; traceIndex = 0; machineMood = '';
    rules = cloneRules(progress.rules[level.id] ?? level.start ?? (level.kind === 'build' ? [] : level.rules ?? []));
    rightTab = 'check'; resetSim(); saveProgress(); mapOpen = false;
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function resetSim() {
    stopRun(); sim = createSim(rules, currentWord(), currentExpected() === LOOP ? 20000 : 1000000); results = []; machineMood = '';
    wakeHead();
  }
  function changeRules(next: Rule[]) {
    rules = next; progress.rules[level.id] = cloneRules(rules); saveProgress(); resetSim();
  }
  function stopRun() { if (timer) clearTimeout(timer); timer = null; }
  function setWorkspace(next: 'course' | 'custom') { stopRun(); mapOpen = false; workspace = next; }
  function wakeHead() { lastAction = Date.now(); if (machineMood === 'sleepy') machineMood = ''; }
  function doStep() {
    wakeHead();
    if (duplicates(rules).length) { showToast('Сначала удалите дублирующиеся условия.'); stopRun(); return false;
    }
    if (['done', 'hang', 'loop'].includes(sim.status)) resetSim();
    stepSim(sim); sim = sim;
    machineMood = sim.status === 'hang' || sim.status === 'loop' ? 'thinking' : sim.status === 'done' ? 'happy' : '';
    if (sim.status !== 'run') stopRun();
    return sim.status === 'run';
  }
  function run() {
    if (timer) { stopRun(); return; }
    wakeHead();
    const tick = () => {
      const burst = speed === -1 ? 400 : 1;
      let alive = true;
      for (let i = 0; i < burst && alive; i++) alive = doStep();
      sim = sim;
      if (alive) timer = setTimeout(tick, speed === -1 ? 10 : speed === 3 ? 45 : speed === 1 ? 150 : 500);
      else stopRun();
    };
    tick();
  }
  function undo() { if (undoSim(sim)) { sim = sim; machineMood = ''; wakeHead(); } }
  function selectInput(index: number) { inputIdx = index; customWord = ''; traceSnapshot = null; resetSim(); }
  function loadCustom() {
    const word = customWord.trim();
    const bad = [...word].filter(c => c === '_' || !level.alphabet.includes(c));
    if (!word || bad.length || word.length > 80) { showToast('Введите 1–80 символов из алфавита уровня, без λ.'); return; }
    inputIdx = -1; resetSim();
  }
  function verify() {
    stopRun(); results = verifyRules(rules, level); rightTab = 'check';
    if (results.every(r => r.ok)) markDone();
  }
  function markDone() {
    const first = !progress.done[level.id];
    completed = true;
    if (!first) return;
    progress.done[level.id] = true;
    const assisted = !!progress.assisted[level.id];
    lastXpGain = Math.max(25, 100 + (level.chapter - 1) * 15 - hintsUsed * 5 - (assisted ? 40 : 0));
    progress.xp += lastXpGain;
    progress.streak = assisted ? 0 : progress.streak + 1;
    progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
    saveProgress();
    showToast(`Уровень ${String(level.index).padStart(3, '0')} пройден · +${lastXpGain} XP`);
  }
  function setAssisted() { progress.assisted[level.id] = true; saveProgress(); }
  function showToast(text: string) {
    toastText = text;
    setTimeout(() => { if (toastText === text) toastText = ''; }, 3200);
  }
  function machineReadout(s: Simulation) {
    const expected = currentExpected();
    if (s.status === 'idle') return 'Начало: q1, первый символ. Можно сделать один шаг или запустить машину.';
    if (s.status === 'hang') return diagnose(s, expected, currentWord());
    if (s.status === 'loop') return diagnose(s, expected, currentWord());
    if (s.status === 'done') {
      const got = cfgText(s.tape, s.pos, s.q);
      if (expected == null) return `Остановка в q0 за ${s.steps} шагов. Конфигурация: ${got}`;
      const tip = diagnose(s, expected, currentWord());
      return tip || `Ответ совпадает за ${s.steps} шагов. Теперь можно проверить все входы.`;
    }
    const r = rules[s.lastRule];
    return r ? `Шаг ${s.steps}: ${r[0]}, ${sym(r[1])} → ${r[2]}, ${sym(r[3])}, ${r[4]}` : `Шаг ${s.steps}`;
  }
  function setEditor(next: 'matrix' | 'list' | 'code') { editor = next; progress.editor = next; saveProgress(); }
  function toggleTheme() {
    progress.theme = progress.theme === 'dark' ? 'light' : 'dark'; applyTheme(progress.theme); saveProgress();
  }
  function exportProgress() {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'turing-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importProgress(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object') throw new Error();
      progress = { ...defaults(), ...data, done: data.done ?? {}, rules: data.rules ?? {}, assisted: data.assisted ?? {} };
      editor = progress.editor; applyTheme(progress.theme); saveProgress(); openLevel(Math.min(100, Math.max(1, progress.current)));
      showToast('Прогресс импортирован.');
    } catch { showToast('Не удалось прочитать файл прогресса.'); }
  }
  function onTraceSnapshot(snapshot: Snapshot, index: number) { traceSnapshot = snapshot; traceIndex = index; }
  function keyboard(event: KeyboardEvent) {
    if (event.key === 'Escape') { mapOpen = false; refOpen = false; return; }
    if (workspace !== 'course') return;
    if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); if (level.kind === 'build') verify(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input,textarea,select,button')) return;
    if (event.code === 'Space' && level.kind !== 'trace') { event.preventDefault(); doStep(); }
    if (event.code === 'KeyR') { event.preventDefault(); resetSim(); }
  }
  onMount(() => {
    loadProgress(); openLevel(Math.min(100, Math.max(1, progress.current)));
    const pointer = () => wakeHead();
    const sleep = window.setInterval(() => {
      if (!timer && Date.now() - lastAction > 8000) machineMood = 'sleepy';
    }, 1000);
    document.addEventListener('pointerdown', pointer); document.addEventListener('keydown', keyboard);
    return () => { stopRun(); clearInterval(sleep); document.removeEventListener('pointerdown', pointer); document.removeEventListener('keydown', keyboard); };
  });
</script>

<div class="app-shell">
<header class="topbar">
  <div class="topbar-inner">
    <div class="top-left">
      <div class="brand-mark"><span class="head-glyph" aria-hidden="true">λ</span><div class="brand-copy"><strong>МАСТЕРСКАЯ ЛЕНТЫ</strong><span>100 УРОВНЕЙ · МАШИНА ТЬЮРИНГА</span></div></div>
      {#if workspace === 'course'}<button class="mission-trigger" on:click={() => mapOpen = true} aria-label="Открыть карту уровней"><span class="mono">УРОВЕНЬ {String(level.index).padStart(3, '0')}</span><span class="mission-label">/ 100</span><span class="chev">↗</span></button>{:else}<div class="mission-trigger mission-static"><span class="mono">СВОЯ МАШИНА</span><span class="mission-label">/ ЭКСПЕРИМЕНТ</span></div>{/if}
    </div>
    <div class="top-right">
      <div class="hud"><span class="hud-rank"><small>Ранг</small><b>{rank}</b></span><div class="hud-progress"><span><b>{progress.xp} XP</b><span>{doneCount}/100</span></span><div class="hud-track" role="progressbar" aria-label="Пройдено уровней" aria-valuemin="0" aria-valuemax="100" aria-valuenow={doneCount}><i style={`width:${doneCount}%`}></i></div></div></div>
      <button class="utility-btn" class:on={progress.theme === 'dark'} on:click={toggleTheme} aria-label={progress.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}>{progress.theme === 'dark' ? 'День' : 'Ночь'}</button>
      <button class="utility-btn" on:click={() => refOpen = true} aria-label="Справка">Справка</button>
    </div>
  </div>
</header>
<nav class="workspace-switch" aria-label="Режим работы">
  <button class:on={workspace === 'course'} aria-pressed={workspace === 'course'} on:click={() => setWorkspace('course')}>Учебные уровни</button>
  <button class:on={workspace === 'custom'} aria-pressed={workspace === 'custom'} on:click={() => setWorkspace('custom')}>Своя машина</button>
</nav>
{#if workspace === 'course'}
<nav class="level-rail" aria-label="Уровни текущей главы">
  <button class="chapter-label" on:click={() => mapOpen = true}><span>Глава {String(level.chapter).padStart(2, '0')}</span><b>{level.part}</b><span aria-hidden="true">↗</span></button>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="level-rail-scroll" tabindex="0" role="region" aria-label="Уровни главы, доступна горизонтальная прокрутка">
    {#each chapterLevels as item}
      <button class:done={progress.done[item.id]} class:locked={!canOpen(item.index)} class:current={item.index === level.index} aria-current={item.index === level.index ? 'step' : undefined} title={item.title} on:click={() => openLevel(item.index)}>{String(((item.index - 1) % 10) + 1).padStart(2, '0')}</button>
    {/each}
  </div>
  <span class="chapter-count">{chapterDone} / 10</span>
</nav>

<section class="band-brief">
  <div class="container brief-grid">
    <div class="section-marker"><span>01 / Задача</span><h2>Что нужно сделать</h2></div>
    <div class="brief-left">
      <div class="eyebrow-row"><span class="eyebrow">Уровень {String(level.index).padStart(3, '0')} / 100 · {level.part}</span><span class="mode-tag">{level.kind === 'build' ? 'Собрать машину' : level.kind === 'predict' ? 'Анализ' : 'Конфигурации'}</span></div>
      <h1>{level.title}</h1>
      <p class="goal-statement">{@html level.goal}</p>
      {#if level.warning}<div class="idea-block"><b>Важно</b>{level.warning}</div>{/if}
      <details class="theory-details">
        <summary>Идея и разбор ↓</summary>
        <div class="theory-body">
          {@html level.theory}
          <div class="idea-block"><b>Интуитивное описание</b>{level.idea}</div>
          <b class="mono" style="display:block;margin-top:12px;font-size:12px">ПЛАН АЛГОРИТМА</b>
          <ol class="plan-list">{#each level.plan as item}<li>{item}</li>{/each}</ol>
        </div>
      </details>
    </div>
    <div class="brief-right">
      <div class="specimens-head">Вход → ожидаемый ответ</div>
      <div class="specimens-list">
        {#each level.kind === 'build' ? level.tests : level.kind === 'predict' ? (level.items ?? []).map(w => [w, null]) : [[level.input ?? '', null]] as test, i}
          <button class="specimen-btn" class:on={inputIdx === i} on:click={() => selectInput(i)}><span>{test[0]}</span>{#if test[1] != null}<span class="ar">→ {sym(test[1])}</span>{/if}</button>
        {/each}
      </div>
      {#if level.kind === 'build'}
        <div class="custom-loader"><input bind:value={customWord} placeholder="Свой вход…" autocomplete="off" spellcheck="false" aria-label="Свой вход" on:keydown={e => { if (e.key === 'Enter') loadCustom(); }} /><button on:click={loadCustom}>Загрузить</button></div>
      {/if}
    </div>
  </div>
</section>

<section class="band-stage" aria-label="Сцена машины Тьюринга">
  <div class="stage-marker"><span>02 / Исполнение</span><h2>Машина</h2><p>{displaySim.q} · шаг {displaySim.steps}</p></div>
  <div class="stage-content">
  <TapeStage sim={displaySim} mood={machineMood} />
  <div class="transport-deck"><div class="transport-inner">
    {#if level.kind !== 'trace'}
      <div class="t-controls"><button class="btn subtle" on:click={undo} disabled={!sim.undo.length} title="Шаг назад">← Назад</button><button class="btn primary" on:click={run}>{timer ? 'Пауза' : '▶ Пуск'}</button><button class="btn" on:click={doStep}>Шаг →</button><button class="btn subtle" on:click={resetSim}>↺ Сброс</button></div>
      <div class="t-readout" role="status" aria-live="polite"><span class="step-pill">{displaySim.q} · ШАГ {displaySim.steps}</span><span class="readout-msg" class:ok={displaySim.status === 'done'} class:bad={displaySim.status === 'hang' || displaySim.status === 'loop'}>{readout}</span></div>
      <div class="speed-seg" role="group" aria-label="Скорость">{#each [[0.5, '0.5×'], [1, '1×'], [3, '3×'], [-1, 'Макс']] as item}<button class:on={speed === item[0]} on:click={() => speed = Number(item[0])}>{item[1]}</button>{/each}</div>
    {:else}
      <div class="t-readout"><span class="step-pill">КОНФИГУРАЦИЯ {traceIndex}</span><span>Записывайте переходы справа. Предыдущая конфигурация подставляется автоматически.</span></div>
    {/if}
  </div></div>
  </div>
</section>

<section class="band-work"><div class="work-grid">
  <div class="work-left">
    <div class="section-bar"><h2>Команды машины</h2><div class="u-tabs" role="group" aria-label="Вид редактора">{#each ['matrix', 'list', 'code'] as mode}<button class="u-tab" class:on={editor === mode} on:click={() => setEditor(mode as 'matrix' | 'list' | 'code')}>{mode === 'matrix' ? 'Матрица (q × a)' : mode === 'list' ? 'Список правил' : 'Текст / код'}</button>{/each}</div></div>
    <RuleEditor {level} {rules} activeRule={displaySim.lastRule} view={editor} onChange={changeRules} onView={setEditor} onHint={() => hintsUsed++} onAssist={setAssisted} />
  </div>
  <div class="work-right">
    <div class="section-bar"><h2>Проверка и тетрадь</h2><div class="u-tabs"><button class="u-tab" class:on={rightTab === 'check'} on:click={() => rightTab = 'check'}>Проверка</button><button class="u-tab" class:on={rightTab === 'configs'} on:click={() => rightTab = 'configs'}>Конфигурации (⊢)</button></div></div>
    {#if rightTab === 'configs'}
      <p class="check-intro">Состояние стоит перед клеткой под головкой. Каждая строка — следующая конфигурация.</p>
      <div class="trace-list">{#each displaySim.hist as snap, i}<div class="trace-line" class:active={i === displaySim.hist.length - 1}><span>{String(i).padStart(3, '0')}</span><span>{cfgText(snap.t, snap.pos, snap.q)}</span></div>{/each}</div>
      <button class="btn sm subtle" style="margin-top:10px" on:click={() => navigator.clipboard.writeText(displaySim.hist.map(s => cfgText(s.t, s.pos, s.q)).join(' ⊢\n'))}>Копировать журнал</button>
    {:else if level.kind === 'predict'}
      <Quiz {level} rules={level.rules ?? []} onComplete={markDone} />
    {:else if level.kind === 'trace'}
      <TraceExercise {level} onSnapshot={onTraceSnapshot} onComplete={markDone} />
    {:else}
      <p class="check-intro">Машина прогоняется на всех контрольных входах. Проверяются остановка, точный ответ, отсутствие дырок и служебных символов.</p>
      {#if results.length}
        <div class="test-list">{#each results as result}<div class="test-row" class:y={result.ok} class:n={!result.ok}><div class="test-row-top"><span>{result.ok ? '✓' : '×'} {result.input}</span><span>{result.expected === null ? 'q0' : result.expected}</span></div><div class="test-tip">{result.ok ? `${result.steps} шагов` : result.tip}</div></div>{/each}</div>
      {/if}
      <button class="btn primary check-button" style="margin-top:12px" on:click={verify}>Проверить на всех примерах</button>
      {#if completed}
        <div class="win-strip"><b>Уровень пройден</b><p>{lastXpGain ? `+${lastXpGain} XP · серия ${progress.streak}` : 'Решение уже записано в прогресс.'}</p><button class="btn sm" on:click={() => openLevel(Math.min(100, level.index + 1))}>Следующий уровень →</button></div>
        <details class="solution-details"><summary>Эталонное решение и запись для тетради</summary><div class="solution-text">{#each level.solution as r}<div>{r[0]}, {sym(r[1])} → {r[2]}, {sym(r[3])}, {r[4]}</div>{/each}</div><p class="code-help">Таблица может быть другой: важны корректность, инвариант и остановка.</p></details>
      {/if}
    {/if}
  </div>
</div></section>
{:else}
<CustomMachine onToast={showToast} />
{/if}
<footer class="app-footer"><span><kbd>Пробел</kbd> шаг · <kbd>R</kbd> сброс · <kbd>Ctrl</kbd> + <kbd>Enter</kbd> {workspace === 'course' ? 'проверка' : 'пуск / пауза'}</span><span>{workspace === 'course' ? 'Прогресс сохраняется локально' : 'Машина сохраняется локально'}</span></footer>
</div>

{#if mapOpen}<LevelMap current={level.index} {progress} onSelect={openLevel} onClose={() => mapOpen = false} onFree={value => { progress.freeMode = value; saveProgress(); }} onExport={exportProgress} onImport={importProgress} />{/if}
{#if refOpen}<button class="backdrop" aria-label="Закрыть справку" on:click={() => refOpen = false}></button><div class="ref-modal" role="dialog" aria-modal="true" aria-labelledby="refTitle"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2 id="refTitle" style="margin:0">Справка по обозначениям</h2><button class="btn sm subtle" aria-label="Закрыть справку" on:click={() => refOpen = false}>×</button></div><table class="ref-table"><tbody><tr><td><code>λ</code> или <code>_</code></td><td>Пустая клетка ленты.</td></tr><tr><td>q1, q2…</td><td>Состояния. Старт всегда q1 на первом символе.</td></tr><tr><td>q0</td><td>Остановка и завершение работы.</td></tr><tr><td>L / R / S</td><td>Влево, вправо, на месте.</td></tr><tr><td>⊢</td><td>Один шаг между конфигурациями.</td></tr><tr><td>∞</td><td>Функция не определена: машина обязана работать вечно.</td></tr></tbody></table></div>{/if}
{#if toastText}<div class="toast" role="status">{toastText}</div>{/if}
