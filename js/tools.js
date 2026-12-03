/**
 * tools.js
 * 負責讀取 data/tools.json、解析動態分類、驗證路徑安全，
 * 並以安全的 DOM 操作方式建立教學工具卡片。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * 分類輔助色設定（僅用於工具圖示底色與細微互動強調）
 */
const CATEGORY_ACCENTS = {
  '教學互動': { color: '#2563EB', tint: 'rgba(37, 99, 235, 0.09)' },
  '技能練習': { color: '#0891B2', tint: 'rgba(6, 182, 212, 0.10)' },
  '創客設計': { color: '#4F46E5', tint: 'rgba(79, 70, 229, 0.09)' },
  '程式教育': { color: '#059669', tint: 'rgba(5, 150, 105, 0.09)' },
  'AI 應用': { color: '#7C3AED', tint: 'rgba(124, 58, 237, 0.09)' },
  '其他工具': { color: '#475569', tint: 'rgba(71, 85, 105, 0.09)' },
};

const DEFAULT_ACCENT = { color: '#2563EB', tint: 'rgba(37, 99, 235, 0.09)' };

/**
 * 狀態文字與語意設定（不單靠顏色傳達狀態，必搭配明確文字與圖示）
 */
const STATUS_META = {
  active: { label: '正常上線', className: 'status-active', icon: 'check' },
  development: { label: '開發中', className: 'status-development', icon: 'wrench' },
  maintenance: { label: '維護中', className: 'status-maintenance', icon: 'alert' },
  'coming-soon': { label: '即將推出', className: 'status-coming-soon', icon: 'clock' },
};

/**
 * 以安全方式建立 SVG 圖示節點（不使用 innerHTML 插入資料）
 * @param {string} iconName
 * @param {number} size
 * @returns {SVGSVGElement}
 */
export function createSvgIcon(iconName, size = 20) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const addPath = (d) => {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  };

  const addRect = (x, y, w, h, rx = 0) => {
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', String(x));
    r.setAttribute('y', String(y));
    r.setAttribute('width', String(w));
    r.setAttribute('height', String(h));
    if (rx) r.setAttribute('rx', String(rx));
    svg.appendChild(r);
  };

  const addCircle = (cx, cy, r) => {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', String(cx));
    c.setAttribute('cy', String(cy));
    c.setAttribute('r', String(r));
    svg.appendChild(c);
  };

  switch (iconName) {
    case 'ticket':
      addPath('M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z');
      addPath('M13 5v2');
      addPath('M13 17v2');
      addPath('M13 11v2');
      break;
    case 'keyboard':
      addRect(2, 4, 20, 16, 2);
      addPath('M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10');
      break;
    case 'scan-line':
      addPath('M3 7V5a2 2 0 0 1 2-2h2');
      addPath('M17 3h2a2 2 0 0 1 2 2v2');
      addPath('M21 17v2a2 2 0 0 1-2 2h-2');
      addPath('M7 21H5a2 2 0 0 1-2-2v-2');
      addPath('M7 12h10');
      break;
    case 'cpu':
      addRect(4, 4, 16, 16, 2);
      addRect(9, 9, 6, 6, 1);
      addPath('M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2');
      break;
    case 'code':
      addPath('m16 18 6-6-6-6');
      addPath('m8 6-6 6 6 6');
      break;
    case 'eye':
      addPath('M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z');
      addCircle(12, 12, 3);
      break;
    case 'wrench':
      addPath('M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z');
      break;
    case 'check':
      addCircle(12, 12, 9);
      addPath('m9 12 2 2 4-4');
      break;
    case 'clock':
      addCircle(12, 12, 9);
      addPath('M12 7v5l3 2');
      break;
    case 'alert':
      addCircle(12, 12, 9);
      addPath('M12 8v4');
      addPath('M12 16h.01');
      break;
    case 'arrow-right':
      addPath('M5 12h14');
      addPath('m12 5 7 7-7 7');
      break;
    default:
      addRect(3, 3, 18, 18, 2);
      addPath('M9 9h6v6H9z');
      break;
  }

  return svg;
}

/**
 * 驗證並回傳安全的相對路徑，防止無效或危險的 URL Protocol
 * 並維持 GitHub Pages Project Site 相對路徑相容性（以 ./ 開頭）
 * @param {string} rawPath
 * @returns {string}
 */
export function resolveSafeToolUrl(rawPath) {
  if (typeof rawPath !== 'string') return '#';
  const trimmed = rawPath.trim();
  if (!trimmed) return '#';

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return '#';
  }

  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return trimmed;
  }

  // 移除開頭多餘斜線以確保相容 GitHub Pages 子目錄路徑
  const normalized = trimmed.replace(/^\/+/, '');
  return normalized.startsWith('./') ? normalized : `./${normalized}`;
}

/**
 * 從工具資料動態取得所有分類及各分類數量（不寫死在程式碼中）
 * @param {Array<Object>} tools
 * @returns {Array<{ name: string, count: number }>}
 */
export function deriveCategories(tools) {
  const counts = new Map();

  for (const tool of tools) {
    const category = typeof tool.category === 'string' && tool.category.trim()
      ? tool.category.trim()
      : '其他工具';
    counts.set(category, (counts.get(category) || 0) + 1);
  }

  return Array.from(counts.entries()).map(([name, count]) => ({
    name,
    count,
  }));
}

/**
 * 從相對路徑 ./data/tools.json 讀取教學工具列表
 * @returns {Promise<Array<Object>>}
 */
export async function fetchToolsData() {
  const response = await fetch('./data/tools.json', {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`無法載入工具清單（HTTP ${response.status}）`);
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('tools.json 格式不正確，預期應為陣列資料。');
  }

  return data.filter((item) => item && typeof item === 'object' && item.id && item.name);
}

/**
 * 以純 DOM textContent 安全渲染單張工具卡片
 * @param {Object} tool
 * @param {{ onTagClick?: (tag: string) => void }} options
 * @returns {HTMLElement}
 */
export function createToolCardElement(tool, options = {}) {
  const category = tool.category || '其他工具';
  const accent = CATEGORY_ACCENTS[category] || DEFAULT_ACCENT;
  const statusInfo = STATUS_META[tool.status] || STATUS_META.active;
  const safeHref = resolveSafeToolUrl(tool.path);

  const card = document.createElement('article');
  card.className = 'tool-card';
  card.dataset.toolId = String(tool.id);

  // 卡片上方：工具圖示 + 狀態標籤（純文字與向量圖示，不使用膠囊邊框）
  const topRow = document.createElement('div');
  topRow.className = 'tool-card-top';

  const iconBox = document.createElement('div');
  iconBox.className = 'tool-icon-box';
  iconBox.style.color = accent.color;
  iconBox.style.backgroundColor = accent.tint;
  iconBox.appendChild(createSvgIcon(tool.icon || 'wrench', 22));

  const statusWrap = document.createElement('span');
  statusWrap.className = `tool-status ${statusInfo.className}`;
  statusWrap.appendChild(createSvgIcon(statusInfo.icon, 14));
  const statusText = document.createElement('span');
  statusText.textContent = statusInfo.label;
  statusWrap.appendChild(statusText);

  topRow.appendChild(iconBox);
  topRow.appendChild(statusWrap);

  // 卡片主體：名稱、無框中繼資訊、簡介
  const body = document.createElement('div');
  body.className = 'tool-card-body';

  const title = document.createElement('h3');
  title.className = 'tool-title';
  title.textContent = tool.name;

  const metaLine = document.createElement('div');
  metaLine.className = 'tool-meta';

  const categorySpan = document.createElement('span');
  categorySpan.className = 'tool-category-text';
  categorySpan.textContent = category;

  const sep = document.createElement('span');
  sep.setAttribute('aria-hidden', 'true');
  sep.textContent = '·';

  const dateSpan = document.createElement('span');
  dateSpan.className = 'tool-date tabular-nums';
  dateSpan.textContent = tool.createdAt || '—';

  metaLine.appendChild(categorySpan);
  metaLine.appendChild(sep);
  metaLine.appendChild(dateSpan);

  if (tool.featured) {
    const featSep = document.createElement('span');
    featSep.setAttribute('aria-hidden', 'true');
    featSep.textContent = '·';
    const featSpan = document.createElement('span');
    featSpan.className = 'tool-featured-text';
    featSpan.textContent = '精選推薦';
    metaLine.appendChild(featSep);
    metaLine.appendChild(featSpan);
  }

  const desc = document.createElement('p');
  desc.className = 'tool-desc';
  desc.textContent = tool.description || '';

  body.appendChild(title);
  body.appendChild(metaLine);
  body.appendChild(desc);

  // 搜尋關鍵字（無框文字連結，點擊可直接篩選）
  if (Array.isArray(tool.tags) && tool.tags.length > 0) {
    const tagsRow = document.createElement('div');
    tagsRow.className = 'tool-tags';
    tagsRow.setAttribute('aria-label', '關鍵字標籤');

    tool.tags.slice(0, 4).forEach((tagText, index) => {
      if (index > 0) {
        const dot = document.createElement('span');
        dot.className = 'tool-tag-sep';
        dot.setAttribute('aria-hidden', 'true');
        dot.textContent = '/';
        tagsRow.appendChild(dot);
      }

      const tagBtn = document.createElement('button');
      tagBtn.type = 'button';
      tagBtn.className = 'tool-tag-btn';
      tagBtn.textContent = `#${String(tagText)}`;
      tagBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        if (typeof options.onTagClick === 'function') {
          options.onTagClick(String(tagText));
        }
      });
      tagsRow.appendChild(tagBtn);
    });

    body.appendChild(tagsRow);
  }

  // 卡片底部：分隔線 + 開始使用按鈕
  const footer = document.createElement('div');
  footer.className = 'tool-card-footer';

  const actionLink = document.createElement('a');
  actionLink.className = 'tool-launch-btn';
  actionLink.href = safeHref;

  const actionLabel = document.createElement('span');
  actionLabel.textContent = tool.status === 'coming-soon' ? '查看規劃' : '開始使用';
  actionLink.appendChild(actionLabel);
  actionLink.appendChild(createSvgIcon('arrow-right', 16));

  footer.appendChild(actionLink);

  card.appendChild(topRow);
  card.appendChild(body);
  card.appendChild(footer);

  // 點擊卡片本身也可導向對應工具（避免影響標籤按鈕點擊）
  card.addEventListener('click', (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest('a, button')) {
      return;
    }
    window.location.href = safeHref;
  });

  return card;
}
