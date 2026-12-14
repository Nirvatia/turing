<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { LEVELS } from '$lib/levels';
  import { EXAM_CHECK_LIMIT, EXAM_LEVELS, type ExamLevel } from '$lib/exam';
  import { algorithmLevel, UNARY_ALGORITHMS, type AlgorithmLevel } from '$lib/unary-algorithms';
  import { PLAYBACK_SPEEDS, playbackDelay } from '$lib/playback';
  import { cfgText, createSim, diagnose, duplicates, LOOP, rulesToText, stepSim, sym, undoSim, verifyRules } from '$lib/engine';
  import type { Level, ProgressState, Rule, Simulation, Snapshot, TestResult } from '$lib/types';
  import RuleEditor from '$lib/RuleEditor.svelte';
  import TapeStage from '$lib/TapeStage.svelte';
  import LevelMap from '$lib/LevelMap.svelte';
  import Quiz from '$lib/Quiz.svelte';
  import TraceExercise from '$lib/TraceExercise.svelte';
  import CustomMachine from '$lib/CustomMachine.svelte';
  import StateNotes from '$lib/StateNotes.svelte';

  const KEY = 'turing-workshop-v1';
  const ranks = [[0, 'Стажёр'], [300, 'Оператор'], [700, 'Конструктор'], [1200, 'Инженер'], [2000, 'Исследователь'], [3500, 'Мастер ленты']] as const;
  const defaults = (): ProgressState => ({
    done: {}, rules: {}, current: 1, xp: 0, streak: 0, bestStreak: 0, freeMode: false, theme: 'light',
    editor: 'matrix', assisted: {}, examCurrent: 1, examDone: {}, examStates: {}, examSymbols: {}
  });
  let progress = defaults();
  let level: Level = LEVELS[0]!;
  let rules: Rule[] = (level.start ?? []).map(r => r.slice() as Rule);
  let sim: Simulation = createSim(rules, level.tests[0]?.[0] ?? '');
  let inputIdx = 0, customWord = '', speed = 1, hintsUsed = 0, traceIndex = 0;
  let loadedWord = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let editor: 'matrix' | 'list' | 'code' = 'matrix';
  let results: TestResult[] = [], completed = false, mapOpen = false, refOpen = false;
  const workspaceHash = { course: '#course', exam: '#exam', algorithms: '#algorithms', custom: '#free' } as const;
  let workspace: keyof typeof workspaceHash = 'course';
  let examCatalog: HTMLDialogElement, algorithmCatalog: HTMLDialogElement, journal: HTMLDialogElement, tapePanelElement: HTMLElement;
  let selectedAlgorithm = UNARY_ALGORITHMS[0]!;
  let unaryEncoding: 'n' | 'n+1' = 'n+1';
  let stateName = '', symbolName = '', setupMessage = '';
  let confirmReference = false;
  let notes = new Map<string, string>();
  let toastText = '', machineMood = '', traceSnapshot: Snapshot | null = null, lastAction = Date.now();
  let lastXpGain = 0;
  $: doneCount = Object.keys(progress.done).length;
  $: examCount = Object.values(progress.examDone).filter(Boolean).length;
  $: exam = workspace === 'exam' ? level as ExamLevel : null;
  $: demo = workspace === 'algorithms' ? level as AlgorithmLevel : null;
  $: relatedAlgorithm = exam ? UNARY_ALGORITHMS.find(item => item.exam === exam?.index) : undefined;
  $: editorLevel = workspace === 'exam' ? {
    ...level, solution: [], states: progress.examStates[level.id] ?? [],
    alphabet: level.alphabet + (progress.examSymbols[level.id] ?? '')
  } : level;
  $: rank = [...ranks].reverse().find(([min]) => progress.xp >= min)?.[1] ?? 'Стажёр';
  $: displaySim = traceSnapshot ? { ...sim, tape: traceSnapshot.t, pos: traceSnapshot.pos, q: traceSnapshot.q, steps: traceIndex, lastRule: traceSnapshot.rule, status: traceSnapshot.q === 'q0' ? 'done' : 'run' } as Simulation : sim;
  $: readout = machineReadout(displaySim, currentExpected(inputIdx, level), currentWord(inputIdx, level, loadedWord), !!demo);
  $: if (browser) document.body.style.overflow = mapOpen || refOpen ? 'hidden' : '';

  function cloneRules(value: Rule[]) { return value.map(r => r.slice() as Rule); }
  function currentWord(index = inputIdx, task = level, custom = loadedWord) {
    if (index === -1) return custom;
    if (task.kind === 'predict') return task.items?.[index] ?? task.items?.[0] ?? '';
    if (task.kind === 'trace') return task.input ?? '';
    return task.tests[index]?.[0] ?? task.tests[0]?.[0] ?? '';
  }
  function currentExpected(index = inputIdx, task = level) { return index === -1 || task.kind !== 'build' ? null : task.tests[index]?.[1] ?? null; }
  function progressFrom(data: Partial<ProgressState>): ProgressState {
    return {
      ...defaults(), ...data, done: data.done ?? {}, rules: data.rules ?? {}, assisted: data.assisted ?? {},
      examDone: data.examDone ?? {}, examStates: data.examStates ?? {}, examSymbols: data.examSymbols ?? {}
    };
  }
  function saveProgress() {
    progress = progress;
    try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch { /* работа продолжается и без storage */ }
  }
  function loadProgress() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (parsed && typeof parsed === 'object') progress = progressFrom(parsed);
    } catch { progress = defaults(); }
    editor = progress.editor;
    applyTheme(progress.theme);
  }
  function applyTheme(theme: 'light' | 'dark') {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1e2324' : '#f4f1e9');
  }
  function canOpen(index: number) {
    return progress.freeMode || index === 1 || !!progress.done[LEVELS[index - 1]?.id ?? ''] || !!progress.done[LEVELS[index - 2]?.id ?? ''];
  }
  function openLevel(index: number) {
    const target = LEVELS[index - 1];
    if (!target) return;
    if (!canOpen(index)) { showToast('Сначала завершите предыдущий уровень или включите свободный режим.'); return; }
    activateLevel(target);
  }
  function openExam(index: number) {
    activateLevel(EXAM_LEVELS[index - 1] ?? EXAM_LEVELS[0]!);
    examCatalog?.close();
  }
  function openAlgorithm(item = selectedAlgorithm) {
    selectedAlgorithm = item;
    activateLevel(algorithmLevel(item, unaryEncoding));
    algorithmCatalog?.close();
  }
  function openRelatedAlgorithm(item: typeof selectedAlgorithm) {
    selectedAlgorithm = item;
    unaryEncoding = 'n';
    setWorkspace('algorithms');
  }
  function openRelatedExam(index: number) {
    progress.examCurrent = index;
    setWorkspace('exam');
  }
  function activateLevel(target: Level) {
    if (level.id !== target.id) notes = new Map();
    stopRun(); level = target; inputIdx = 0; customWord = ''; results = []; hintsUsed = 0; lastXpGain = 0;
    traceSnapshot = null; traceIndex = 0; machineMood = ''; setupMessage = ''; stateName = ''; symbolName = '';
    confirmReference = false; loadedWord = '';
    if (target.section === 'algorithms') {
      completed = false;
    } else if (target.section === 'exam') {
      progress.examCurrent = target.index;
      completed = !!progress.examDone[target.id];
    } else {
      progress.current = target.index;
      completed = !!progress.done[target.id];
    }
    rules = cloneRules(target.section === 'algorithms' ? target.solution :
      progress.rules[level.id] ?? level.start ?? (level.kind === 'build' ? [] : level.rules ?? []));
    resetSim(); mapOpen = false;
    if (target.section !== 'algorithms') saveProgress();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function resetSim() {
    stopRun(); sim = createSim(rules, currentWord(), currentExpected() === LOOP ? 20000 : 1000000, startState()); machineMood = '';
    wakeHead();
  }
  function changeRules(next: Rule[]) {
    rules = next; results = []; confirmReference = false; progress.rules[level.id] = cloneRules(rules); saveProgress(); resetSim();
  }
  function stopRun() { if (timer) clearTimeout(timer); timer = null; }
  function startState() { return level.section === 'exam' ? progress.examStates[level.id]?.[0] ?? '—' : 'q1'; }
  function setWorkspace(next: typeof workspace) {
    if (next === workspace) return;
    stopRun(); mapOpen = false; workspace = next;
    window.history.replaceState(window.history.state, '', workspaceHash[next]);
    if (next === 'exam') openExam(progress.examCurrent);
    if (next === 'algorithms') openAlgorithm();
    if (next === 'course') openLevel(progress.current);
  }
  function openCatalog() {
    if (workspace === 'exam') { examCatalog.showModal(); return; }
    if (workspace === 'algorithms') { algorithmCatalog.showModal(); return; }
    if (workspace === 'custom') setWorkspace('course');
    mapOpen = true;
  }
  function addState() {
    const name = stateName.trim();
    const states = progress.examStates[level.id] ?? [];
    if (!/^\p{L}[\p{L}\p{N}_]{0,15}$/u.test(name) || name.toLowerCase() === 'q0' || states.includes(name)) {
      setupMessage = 'Укажите новое имя до 16 знаков. Первый знак — буква, q0 используется для остановки.';
      return;
    }
    progress.examStates[level.id] = [...states, name];
    stateName = ''; setupMessage = ''; saveProgress(); resetSim();
  }
  function addSymbol() {
    const symbol = symbolName.trim();
    if (!/^[\p{L}\p{N}+#$*|<>=-]$/u.test(symbol) || /[λΛ]/u.test(symbol) || [...editorLevel.alphabet].includes(symbol)) {
      setupMessage = 'Укажите один новый символ. Пустая клетка λ уже доступна.';
      return;
    }
    progress.examSymbols[level.id] = (progress.examSymbols[level.id] ?? '') + symbol;
    symbolName = ''; setupMessage = ''; saveProgress();
  }
  function loadReference(task: ExamLevel) {
    if (rules.length && !confirmReference) { confirmReference = true; return; }
    const states = new Set([...task.states, ...(progress.examStates[task.id] ?? [])]);
    progress.examStates[task.id] = [...states];
    setAssisted();
    changeRules(cloneRules(task.solution));
    setEditor('matrix');
  }
  function noteChanged(state: string, value: string) { notes = new Map(notes).set(state, value); }
  function wakeHead() { lastAction = Date.now(); if (machineMood === 'sleepy') machineMood = ''; }
  function doStep() {
    wakeHead();
    if (sim.q === '—') return false;
    if (duplicates(rules).length) { showToast('Сначала удалите дублирующиеся условия.'); stopRun(); return false;
    }
    if (['done', 'hang', 'loop'].includes(sim.status)) return false;
    stepSim(sim); sim = sim;
    machineMood = sim.status === 'hang' || sim.status === 'loop' ? 'thinking' : sim.status === 'done' ? 'happy' : '';
    if (sim.status !== 'run') stopRun();
    return sim.status === 'run';
  }
  function run() {
    if (timer) { stopRun(); return; }
    wakeHead();
    tick();
  }
  function tick() {
    const burst = speed === -1 ? 400 : 1;
    let alive = true;
    for (let i = 0; i < burst && alive; i++) alive = doStep();
    if (alive) timer = setTimeout(tick, playbackDelay(speed));
    else stopRun();
  }
  function changeSpeed(event: Event & { currentTarget: HTMLSelectElement }) {
    speed = Number(event.currentTarget.value);
    if (!timer) return;
    clearTimeout(timer);
    timer = setTimeout(tick, playbackDelay(speed));
  }
  function undo() { stopRun(); if (undoSim(sim)) { sim = sim; machineMood = ''; wakeHead(); } }
  function selectInput(index: number) { inputIdx = index; customWord = ''; traceSnapshot = null; resetSim(); }
  function loadCustom() {
    const text = customWord.trim();
    const word = demo && text === 'λ' ? '' : text;
    if (demo) {
      if (word.length > 80 || !demo.inputPattern.test(word)) {
        showToast(demo.algorithm.positiveDivisor ? 'Введите до 80 символов в формате x*y. Делитель должен быть больше нуля.' : 'Проверьте кодировку и длину входа. На ленте может быть до 80 символов.');
        return;
      }
      inputIdx = -1; loadedWord = word; resetSim();
      return;
    }
    if (workspace === 'exam' && !(level as ExamLevel).inputPattern.test(word)) {
      showToast('Проверьте формат входа в условии задачи.'); return;
    }
    const bad = [...word].filter(c => c === '_' || !level.alphabet.includes(c));
    if (!word || bad.length || word.length > 80) { showToast('Введите 1–80 символов из алфавита уровня, без λ.'); return; }
    inputIdx = -1; loadedWord = word; resetSim();
  }
  function verify() {
    if (!rules.length) return;
    stopRun(); results = verifyRules(rules, level, startState(), exam ? EXAM_CHECK_LIMIT : undefined);
    if (exam && results.some(result => !result.ok)) selectInput(results.findIndex(result => !result.ok));
    if (results.every(r => r.ok)) markDone();
  }
  function markDone() {
    if (workspace === 'exam') {
      progress.examDone[level.id] = true; completed = true; saveProgress();
      return;
    }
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
  function machineReadout(s: Simulation, expected: string | null, word: string, demonstration: boolean) {
    if (s.q === '—') return 'Добавьте начальное состояние';
    if (s.status === 'idle') return `Под головкой ${sym(s.tape.get(s.pos) ?? '_')}`;
    if (s.status === 'hang') return diagnose(s, expected, word);
    if (s.status === 'loop') return diagnose(s, expected, word);
    if (s.status === 'done') {
      const got = cfgText(s.tape, s.pos, s.q);
      if (expected == null) return `Остановка в q0 за ${s.steps} шагов. Конфигурация: ${got}`;
      const tip = diagnose(s, expected, word);
      return tip || `Ответ совпадает за ${s.steps} шагов.${demonstration ? '' : ' Теперь можно проверить все входы.'}`;
    }
    const r = rules[s.lastRule];
    return r ? `Шаг ${s.steps}: ${r[0]}, ${sym(r[1])} → ${r[2]}, ${sym(r[3])}, ${r[4]}` : `Шаг ${s.steps}`;
  }
  function setEditor(next: 'matrix' | 'list' | 'code') { editor = next; progress.editor = next; saveProgress(); }
  function toggleTheme() {
    const update = () => {
      progress.theme = progress.theme === 'dark' ? 'light' : 'dark';
      applyTheme(progress.theme);
      saveProgress();
    };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(update);
    } else update();
  }
  function exportProgress() {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'turing-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importProgress(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object') throw new Error();
      progress = progressFrom(data);
      editor = progress.editor; applyTheme(progress.theme); saveProgress(); openLevel(Math.min(100, Math.max(1, progress.current)));
      showToast('Прогресс импортирован.');
    } catch { showToast('Не удалось прочитать файл прогресса.'); }
  }
  function onTraceSnapshot(snapshot: Snapshot, index: number) { traceSnapshot = snapshot; traceIndex = index; }
  function keyboard(event: KeyboardEvent) {
    if (event.key === 'Escape') { mapOpen = false; refOpen = false; return; }
    if (workspace === 'custom' || document.querySelector('dialog[open]') || mapOpen || refOpen) return;
    if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); if (level.kind === 'build' && !demo) verify(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || (event.target as HTMLElement).closest('input,textarea,select,button')) return;
    if (event.code === 'Space' && level.kind !== 'trace') { event.preventDefault(); if (event.shiftKey) undo(); else doStep(); }
    if (event.code === 'KeyR') { event.preventDefault(); resetSim(); }
  }
  onMount(() => {
    loadProgress();
    if (location.hash === '#exam') setWorkspace('exam');
    else if (location.hash === '#free') setWorkspace('custom');
    else if (location.hash === '#algorithms') setWorkspace('algorithms');
    else openLevel(Math.min(100, Math.max(1, progress.current)));
    const pointer = () => wakeHead();
    const sleep = window.setInterval(() => {
      if (!timer && Date.now() - lastAction > 8000) machineMood = 'sleepy';
    }, 1000);
    document.addEventListener('pointerdown', pointer); document.addEventListener('keydown', keyboard);
    return () => { stopRun(); clearInterval(sleep); document.removeEventListener('pointerdown', pointer); document.removeEventListener('keydown', keyboard); };
  });
</script>

<div class="app-shell" data-workspace={workspace}>
<a class="skip-link" href="#task-title">К заданию</a>
<header class="notebook-header"><div class="notebook-bar">
  <button class="notebook-brand" on:click={openCatalog} aria-haspopup="dialog" title="Оглавление"><i class="book-mark" aria-hidden="true"></i>Тетрадь Тьюринга</button>
  <nav class="notebook-nav" aria-label="Разделы тетради">
    <button aria-current={workspace === 'course' ? 'page' : undefined} on:click={() => setWorkspace('course')}>Учебная башня</button>
    <button aria-current={workspace === 'exam' ? 'page' : undefined} on:click={() => setWorkspace('exam')}>Экзамен</button>
    <button aria-current={workspace === 'algorithms' ? 'page' : undefined} on:click={() => setWorkspace('algorithms')}>Алгоритмы</button>
    <button aria-current={workspace === 'custom' ? 'page' : undefined} on:click={() => setWorkspace('custom')}>Своя машина</button>
  </nav>
  <div class="notebook-tools">
    <button class="theme-switch" aria-label="Тёмная тема" aria-pressed={progress.theme === 'dark'} on:click={toggleTheme}><i aria-hidden="true"></i></button>
    <button aria-label="Обозначения" on:click={() => refOpen = true}><b aria-hidden="true">?</b></button>
  </div>
</div></header>

<main class="notebook-main">
{#if workspace === 'custom'}
  <CustomMachine onToast={showToast} />
{:else}
  <section class="task-hero">
    <div>
      <div class="task-meta">
        <span>{exam ? 'Экзамен' : level.part}</span>
        {#if exam}
          <button on:click={openCatalog} aria-haspopup="dialog">Задача {level.index} из {EXAM_LEVELS.length} <i class="notebook-chevron" aria-hidden="true"></i></button>
          <span>{examCount} решено</span>
        {:else if demo}
          <button on:click={openCatalog} aria-haspopup="dialog">Выбрать алгоритм <i class="notebook-chevron" aria-hidden="true"></i></button>
        {:else}
          <button on:click={openCatalog} aria-haspopup="dialog">Уровень {level.index} из {LEVELS.length} <i class="notebook-chevron" aria-hidden="true"></i></button>
          <span title={rank + ' · ' + progress.xp + ' XP'}>{doneCount} пройдено</span>
        {/if}
      </div>
      <h1 id="task-title" tabindex="-1">{level.title}</h1>
      <p class="task-goal">{@html level.goal}</p>
      {#if exam?.source}<p class="task-source">Пункт {exam.source} с фотографии</p>{/if}
      {#if relatedAlgorithm}
        <button class="algorithm-link" on:click={() => openRelatedAlgorithm(relatedAlgorithm!)}>Разобрать алгоритм по шагам</button>
      {/if}
      {#if level.warning}<p class="task-warning">{level.warning}</p>{/if}
      {#if demo}
        <label class="algorithm-encoding">Унарная кодировка
          <select value={unaryEncoding} on:change={e => { unaryEncoding = e.currentTarget.value === 'n' ? 'n' : 'n+1'; openAlgorithm(); }}>
            <option value="n+1">n + 1 черт</option>
            <option value="n">n черт</option>
          </select>
        </label>
      {:else if !exam}
        <details class="theory-details">
          <summary>Идея и разбор</summary>
          <div class="theory-body">
            {@html level.theory}
            <p>{level.idea}</p>
            <ol class="plan-list">{#each level.plan as item}<li>{item}</li>{/each}</ol>
          </div>
        </details>
      {/if}
    </div>
    {#if level.kind === 'build' && inputIdx !== -1}
      <aside class="task-specimen"><small>{demo?.exampleLabels[inputIdx] ?? 'Вход и результат'}</small><code>{currentWord(inputIdx, level) || 'λ'} → {currentExpected(inputIdx, level) || 'λ'}</code></aside>
    {/if}
  </section>

  <div class="notebook-workspace">
    {#snippet tapePanel()}
    <section class="notebook-machine" bind:this={tapePanelElement} aria-label="Лента машины">
      <div class="notebook-machine-title">
        <h2>Лента машины</h2>
        {#if level.kind !== 'trace'}
          <label class="example-picker">
            <span>Вход</span>
            <select aria-label="Пример для ленты" value={inputIdx} on:change={e => selectInput(Number(e.currentTarget.value))}>
              {#if inputIdx === -1}<option value={-1}>{loadedWord || 'λ'}</option>{/if}
              {#each (level.kind === 'build' ? level.tests.map(([input]) => input) : level.items ?? []) as input, i}
                <option value={i}>{i + 1} · {input || 'λ'}</option>
              {/each}
            </select>
          </label>
        {/if}
      </div>
      <TapeStage sim={displaySim} mood={machineMood} note={notes.get(displaySim.q) ?? ''} />
      <div class="notebook-transport">
        {#if level.kind !== 'trace'}
          <div class="t-controls">
            <button class="btn subtle" on:click={undo} disabled={!sim.undo.length || !!timer}>↶ Назад</button>
            <button class="btn primary" on:click={doStep} disabled={sim.q === '—' || sim.status === 'done' || sim.status === 'hang' || sim.status === 'loop' || !!timer}>Шаг</button>
            <button class="btn subtle" on:click={run} disabled={!timer && (sim.q === '—' || sim.status === 'done' || sim.status === 'hang' || sim.status === 'loop')}>{timer ? 'Пауза' : 'Пуск'}</button>
            <button class="btn subtle" on:click={resetSim}>Сброс</button>
            <select aria-label="Скорость исполнения" value={speed} on:change={changeSpeed}>
              {#each PLAYBACK_SPEEDS as mode}<option value={mode.value}>{mode.label}</option>{/each}
            </select>
          </div>
        {/if}
        <div class="t-readout" role="status">
          <button class="journal-link" on:click={() => journal.showModal()} aria-haspopup="dialog">Шаг {displaySim.steps}</button>
          <span class="readout-msg">{level.kind === 'trace' ? 'Вводите следующую конфигурацию' : readout}</span>
          {#if demo?.stateNotes[displaySim.q]}<span class="algorithm-phase">{demo.stateNotes[displaySim.q]}</span>{/if}
        </div>
      </div>
    </section>
    {/snippet}
    {#if !exam}{@render tapePanel()}{/if}

    <div class="notebook-work">
      <section class="notebook-program" aria-label="Таблица команд">
        <div class="notebook-subhead">
          <h2>Таблица команд</h2>
          <div class="u-tabs" role="group" aria-label="Вид редактора">
            <button class="u-tab" aria-pressed={editor === 'matrix'} on:click={() => setEditor('matrix')}>Матрица</button>
            <button class="u-tab" aria-pressed={editor === 'list'} on:click={() => setEditor('list')}>Список</button>
            <button class="u-tab" aria-pressed={editor === 'code'} on:click={() => setEditor('code')}>Текст</button>
          </div>
        </div>
        {#if exam}
          <div class="exam-setup">
            <form on:submit|preventDefault={addState}>
              <label>Имя состояния <input bind:value={stateName} maxlength="16" spellcheck="false" placeholder="Например, q1" /></label>
              <button class="btn sm" type="submit">Добавить состояние</button>
            </form>
            <form on:submit|preventDefault={addSymbol}>
              <label>Рабочий символ <input class="symbol-input" bind:value={symbolName} maxlength="2" spellcheck="false" /></label>
              <button class="btn sm" type="submit">Добавить символ</button>
            </form>
          </div>
          {#if setupMessage}<p class="task-warning" role="status">{setupMessage}</p>{/if}
        {/if}
        {#if editorLevel.states.length}
          {#key level.id}
            <RuleEditor level={editorLevel} {rules} readOnly={!!demo} activeRule={displaySim.lastRule} view={editor} onChange={changeRules} onView={setEditor} onHint={() => hintsUsed++} onAssist={setAssisted} />
          {/key}
        {:else}
          <p class="empty-program">Первое добавленное состояние станет начальным. Для остановки используется q0.</p>
        {/if}
      </section>

      <section class="notebook-check" aria-label={demo ? 'Разбор алгоритма' : level.kind === 'trace' ? 'Конфигурации' : 'Проверка'}>
        <div class="notebook-subhead">
          <h2>{demo ? 'Идея алгоритма' : level.kind === 'trace' ? 'Конфигурации' : 'Проверка'}</h2>
          {#if !demo && level.kind === 'build'}<span class="test-count"><strong>{results.filter(result => result.ok).length}</strong> / {level.tests.length}</span>{/if}
        </div>
        {#if demo}
          {#if unaryEncoding === 'n+1'}
            <p class="algorithm-encoding-note">Перед вычислением машина убирает по одной черте из каждого входного числа. На выходе она добавляет по одной черте к каждому числу результата.</p>
          {/if}
          <ol class="proof-list">{#each demo.plan as step}<li>{step}</li>{/each}</ol>
          {#key demo.id}
            <details class="solution-details"><summary>Почему алгоритм работает</summary><p>{demo.algorithm.invariant}</p></details>
            <details class="reference-states"><summary>Имена состояний в алгоритме</summary>
              <dl class="state-key">{#each Object.entries(demo.stateNames) as [state, name]}
                <dt>{state}</dt><dd>{name.replace(/^core:/, '')}{#if demo.stateNotes[state]} <span>· {demo.stateNotes[state]}</span>{/if}</dd>
              {/each}</dl>
            </details>
          {/key}
          <form class="custom-loader" on:submit|preventDefault={loadCustom}>
            <input bind:value={customWord} placeholder="Свой унарный вход…" autocomplete="off" spellcheck="false" aria-label="Свой унарный вход" />
            <button type="submit">Загрузить</button>
          </form>
          {#if demo.algorithm.exam}<button class="algorithm-link" on:click={() => openRelatedExam(demo!.algorithm.exam!)}>Попробовать на экзамене</button>{/if}
        {:else if level.kind === 'predict'}
          {#key level.id}<Quiz {level} rules={level.rules ?? []} onComplete={markDone} />{/key}
        {:else if level.kind === 'trace'}
          {#key level.id}<TraceExercise {level} onSnapshot={onTraceSnapshot} onComplete={markDone} />{/key}
        {:else}
          <div class="test-marks" aria-label="Результаты примеров">
            {#each level.tests as [input], i}
              <button class:pass={results[i]?.ok} class:fail={results[i] && !results[i]?.ok} aria-pressed={i === inputIdx} title={input + ' · ' + (results[i] ? (results[i]?.ok ? 'верно' : 'ошибка') : 'не проверено')} aria-label={'Пример ' + (i + 1) + ': ' + (input || 'λ')} on:click={() => selectInput(i)}></button>
            {/each}
          </div>
          <div class="check-note" class:check-ok={results[inputIdx]?.ok} class:check-fail={results[inputIdx] && !results[inputIdx]?.ok} aria-live="polite">
            {#if results[inputIdx]}
              {@const result = results[inputIdx]!}
              <h3>{result.ok ? 'Пример пройден' : 'Пример не пройден'}</h3>
              <p>{result.ok ? result.steps + ' шагов · ' + (result.actual || 'λ') : result.tip}</p>
              {#if !result.ok}<button class="journal-link" on:click={() => tapePanelElement.scrollIntoView({ block: 'center' })}>Разобрать на ленте</button>{/if}
            {:else}
              <h3>{completed ? 'Задача пройдена' : 'Проверка примеров'}</h3>
              <p>Проверяются остановка в q0 и содержимое ленты.{#if exam} На пример отводится до {EXAM_CHECK_LIMIT.toLocaleString('ru-RU')} шагов.{/if}</p>
            {/if}
          </div>
          <div class="notebook-actions">
            <button class="btn primary" disabled={!rules.length} on:click={verify}>Проверить все примеры</button>
            {#if completed && exam && level.index < EXAM_LEVELS.length}
              <button class="btn" on:click={() => openExam(level.index + 1)}>Следующая задача →</button>
            {:else if completed && !exam && level.index < LEVELS.length}
              <button class="btn" on:click={() => openLevel(level.index + 1)}>Следующий уровень →</button>
            {/if}
          </div>
          <form class="custom-loader" on:submit|preventDefault={loadCustom}>
            <input bind:value={customWord} placeholder="Свой вход…" autocomplete="off" spellcheck="false" aria-label="Свой вход" />
            <button type="submit">Загрузить</button>
          </form>
          {#if exam}
            {#key level.id}
              <details class="solution-details exam-solution">
                <summary>Эталон и доказательство</summary>
                <ol class="proof-list">{#each exam.proof as step}<li>{step}</li>{/each}</ol>
                <details class="reference-rules">
                  <summary>Таблица переходов эталона</summary>
                  <pre class="solution-text">{rulesToText(exam.solution)}</pre>
                </details>
                <details class="reference-states">
                  <summary>Имена состояний в алгоритме</summary>
                  <dl class="state-key">{#each Object.entries(exam.stateNames) as [state, name]}<dt>{state}</dt><dd>{name}</dd>{/each}</dl>
                </details>
                <button class="btn sm reference-load" on:click={() => loadReference(exam!)}>{confirmReference ? 'Заменить текущую программу эталоном' : 'Загрузить эталон в редактор'}</button>
                {#if confirmReference}<button class="btn sm subtle" on:click={() => confirmReference = false}>Отмена</button>{/if}
              </details>
            {/key}
          {:else if completed && level.solution.length}
            {#key level.id}<details class="solution-details"><summary>Эталонное решение</summary><pre class="solution-text">{rulesToText(level.solution)}</pre>
              {#if lastXpGain}<p>+{lastXpGain} XP · серия {progress.streak}</p>{/if}
            </details>{/key}
          {/if}
        {/if}
      </section>
    </div>
    {#if exam}{@render tapePanel()}{/if}
  </div>

  {#key level.id}<StateNotes machine={level.id} states={editorLevel.states} current={displaySim.q} onNote={noteChanged} />{/key}
{/if}
</main>
<footer class="notebook-footer"><span><kbd>Пробел</kbd> — шаг · <kbd>Shift + Пробел</kbd> — назад</span><i>λ — пустая клетка</i></footer>
</div>

<dialog class="notebook-dialog" bind:this={examCatalog} aria-labelledby="examTitle">
  <div class="notebook-subhead"><h2 id="examTitle">Экзаменационные задачи</h2><button class="btn subtle" aria-label="Закрыть" on:click={() => examCatalog.close()}>×</button></div>
  <ol class="exam-catalog">
    {#each EXAM_LEVELS as task}
      <li><button aria-current={workspace === 'exam' && task.id === level.id ? 'page' : undefined} on:click={() => openExam(task.index)}>
        <span>{task.title}</span><small>{progress.examDone[task.id] ? 'Пройдено' : task.source ? 'Пункт ' + task.source : ''}</small>
      </button></li>
    {/each}
  </ol>
</dialog>
<dialog class="notebook-dialog" bind:this={algorithmCatalog} aria-labelledby="algorithmTitle">
  <div class="notebook-subhead"><h2 id="algorithmTitle">Унарные алгоритмы</h2><button class="btn subtle" aria-label="Закрыть" on:click={() => algorithmCatalog.close()}>×</button></div>
  <ul class="exam-catalog algorithm-catalog">
    {#each UNARY_ALGORITHMS as item (item.id)}
      <li><button aria-current={item.id === selectedAlgorithm.id ? 'page' : undefined} on:click={() => openAlgorithm(item)}><span>{item.title}</span><small>{item.formula}</small></button></li>
    {/each}
  </ul>
</dialog>
<dialog class="notebook-dialog" bind:this={journal} aria-labelledby="journalTitle">
  <div class="notebook-subhead"><h2 id="journalTitle">Журнал конфигураций</h2><button class="btn subtle" aria-label="Закрыть" on:click={() => journal.close()}>×</button></div>
  <div class="trace-list">{#each displaySim.hist as snap, i}<div class="trace-line"><span>{i}</span><span>{cfgText(snap.t, snap.pos, snap.q)}</span></div>{/each}</div>
  <button class="btn sm" on:click={() => navigator.clipboard.writeText(displaySim.hist.map(s => cfgText(s.t, s.pos, s.q)).join(' ⊢\n'))}>Копировать журнал</button>
</dialog>

{#if mapOpen}<LevelMap current={level.index} {progress} onSelect={openLevel} onClose={() => mapOpen = false} onFree={value => { progress.freeMode = value; saveProgress(); }} onExport={exportProgress} onImport={importProgress} />{/if}
{#if refOpen}<button class="backdrop" aria-label="Закрыть справку" on:click={() => refOpen = false}></button><div class="ref-modal" role="dialog" aria-modal="true" aria-labelledby="refTitle"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2 id="refTitle" style="margin:0">Справка по обозначениям</h2><button class="btn sm subtle" aria-label="Закрыть справку" on:click={() => refOpen = false}>×</button></div><table class="ref-table"><tbody><tr><td><code>λ</code> или <code>_</code></td><td>Пустая клетка ленты.</td></tr><tr><td>q1, q2…</td><td>Состояния. Старт всегда q1 на первом символе.</td></tr><tr><td>q0</td><td>Остановка и завершение работы.</td></tr><tr><td>L / R / S</td><td>Влево, вправо, на месте.</td></tr><tr><td>⊢</td><td>Один шаг между конфигурациями.</td></tr><tr><td>∞</td><td>Функция не определена: машина обязана работать вечно.</td></tr></tbody></table></div>{/if}
{#if toastText}<div class="toast" role="status">{toastText}</div>{/if}
