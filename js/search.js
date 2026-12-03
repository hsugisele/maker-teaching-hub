/**
 * search.js
 * 提供工具即時搜尋、分類篩選與排序邏輯
 */

/**
 * 依據關鍵字、分類與精選條件篩選工具清單
 * 支援比對：工具名稱、工具描述、工具分類、關鍵字 tags
 *
 * @param {Array<Object>} tools
 * @param {{ query?: string, category?: string, featuredOnly?: boolean }} criteria
 * @returns {Array<Object>}
 */
export function filterTools(tools, criteria = {}) {
  const query = (criteria.query || '').trim().toLowerCase();
  const category = criteria.category || 'all';
  const featuredOnly = Boolean(criteria.featuredOnly);

  return tools.filter((tool) => {
    if (featuredOnly && !tool.featured) {
      return false;
    }

    if (category !== 'all' && tool.category !== category) {
      return false;
    }

    if (!query) {
      return true;
    }

    const nameMatch = String(tool.name || '').toLowerCase().includes(query);
    const descMatch = String(tool.description || '').toLowerCase().includes(query);
    const categoryMatch = String(tool.category || '').toLowerCase().includes(query);
    const tagsMatch = Array.isArray(tool.tags)
      ? tool.tags.some((tag) => String(tag).toLowerCase().includes(query))
      : false;

    return nameMatch || descMatch || categoryMatch || tagsMatch;
  });
}

/**
 * 依據指定排序規則排序工具清單
 * - featured：精選工具優先，其次依建立日期由新到舊
 * - newest：依建立日期 (createdAt) 由新到舊排序
 * - name：依工具名稱筆畫/字母順序排列
 *
 * @param {Array<Object>} tools
 * @param {'featured' | 'newest' | 'name'} sortBy
 * @returns {Array<Object>}
 */
export function sortTools(tools, sortBy = 'featured') {
  const copy = [...tools];

  copy.sort((a, b) => {
    const timeA = Date.parse(a.createdAt || '') || 0;
    const timeB = Date.parse(b.createdAt || '') || 0;

    if (sortBy === 'newest') {
      if (timeB !== timeA) return timeB - timeA;
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant');
    }

    if (sortBy === 'name') {
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant');
    }

    // 預設 featured：精選工具優先，其次依最新建立日期，最後依正常上線優先
    const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    if (featDiff !== 0) return featDiff;
    if (timeB !== timeA) return timeB - timeA;
    return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant');
  });

  return copy;
}
