# 新增與搬移教學工具指南（Adding & Migrating Tools）

## 一、新增全新教學工具

未來每開發一個新的教學網站，不需要建立新的 Repository，請依以下步驟加入：

### Step 1：建立獨立工具資料夾

於 `tools/` 目錄下建立新資料夾（可複製 `tools/future-tool/` 作為起點），例如：

```text
tools/python-practice/
├── index.html
├── css/
├── js/
└── assets/
```

### Step 2：加入返回教學平台連結

在工具頁面適當位置加入相對連結：

```html
<a href="../../index.html">← 返回教學平台</a>
```

### Step 3：更新 `data/tools.json`

於 `data/tools.json` 陣列中新增一筆設定（分類會自動由 JSON 產生）：

```json
{
  "id": "python-practice",
  "name": "Python 程式練習",
  "description": "Python 程式基礎學習與練習",
  "category": "程式教育",
  "icon": "code",
  "path": "tools/python-practice/",
  "status": "active",
  "featured": false,
  "createdAt": "2027-01-01",
  "tags": ["Python", "程式設計", "練習"]
}
```

支援的 `icon` 名稱：`ticket`、`keyboard`、`scan-line`、`cpu`、`code`、`eye`、`wrench`。  
支援的 `status` 值：`active`、`development`、`maintenance`、`coming-soon`。

### Step 4：本機測試與推送

確認獨立網址及首頁卡片連結皆正常運作後，推送至 `main` 分支即可自動部署。

---

## 二、搬移既有三個網站（第二階段）

1. **保留原 Repository 作為備份**，勿將原專案 `.git` 資料夾複製進入 `tools/`。
2. 將原專案檔案完整複製至對應資料夾（`tools/lottery/`、`tools/typing/`、`tools/laser-tag/`）。
3. 檢查原專案內 HTML/CSS/JS/圖片路徑，將 `/` 開頭的絕對路徑調整為相對路徑（`./`）。
4. 測試各網站原有功能完全正常，並確認透過入口卡片與直接網址皆能開啟。
