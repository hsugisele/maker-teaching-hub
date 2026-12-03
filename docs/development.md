# 本機開發說明（Development Guide）

## 1. 技術架構

入口網站第一階段採用原生前端技術：

- **HTML5**：語意化結構（`header`、`main`、`section`、`article`、`footer`）。
- **CSS3**：分離為 `css/style.css` 與 `css/responsive.css`，並使用 CSS Custom Properties 統一管理色彩。
- **JavaScript ES6+ Modules**：拆分 `js/main.js`、`js/tools.js`、`js/search.js`。

## 2. 本機啟動方式

因入口首頁需透過 `fetch('./data/tools.json')` 動態讀取 JSON，請勿直接以 `file://` 雙擊開啟，建議使用以下任一方式啟動本機靜態伺服器：

### 方式一：使用 Node / Vite（專案內建）

```bash
npm install
npm run dev
```

### 方式二：使用 Python 內建伺服器

```bash
python3 -m http.server 8080
```

## 3. 程式碼品質與安全性原則

1. **禁止於渲染 JSON 時使用 `innerHTML`**：所有源自 `tools.json` 的文字皆須透過 `textContent` 插入 DOM，連結路徑則經 `resolveSafeToolUrl()` 驗證。
2. **相對路徑規範**：入口首頁使用 `./` 開頭路徑，工具子網站返回首頁使用 `../../index.html`，禁止假設網站位於網域根目錄 `/` 。
3. **樣式與變數隔離**：各 `tools/<tool-name>/` 資料夾內的 CSS 與 JS 不得依賴入口首頁樣式，也不得互相共用全域變數。
