# 生活科技數位教學平台（My Teaching Hub / `maker-teaching-hub`）

個人生活科技數位教學工具整合平台，採用 **Monorepo（單一 Repository、多個獨立網站）** 與 **JSON 動態工具管理** 架構，集中管理、開發與發布各類國中生活科技與資訊科技教學網站。

## 目錄結構

```text
maker-teaching-hub/
├── index.html          # 入口網站首頁
├── README.md           # 專案說明文件
├── .nojekyll            # 停用 GitHub Pages Jekyll 處理
├── css/
│   ├── style.css       # 主視覺與版面樣式
│   └── responsive.css  # 平板與手機響應式樣式
├── js/
│   ├── main.js         # 入口首頁控制器
│   ├── tools.js        # JSON 讀取、動態分類與安全 DOM 渲染
│   └── search.js       # 即時搜尋、分類篩選與排序邏輯
├── data/
│   └── tools.json      # 教學工具動態管理資料
├── assets/
│   ├── images/         # 平台共用圖片
│   ├── icons/          # 平台共用圖示
│   └── fonts/          # 平台共用字型
├── tools/
│   ├── lottery/        # 幸運抽獎系統（獨立網站）
│   ├── typing/         # 打字練習系統（獨立網站）
│   ├── laser-tag/      # 雷射切割吊牌設計（獨立網站）
│   └── future-tool/    # 未來新增工具標準範本
└── docs/
    ├── development.md  # 本機開發與規範說明
    ├── deployment.md   # GitHub Pages 部署指南
    └── adding-tools.md # 新增與搬移教學工具指南
```

## 核心特色

- **純靜態原生架構**：入口首頁以 HTML5 + CSS3 + ES6+ JavaScript 建置，不依賴後端伺服器即可運作。
- **JSON 動態驅動**：工具卡片、分類導覽、精選項目與狀態標示皆由 `data/tools.json` 即時讀取產生。
- **子網站高度獨立**：每個教學工具保有獨立的 `index.html`、CSS 與 JS，可單獨透過網址開啟而不互相干擾。
- **GitHub Pages 相容**：全面採用 `./` 與 `../../` 相對路徑，可直接部署於 Project Site 子目錄（如 `/maker-teaching-hub/`）。

## 延伸閱讀

- [本機開發說明](docs/development.md)
- [GitHub Pages 部署指南](docs/deployment.md)
- [新增與搬移工具操作指南](docs/adding-tools.md)
