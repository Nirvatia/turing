<script lang="ts">
  import { contentOf, runWord } from './engine';
  import type { Level, Rule } from './types';
  export let level: Level;
  export let rules: Rule[];
  export let onComplete: () => void;
  let answers: string[] = [], selected = -1, marks: boolean[] = [], checked = false;
  $: if (level.id) { answers = level.items?.map(() => '') ?? []; selected = -1; marks = []; checked = false; }
  function check() {
    const items = level.items ?? [];
    marks = items.map((word, i) => {
      const expected = contentOf(runWord(rules, word).tape);
      const answer = (answers[i] ?? '').replace(/\s+/g, '').replace(/λ/g, '_');
      return answer === expected;
    });
    checked = true;
    if (marks.every(Boolean) && selected === level.mc?.correct) onComplete();
  }
</script>

<p class="check-intro">Сначала ответьте без запуска. Затем можно выбрать вход и сверить рассуждение с пошаговой лентой.</p>
{#each level.items ?? [] as word, i}
  <div class="quiz-item">
    <label for={`answer-${i}`}>Итоговая лента для входа <code>{word}</code>{#if checked} — {marks[i] ? 'верно' : 'пока неверно'}{/if}</label>
    <input id={`answer-${i}`} bind:value={answers[i]} autocomplete="off" spellcheck="false" placeholder="Итоговое слово" />
  </div>
{/each}
{#if level.mc}
  <b class="mono" style="font-size:13px">{level.mc.q}</b>
  <div class="mc-list" role="radiogroup" aria-label={level.mc.q}>
    {#each level.mc.options as option, i}
      <label class="mc-option" class:selected={selected === i}><input type="radio" bind:group={selected} value={i} />{option}</label>
    {/each}
  </div>
{/if}
<button class="btn primary check-button" on:click={check}>Проверить ответы</button>
{#if checked}<div class="feedback" class:ok={marks.every(Boolean) && selected === level.mc?.correct} class:bad={!marks.every(Boolean) || selected !== level.mc?.correct}>{marks.every(Boolean) && selected === level.mc?.correct ? 'Все ответы верные. Уровень пройден.' : 'Есть ошибки. Пройдите по таблице шаг за шагом и проверьте снова.'}</div>{/if}
