/**
 * main.js
 * 生活科技數位教學平台入口網站主程式
 */

import {
  fetchToolsData,
  deriveCategories,
  createToolCardElement,
} from './tools.js';
import { filterTools, sortTools } from './search.js';

const state = {
  allTools: [],
  categories: [],
  query: '',
  activeCategory: 'all',
  sortBy: 'featured',
  featuredOnly: false,
};

const dom = {};

function cacheDom() {
  dom.searchInput = document.getElementById('search-input');
  dom.searchClearBtn = document.getElementById('search-clear-btn');
  dom.categoryBar = document.getElementById('category-bar');
  dom.sortSelect = document.getElementById('sort-select');
  dom.featuredToggle = document.getElementById('featured-toggle');
  dom.toolsGrid = document.getElementById('tools-grid');
  dom.featuredGrid = document.getElementById('featured-grid');
  dom.featuredSection = document.getElementById('featured-section');
  dom.resultCount = document.getElementById('result-count');
  dom.stateMessage = document.getElementById('state-message');
  dom.backToTopBtn = document.getElementById('back-to-top-btn');
  dom.mobileMenuBtn = document.getElementById('mobile-menu-btn');
  dom.mobileNav = document.getElementById('mobile-nav');
  dom.heroImage = document.getElementById('hero-illustration');
  dom.heroFallback = document.getElementById('hero-fallback');
}

/**
 * 動態產生分類篩選按鈕列（完全由 tools.json 資料驅動）
 */
function renderCategories() {
  if (!dom.categoryBar) return;
  dom.categoryBar.replaceChildren();

  const createCategoryBtn = (label, value, count) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'category-btn';
    if (state.activeCategory === value) {
      btn.classList.add('is-active');
    }
    btn.setAttribute('aria-pressed', state.activeCategory === value ? 'true' : 'false');

    const textSpan = document.createElement('span');
    textSpan.textContent = label;

    const countSpan = document.createElement('span');
    countSpan.className = 'category-count tabular-nums';
    countSpan.textContent = String(count);

    btn.appendChild(textSpan);
    btn.appendChild(countSpan);

    btn.addEventListener('click', () => {
      state.activeCategory = value;
      renderCategories();
      renderTools();
    });

    return btn;
  };

  dom.categoryBar.appendChild(
    createCategoryBtn('全部工具', 'all', state.allTools.length)
  );

  for (const cat of state.categories) {
    dom.categoryBar.appendChild(
      createCategoryBtn(cat.name, cat.name, cat.count)
    );
  }
}

/**
 * 渲染精選工具區塊（featured === true）
 */
function renderFeaturedTools() {
  if (!dom.featuredGrid || !dom.featuredSection) return;
  const featuredList = sortTools(
    state.allTools.filter((t) => Boolean(t.featured)),
    'newest'
  );

  if (featuredList.length === 0) {
    dom.featuredSection.hidden = true;
    return;
  }

  dom.featuredSection.hidden = false;
  dom.featuredGrid.replaceChildren();

  for (const tool of featuredList) {
    dom.featuredGrid.appendChild(
      createToolCardElement(tool, {
        onTagClick: handleTagFilter,
      })
    );
  }
}

/**
 * 點擊卡片上的標籤關鍵字時，自動填入搜尋欄並捲動至工具目錄
 * @param {string} tag
 */
function handleTagFilter(tag) {
  state.query = tag;
  if (dom.searchInput) {
    dom.searchInput.value = tag;
  }
  updateClearButton();
  renderTools();
  const catalogEl = document.getElementById('catalog');
  if (catalogEl) {
    catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/**
 * 渲染工具卡片目錄與空結果狀態
 */
function renderTools() {
  if (!dom.toolsGrid || !dom.resultCount || !dom.stateMessage) return;

  const filtered = filterTools(state.allTools, {
    query: state.query,
    category: state.activeCategory,
    featuredOnly: state.featuredOnly,
  });

  const sorted = sortTools(filtered, state.sortBy);

  dom.resultCount.textContent = `顯示 ${sorted.length} / ${state.allTools.length} 項工具`;
  dom.toolsGrid.replaceChildren();

  if (sorted.length === 0) {
    dom.toolsGrid.hidden = true;
    dom.stateMessage.hidden = false;
    dom.stateMessage.replaceChildren();

    const emptyBox = document.createElement('div');
    emptyBox.className = 'feedback-panel';

    const heading = document.createElement('h3');
    heading.className = 'feedback-title';
    heading.textContent = '找不到符合條件的教學工具';

    const desc = document.createElement('p');
    desc.className = 'feedback-desc';
    desc.textContent = '請嘗試更換搜尋關鍵字，或切換回「全部工具」分類檢視所有項目。';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-primary';
    resetBtn.textContent = '重設篩選條件';
    resetBtn.addEventListener('click', resetFilters);

    emptyBox.appendChild(heading);
    emptyBox.appendChild(desc);
    emptyBox.appendChild(resetBtn);
    dom.stateMessage.appendChild(emptyBox);
    return;
  }

  dom.stateMessage.hidden = true;
  dom.toolsGrid.hidden = false;

  for (const tool of sorted) {
    dom.toolsGrid.appendChild(
      createToolCardElement(tool, {
        onTagClick: handleTagFilter,
      })
    );
  }
}

function resetFilters() {
  state.query = '';
  state.activeCategory = 'all';
  state.featuredOnly = false;
  state.sortBy = 'featured';

  if (dom.searchInput) dom.searchInput.value = '';
  if (dom.sortSelect) dom.sortSelect.value = 'featured';
  if (dom.featuredToggle) {
    dom.featuredToggle.setAttribute('aria-pressed', 'false');
    dom.featuredToggle.classList.remove('is-active');
  }

  updateClearButton();
  renderCategories();
  renderTools();
}

function updateClearButton() {
  if (!dom.searchClearBtn) return;
  dom.searchClearBtn.hidden = state.query.trim().length === 0;
}

function renderLoadingState() {
  if (!dom.toolsGrid || !dom.stateMessage) return;
  dom.toolsGrid.hidden = true;
  dom.stateMessage.hidden = false;
  dom.stateMessage.replaceChildren();

  const loadingBox = document.createElement('div');
  loadingBox.className = 'feedback-panel';

  const title = document.createElement('p');
  title.className = 'feedback-desc';
  title.textContent = '正在讀取教學工具清單…';

  loadingBox.appendChild(title);
  dom.stateMessage.appendChild(loadingBox);
}

function renderErrorState(error) {
  if (!dom.toolsGrid || !dom.stateMessage || !dom.resultCount) return;
  dom.toolsGrid.hidden = true;
  dom.stateMessage.hidden = false;
  dom.resultCount.textContent = '資料載入失敗';
  dom.stateMessage.replaceChildren();

  const errBox = document.createElement('div');
  errBox.className = 'feedback-panel is-error';

  const heading = document.createElement('h3');
  heading.className = 'feedback-title';
  heading.textContent = '無法讀取工具清單資料';

  const detail = document.createElement('p');
  detail.className = 'feedback-desc';
  detail.textContent =
    error instanceof Error
      ? `${error.message}。若您直接以 file:// 開啟本頁，請改用本機靜態伺服器或 GitHub Pages 瀏覽。`
      : '讀取 data/tools.json 時發生未預期錯誤。';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'btn-primary';
  retryBtn.textContent = '重新載入';
  retryBtn.addEventListener('click', loadTools);

  errBox.appendChild(heading);
  errBox.appendChild(detail);
  errBox.appendChild(retryBtn);
  dom.stateMessage.appendChild(errBox);
}

async function loadTools() {
  renderLoadingState();
  try {
    const tools = await fetchToolsData();
    state.allTools = tools;
    state.categories = deriveCategories(tools);
    renderFeaturedTools();
    renderCategories();
    renderTools();
  } catch (error) {
    renderErrorState(error);
  }
}

function bindEvents() {
  if (dom.searchInput) {
    dom.searchInput.addEventListener('input', (event) => {
      state.query = event.target.value;
      updateClearButton();
      renderTools();
    });
  }

  if (dom.searchClearBtn) {
    dom.searchClearBtn.addEventListener('click', () => {
      state.query = '';
      if (dom.searchInput) {
        dom.searchInput.value = '';
        dom.searchInput.focus();
      }
      updateClearButton();
      renderTools();
    });
  }

  if (dom.sortSelect) {
    dom.sortSelect.addEventListener('change', (event) => {
      state.sortBy = event.target.value;
      renderTools();
    });
  }

  if (dom.featuredToggle) {
    dom.featuredToggle.addEventListener('click', () => {
      state.featuredOnly = !state.featuredOnly;
      dom.featuredToggle.setAttribute(
        'aria-pressed',
        state.featuredOnly ? 'true' : 'false'
      );
      dom.featuredToggle.classList.toggle('is-active', state.featuredOnly);
      renderTools();
    });
  }

  if (dom.backToTopBtn) {
    dom.backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (dom.mobileMenuBtn && dom.mobileNav) {
    dom.mobileMenuBtn.addEventListener('click', () => {
      const isOpen = !dom.mobileNav.hidden;
      dom.mobileNav.hidden = isOpen;
      dom.mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
    });

    dom.mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        dom.mobileNav.hidden = true;
        dom.mobileMenuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  if (dom.heroImage && dom.heroFallback) {
    dom.heroImage.addEventListener('error', () => {
      dom.heroImage.hidden = true;
      dom.heroFallback.hidden = false;
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  cacheDom();
  bindEvents();
  loadTools();
});
