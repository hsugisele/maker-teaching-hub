(() => {
  const displayEl = document.getElementById('lottery-display');
  const drawBtn = document.getElementById('draw-btn');
  const resetBtn = document.getElementById('reset-draw-btn');
  const rosterInput = document.getElementById('roster-input');
  const noRepeatCheckbox = document.getElementById('no-repeat-checkbox');
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');
  const poolStatus = document.getElementById('pool-status');

  const drawnHistory = [];

  function parseRoster() {
    return rosterInput.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function getAvailablePool() {
    const items = parseRoster();
    if (!noRepeatCheckbox.checked) {
      return items;
    }
    return items.filter((item) => !drawnHistory.includes(item));
  }

  function updateStatus() {
    const pool = getAvailablePool();
    poolStatus.textContent = `目前待抽人數：${pool.length}`;
    historyEmpty.hidden = drawnHistory.length > 0;
  }

  function renderHistory() {
    historyList.replaceChildren();
    for (const name of drawnHistory) {
      const li = document.createElement('li');
      li.textContent = name;
      historyList.appendChild(li);
    }
    updateStatus();
  }

  drawBtn.addEventListener('click', () => {
    const pool = getAvailablePool();
    if (pool.length === 0) {
      displayEl.textContent = '名單已全數抽出';
      return;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    displayEl.textContent = picked;
    drawnHistory.unshift(picked);
    renderHistory();
  });

  resetBtn.addEventListener('click', () => {
    drawnHistory.length = 0;
    displayEl.textContent = '準備就緒';
    renderHistory();
  });

  rosterInput.addEventListener('input', updateStatus);
  noRepeatCheckbox.addEventListener('change', updateStatus);

  updateStatus();
})();
