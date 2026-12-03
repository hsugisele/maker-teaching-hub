# GitHub Pages 部署指南（Deployment Guide）

本專案支援以 Repository 根目錄 `/(root)` 直接透過 GitHub Pages 發布，無需額外建置步驟。

## 1. 事前檢查

- 確認根目錄已包含 `.nojekyll` 檔案，避免 GitHub Pages 忽略特殊資料夾或套用 Jekyll。
- 確認 `index.html` 中所有資源引用皆使用相對路徑（例如 `./css/style.css`、`./js/main.js`、`./data/tools.json`）。
- 確認每個工具網站的返回連結皆為相對路徑（例如 `../../index.html`）。

## 2. GitHub Pages 設定步驟

1. 將專案推送至 GitHub Repository（建議名稱：`maker-teaching-hub`）的 `main` 分支：

   ```bash
   git add .
   git commit -m "Initialize Phase 1 maker-teaching-hub portal"
   git push origin main
   ```

2. 前往 GitHub Repository 的 **Settings → Pages**。
3. 在 **Build and deployment** 區段設定：
   - **Source**：`Deploy from a branch`
   - **Branch**：`main`
   - **Folder**：`/(root)`
4. 點擊 **Save** 後等待約 1～2 分鐘，即可透過以下網址存取：
   - 入口首頁：`https://<yourname>.github.io/maker-teaching-hub/`
   - 幸運抽獎系統：`https://<yourname>.github.io/maker-teaching-hub/tools/lottery/`
   - 打字練習系統：`https://<yourname>.github.io/maker-teaching-hub/tools/typing/`
   - 雷射切割吊牌設計：`https://<yourname>.github.io/maker-teaching-hub/tools/laser-tag/`

## 3. 若使用 Vite 建置輸出至 `dist/`

若未來改採 GitHub Actions 部署 `dist/`，`npm run build` 已設定自動將 `data/`、`assets/` 與 `tools/` 一併複製至 `dist/`，確保所有獨立工具子網站可同步發布。
