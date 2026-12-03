(() => {
  const LESSONS = [
    'design build test iterate laser cutter 3d printer maker lab',
    'void setup() { pinMode(13, OUTPUT); digitalWrite(13, HIGH); }',
    'measure twice cut once keep workbench clean wear safety goggles',
  ];

  const lessonSelect = document.getElementById('lesson-select');
  const restartBtn = document.getElementById('restart-typing-btn');
  const promptBox = document.getElementById('prompt-box');
  const typingInput = document.getElementById('typing-input');
  const wpmEl = document.getElementById('wpm-value');
  const accEl = document.getElementById('acc-value');
  const progEl = document.getElementById('prog-value');
  const statusEl = document.getElementById('typing-status');

  let targetText = LESSONS[0];
  let startedAt = null;

  function renderPrompt(typed) {
    promptBox.replaceChildren();
    for (let i = 0; i < targetText.length; i++) {
      const span = document.createElement('span');
      span.textContent = targetText[i];
      if (i < typed.length) {
        span.className = typed[i] === targetText[i] ? 'char-correct' : 'char-wrong';
      } else {
        span.className = 'char-pending';
      }
      promptBox.appendChild(span);
    }
  }

  function resetDrill() {
    targetText = LESSONS[Number(lessonSelect.value) || 0];
    startedAt = null;
    typingInput.value = '';
    typingInput.disabled = false;
    wpmEl.textContent = '0';
    accEl.textContent = '100%';
    progEl.textContent = '0%';
    statusEl.textContent = '開始輸入第一個字元即自動計時';
    renderPrompt('');
  }

  typingInput.addEventListener('input', () => {
    const typed = typingInput.value;
    if (!startedAt && typed.length > 0) {
      startedAt = performance.now();
    }

    renderPrompt(typed);

    let correctCount = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === targetText[i]) {
        correctCount++;
      }
    }

    const accuracy = typed.length > 0 ? Math.round((correctCount / typed.length) * 100) : 100;
    const progress = Math.min(100, Math.round((typed.length / targetText.length) * 100));

    accEl.textContent = `${accuracy}%`;
    progEl.textContent = `${progress}%`;

    if (startedAt) {
      const minutes = Math.max((performance.now() - startedAt) / 60000, 0.02);
      const wpm = Math.round(correctCount / 5 / minutes);
      wpmEl.textContent = String(wpm);
    }

    if (typed === targetText) {
      typingInput.disabled = true;
      statusEl.textContent = '練習完成！可點擊「重新開始」或切換其他單元繼續練習。';
    } else {
      statusEl.textContent = '計時進行中…';
    }
  });

  lessonSelect.addEventListener('change', resetDrill);
  restartBtn.addEventListener('click', resetDrill);

  resetDrill();
})();
