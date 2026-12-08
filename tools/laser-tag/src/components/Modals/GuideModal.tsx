import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import { MAX_DIMENSION_MM, MIN_DIMENSION_MM } from '../../data/constants';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

interface TutorialStep {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  summary: string;
  highlights: string[];
  tip: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'brush-draw',
    number: '01',
    shortTitle: '畫筆手繪',
    title: '在繪圖室用畫筆手繪圖案',
    summary: '開啟「自訂圖案繪圖室」使用畫筆自由繪製手繪線條，亦可搭配貝茲曲線編修或油漆桶填色，完成後加入畫布。',
    highlights: [
      '畫筆筆觸會自動平滑並轉為純向量雕刻路徑（支援調整筆刷粗細）。',
      '若繪製封閉輪廓，可用「油漆桶」填入實心區域，或切換「編輯曲線」微調節點。',
    ],
    tip: '點擊「完成加入畫布」後，手繪圖案即可像一般向量元件自由縮放與旋轉。',
  },
  {
    id: 'text-layout',
    number: '02',
    shortTitle: '加入文字',
    title: '加入文字並搭配手繪圖案排版',
    summary: '在「文字」分頁輸入中英文內容（如「LUCKY」），選取字型與粗斜體、微調字距，與手繪圖案排成理想構圖。',
    highlights: [
      '內建辰宇落雁體、手寫體、書法、圓體等可商用字型，也支援匯入 .ttf / .otf 字檔。',
      '切換粗體、斜體或調整字距後，文字仍保留完整向量外框產生與路徑匯出能力。',
    ],
    tip: '使用畫布拖曳或鍵盤方向鍵（每次 0.5 mm），可快速對齊文字與手繪圖案中心。',
  },
  {
    id: 'auto-contour',
    number: '03',
    shortTitle: '一鍵外框',
    title: '框選文字與手繪圖案一鍵產生圓滑外框',
    summary: '於畫布拖曳框選「筆刷手繪圖案＋文字」，再點擊「一鍵產生圓滑外框」，立即依兩者外型生成貼合的雷射切割曲線。',
    highlights: [
      '支援滑鼠框選或按住 Shift 多選圖案與文字，合併計算連續不中斷的圓滑外框。',
      '產生外框時會自動在上方保留 3 mm 預設吊孔與圓弧保護外緣。',
    ],
    tip: '若只要依單一上傳圖片或文字產生外框，在左側新增面板也能直接一鍵生成。',
  },
  {
    id: 'hole-relocate',
    number: '04',
    shortTitle: '更改吊孔',
    title: '自由更改吊孔位置並重繪圓弧外框',
    summary: '將畫布上的藍色吊孔拖曳到自訂位置（例如移至左上角），再點擊「依目前吊孔重繪圖文外框」，外框會依新吊孔自動重塑圓弧。',
    highlights: [
      '原上方多餘的吊孔凸耳會自動收合貼齊圖案，並在新的吊孔周圍長出平滑圓弧保護邊。',
      '吊孔邊緣建議距離外框與雕刻圖文至少 1.5 mm，系統會即時進行安全邊距檢查。',
    ],
    tip: '即使使用「圓形、御守」等預設外框，移動吊孔後也能一鍵依原外框修正吊孔凸耳弧度。',
  },
  {
    id: 'library-size',
    number: '05',
    shortTitle: '圖案與尺寸',
    title: '17 類可商用圖案庫與成品尺寸設定',
    summary: `左側「圖案」分頁提供 17 大類共 340 款原創可商用圖案，亦可上傳自訂圖片一鍵轉外框；成品尺寸上限為 ${MAX_DIMENSION_MM} × ${MAX_DIMENSION_MM} mm。`,
    highlights: [
      '包含花草、多肉、節慶、可愛動物及運動球類／競技賽跑／獎盃裝備等 17 類純向量圖案。',
      `右側面板可自訂寬高（${MIN_DIMENSION_MM} ～ ${MAX_DIMENSION_MM} mm）或切換貝茲繪圖筆手動拉線。`,
    ],
    tip: '系統不強制限制圖案超出外框，方便設計者依需求保留特殊邊緣切割效果。',
  },
  {
    id: 'export-svg',
    number: '06',
    shortTitle: '分層匯出',
    title: '確認三大雷雕圖層並匯出 SVG',
    summary: '以完成的「手繪圖案＋文字＋新吊孔外框」成品點擊「下載 SVG」，即依 1:1 mm 實體比例分層輸出並將文字轉為向量 Path。',
    highlights: [
      'CUT（紅）：貼合外框切割 · HOLE（藍）：新位置吊孔切割 · ENGRAVE（黑）：手繪與文字雕刻。',
      '可於匯出視窗自訂各圖層對應雷雕機的線條顏色與線寬。',
    ],
    tip: '搭配「存為 JSON」可隨時保存設計進度，日後載入繼續微調外框或吊孔。',
  },
];

const STEP_DURATION_MS = 5600;

const CAT_OUTLINE_PATH =
  'M 140 128 C 134 114, 134 102, 144 106 C 152 110, 158 118, 162 120 C 167 119, 173 119, 178 120 C 182 118, 188 110, 196 106 C 206 102, 206 114, 200 128 C 208 138, 208 158, 194 168 C 182 175, 158 175, 146 168 C 132 158, 132 138, 140 128 Z';

const CONTOUR_TOP_HOLE_PATH =
  'M 170 74 C 183 74, 190 83, 195 92 C 206 90, 218 96, 220 114 C 224 128, 234 138, 232 154 C 231 168, 239 184, 240 202 C 241 220, 228 229, 206 229 L 134 229 C 112 229, 99 220, 100 202 C 101 184, 109 168, 108 154 C 106 138, 116 128, 120 114 C 122 96, 134 90, 145 92 C 150 83, 157 74, 170 74 Z';

const CONTOUR_LEFT_HOLE_PATH =
  'M 170 104 C 182 104, 192 92, 206 94 C 218 96, 222 108, 221 124 C 226 136, 234 144, 232 158 C 231 172, 239 184, 240 202 C 241 220, 228 229, 206 229 L 134 229 C 112 229, 99 220, 100 202 C 101 184, 106 168, 104 152 C 92 142, 88 128, 90 112 C 92 96, 108 92, 122 100 C 132 92, 146 92, 156 98 C 161 102, 165 104, 170 104 Z';

function AnimatedCursor({ className }: { className: string }) {
  return (
    <g className={className} pointerEvents="none">
      <circle
        cx="0"
        cy="0"
        r="9.5"
        fill="none"
        stroke="#2563EB"
        strokeWidth="1.5"
        opacity="0.35"
      />
      <path
        d="M 0 0 L 0 18 L 4.5 14 L 8 21 L 11 19.5 L 7.5 12.5 L 13 12 Z"
        fill="#0F172A"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </g>
  );
}

function AnimatedTouchTap({ className }: { className: string }) {
  return (
    <g className={className} pointerEvents="none">
      <circle
        cx="0"
        cy="0"
        r="14"
        fill="rgba(37, 99, 235, 0.14)"
        stroke="#2563EB"
        strokeWidth="1.5"
      />
      <circle
        cx="0"
        cy="0"
        r="5.5"
        fill="#2563EB"
        opacity="0.88"
        stroke="#FFFFFF"
        strokeWidth="1.5"
      />
    </g>
  );
}

function BrushCatMotif({ animated = false }: { animated?: boolean }) {
  return (
    <g>
      <path
        d={CAT_OUTLINE_PATH}
        fill="none"
        stroke="#0F172A"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? 'tut-cat-outline' : undefined}
      />
      <g className={animated ? 'tut-cat-details' : undefined}>
        {/* Inner ears (filled via bucket / brush) */}
        <path d="M 142 121 L 144 111 L 152 118 Z" fill="#0F172A" />
        <path d="M 198 121 L 196 111 L 188 118 Z" fill="#0F172A" />
        {/* Happy curved eyes */}
        <path
          d="M 150 142 Q 156 135 162 142"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M 178 142 Q 184 135 190 142"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Nose & smile */}
        <circle cx="170" cy="148" r="2.6" fill="#0F172A" />
        <path
          d="M 162 153 Q 166 158 170 153 Q 174 158 178 153"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Whiskers */}
        <path
          d="M 124 143 L 137 146 M 124 153 L 137 152 M 216 143 L 203 146 M 216 153 L 203 152"
          fill="none"
          stroke="#0F172A"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function LuckyTextMotif({ animated = false }: { animated?: boolean }) {
  return (
    <text
      x="170"
      y="209"
      textAnchor="middle"
      fontSize="23"
      fontWeight="800"
      letterSpacing="0.16em"
      fill="#0F172A"
      className={animated ? 'tut-text-bold-spread' : undefined}
    >
      LUCKY
    </text>
  );
}

function TutorialStageVisual({ stepIndex }: { stepIndex: number }) {
  return (
    <svg
      viewBox="0 0 540 330"
      className="h-full w-full select-none"
      role="img"
      aria-label={`步驟 ${stepIndex + 1} 動畫示範：${TUTORIAL_STEPS[stepIndex].title}`}
    >
      <defs>
        <pattern id="tut-dot-grid" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="1" fill="#CBD5E1" />
        </pattern>
      </defs>

      {/* Studio Background */}
      <rect width="540" height="330" fill="#F8FAFC" />
      <rect width="540" height="330" fill="url(#tut-dot-grid)" />

      {/* Mini Studio Window Frame */}
      <rect x="14" y="12" width="512" height="306" rx="12" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
      <line x1="14" y1="42" x2="526" y2="42" stroke="#E2E8F0" strokeWidth="1" />
      <circle cx="32" cy="27" r="4" fill="#CBD5E1" />
      <circle cx="46" cy="27" r="4" fill="#CBD5E1" />
      <circle cx="60" cy="27" r="4" fill="#CBD5E1" />
      <text x="80" y="31" fontSize="11" fontWeight="600" fill="#475569">
        {TUTORIAL_STEPS[stepIndex].number}. {TUTORIAL_STEPS[stepIndex].title}
      </text>

      {/* STEP 0: Brush Drawing in Pattern Studio */}
      {stepIndex === 0 && (
        <g>
          {/* Left Drawing Canvas */}
          <rect x="28" y="54" width="284" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
          {/* Floating Studio Toolbar */}
          <rect x="44" y="64" width="252" height="26" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
          <rect x="49" y="68" width="46" height="18" rx="4" fill="#0F172A" />
          <text x="72" y="80" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#FFFFFF">畫筆</text>
          <rect x="100" y="68" width="60" height="18" rx="4" fill="#F8FAFC" />
          <text x="130" y="80" textAnchor="middle" fontSize="8.5" fill="#475569">貝茲曲線</text>
          <rect x="165" y="68" width="48" height="18" rx="4" fill="#EFF6FF" stroke="#BFDBFE" />
          <text x="189" y="80" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#1D4ED8">油漆桶</text>
          <rect x="218" y="68" width="48" height="18" rx="4" fill="#F8FAFC" />
          <text x="242" y="80" textAnchor="middle" fontSize="8.5" fill="#475569">橡皮擦</text>

          {/* Animated Brush Cat Drawing */}
          <BrushCatMotif animated />

          {/* Selection Box Appears Once Committed */}
          <g className="tut-commit-box">
            <rect
              x="116"
              y="98"
              width="108"
              height="82"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <rect x="112.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="220.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="112.5" y="176.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="220.5" y="176.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <text x="170" y="288" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#047857">
              ✓ 已將手繪向量圖案加入畫布
            </text>
          </g>

          {/* Right Control Panel */}
          <rect x="324" y="54" width="188" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="338" y="75" fontSize="10.2" fontWeight="700" fill="#0F172A">素材工具箱 · 繪圖室</text>

          <text x="338" y="100" fontSize="9.5" fill="#64748B">筆刷粗細：1.4 mm</text>
          <rect x="338" y="109" width="160" height="6" rx="3" fill="#E2E8F0" />
          <rect x="338" y="109" width="72" height="6" rx="3" fill="#0F172A" />
          <circle cx="410" cy="112" r="6" fill="#0F172A" />

          <rect x="338" y="132" width="160" height="52" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="348" y="150" fontSize="9.5" fontWeight="600" fill="#334155">手繪 ＋ 填色工作流</text>
          <text x="348" y="166" fontSize="8.8" fill="#64748B">1. 畫筆繪出可愛貓咪外型</text>
          <text x="348" y="178" fontSize="8.8" fill="#64748B">2. 油漆桶填滿內耳與鼻子</text>

          <rect x="338" y="198" width="160" height="36" rx="7" fill="#EFF6FF" stroke="#BFDBFE" />
          <text x="348" y="214" fontSize="8.8" fontWeight="600" fill="#1E3A8A">貝茲曲線筆（可編修節點）</text>
          <text x="348" y="226" fontSize="8.5" fill="#3B82F6">封閉前亦可拖拉控制柄調整</text>

          <rect x="338" y="250" width="160" height="32" rx="7" fill="#059669" />
          <text x="418" y="270" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#FFFFFF">
            完成加入畫布
          </text>

          <AnimatedCursor className="tut-cursor-step1" />
        </g>
      )}

      {/* STEP 1: Add Text Under Brush Drawing */}
      {stepIndex === 1 && (
        <g>
          {/* Left Canvas with Brush Cat Already Placed */}
          <rect x="28" y="54" width="284" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
          <BrushCatMotif />

          {/* Added Text Box Below Brush Cat */}
          <g className="tut-text-add">
            <rect
              x="108"
              y="182"
              width="124"
              height="38"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <rect x="104.5" y="178.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="228.5" y="178.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="104.5" y="216.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="228.5" y="216.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <LuckyTextMotif animated />
          </g>

          <text x="170" y="288" textAnchor="middle" fontSize="9.5" fill="#64748B">
            將文字排在筆刷手繪圖案下方，準備產生外框
          </text>

          {/* Right Typography Panel */}
          <rect x="324" y="54" width="188" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="338" y="75" fontSize="10.2" fontWeight="700" fill="#0F172A">素材工具箱 · 文字排版</text>

          <text x="338" y="96" fontSize="9" fill="#64748B">文字內容</text>
          <rect x="338" y="102" width="160" height="24" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="348" y="118" fontSize="10" fontWeight="700" fill="#0F172A">LUCKY</text>

          <text x="338" y="142" fontSize="9" fill="#64748B">字距調整</text>
          <rect x="338" y="159" width="160" height="6" rx="3" fill="#E2E8F0" />
          <rect x="338" y="159" width="66" height="6" rx="3" fill="#2563EB" />
          <circle cx="368" cy="162" r="6" fill="#0F172A" className="tut-slider-thumb" />

          {/* Bold / Italic / Align */}
          <rect x="338" y="185" width="48" height="26" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
          <rect x="338" y="185" width="48" height="26" rx="6" fill="#0F172A" className="tut-bold-btn-active" />
          <text x="362" y="202" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#475569">粗體 B</text>
          <text x="362" y="202" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#FFFFFF" className="tut-bold-btn-active">粗體 B</text>

          <rect x="392" y="185" width="48" height="26" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="416" y="202" textAnchor="middle" fontSize="9.5" fill="#334155">斜體 I</text>

          <rect x="446" y="185" width="52" height="26" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="472" y="202" textAnchor="middle" fontSize="9.5" fill="#334155">置中</text>

          <text x="338" y="232" fontSize="8.8" fill="#64748B">字型：Plus Jakarta Sans / 辰宇落雁</text>

          <rect x="338" y="250" width="160" height="32" rx="7" fill="#0F172A" />
          <text x="418" y="270" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#FFFFFF">
            加入文字到畫布
          </text>

          <AnimatedCursor className="tut-cursor-step2" />
        </g>
      )}

      {/* STEP 2: Multi-Select Brush + Text -> One-Click Smooth Contour */}
      {stepIndex === 2 && (
        <g>
          {/* Left Canvas */}
          <rect x="28" y="54" width="284" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />

          {/* Generated Red Smooth Contour (CUT) */}
          <path
            d={CONTOUR_TOP_HOLE_PATH}
            fill="#FFFFFF"
            stroke="#DC2626"
            strokeWidth="2.6"
            strokeLinejoin="round"
            className="tut-contour-draw-a"
          />

          {/* Generated Top Keyring Hole (HOLE) */}
          <g className="tut-hole-appear-a">
            <circle cx="170" cy="88" r="6.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2.4" />
            <text x="184" y="91" fontSize="8.8" fontWeight="700" fill="#2563EB">3mm 吊孔</text>
          </g>

          {/* Brush Cat + Text */}
          <BrushCatMotif />
          <LuckyTextMotif />

          {/* Marquee Drag Box */}
          <rect
            x="98"
            y="94"
            width="144"
            height="134"
            rx="4"
            fill="rgba(37, 99, 235, 0.08)"
            stroke="#2563EB"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className="tut-marquee-box"
          />

          {/* Combined Selection Bounding Box */}
          <g className="tut-multi-select-box">
            <rect
              x="102"
              y="98"
              width="136"
              height="124"
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.3"
              strokeDasharray="3 2"
            />
            <rect x="98.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="234.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="98.5" y="218.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
            <rect x="234.5" y="218.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
          </g>

          <text x="170" y="288" textAnchor="middle" fontSize="9.5" fill="#475569">
            框選「手繪圖案＋文字」合併產生貼合外型曲線
          </text>

          {/* Right Multi-Select Action Panel */}
          <rect x="324" y="54" width="188" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="338" y="75" fontSize="10.2" fontWeight="700" fill="#0F172A">屬性設定面板 · 多選操作</text>

          <rect x="338" y="90" width="160" height="44" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="348" y="108" fontSize="9.5" fontWeight="600" fill="#0F172A">已選取 2 個物件</text>
          <text x="348" y="124" fontSize="8.8" fill="#64748B">• 筆刷手繪圖案 · 文字 LUCKY</text>

          <text x="338" y="156" fontSize="9" fill="#64748B">外框留白邊距：2.5 mm</text>
          <rect x="338" y="164" width="160" height="5" rx="2.5" fill="#E2E8F0" />
          <rect x="338" y="164" width="78" height="5" rx="2.5" fill="#0F172A" />

          {/* Primary Action Button */}
          <rect x="338" y="190" width="160" height="32" rx="7" fill="#0F172A" />
          <rect x="338" y="190" width="160" height="32" rx="7" fill="#2563EB" className="tut-btn-pulse-step3" />
          <text x="418" y="210" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#FFFFFF">
            一鍵產生圓滑外框
          </text>

          <g className="tut-hole-appear-a">
            <rect x="338" y="236" width="160" height="46" rx="7" fill="#ECFDF5" stroke="#6EE7B7" />
            <text x="348" y="255" fontSize="9.5" fontWeight="700" fill="#065F46">✓ 圓滑外框已生成</text>
            <text x="348" y="271" fontSize="8.6" fill="#047857">自動附帶上方 3 mm 吊孔</text>
          </g>

          <AnimatedCursor className="tut-cursor-step3" />
        </g>
      )}

      {/* STEP 3: Drag Keyring Hole to New Position & Reshape Contour */}
      {stepIndex === 3 && (
        <g>
          {/* Left Canvas */}
          <rect x="28" y="54" width="284" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />

          {/* Previous Contour (fades out once regenerated) */}
          <path
            d={CONTOUR_TOP_HOLE_PATH}
            fill="#FFFFFF"
            stroke="#DC2626"
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="tut-old-contour-fade"
          />

          {/* Ghost Dashed Hint of Old Contour while dragging */}
          <path
            d={CONTOUR_TOP_HOLE_PATH}
            fill="none"
            stroke="#DC2626"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            className="tut-old-contour-dashed"
          />

          {/* New Reshaped Contour with Circular Arc around Relocated Upper-Left Hole */}
          <path
            d={CONTOUR_LEFT_HOLE_PATH}
            fill="#FFFFFF"
            stroke="#DC2626"
            strokeWidth="2.6"
            strokeLinejoin="round"
            className="tut-new-contour-draw-b"
          />

          {/* Cat + Text stay crisp inside */}
          <BrushCatMotif />
          <LuckyTextMotif />

          {/* Relocating Blue Hole: (170, 88) -> (106, 116) */}
          <g className="tut-hole-relocate">
            <circle cx="170" cy="88" r="14" fill="rgba(37, 99, 235, 0.08)" stroke="#93C5FD" strokeWidth="1.2" strokeDasharray="3 2" />
            <circle cx="170" cy="88" r="6.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2.5" />
            <line x1="160" y1="88" x2="180" y2="88" stroke="#2563EB" strokeWidth="1" />
            <line x1="170" y1="78" x2="170" y2="98" stroke="#2563EB" strokeWidth="1" />
          </g>

          {/* Status Callout Under Artwork */}
          <g className="tut-hole-warn-banner">
            <rect x="50" y="250" width="240" height="32" rx="7" fill="#FFFBEB" stroke="#FCD34D" />
            <text x="170" y="270" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#B45309">
              已拖曳吊孔至左上角 · 點擊右側重繪圓弧外框
            </text>
          </g>

          <g className="tut-hole-done-banner">
            <rect x="50" y="250" width="240" height="32" rx="7" fill="#ECFDF5" stroke="#6EE7B7" />
            <text x="170" y="270" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#047857">
              ✓ 已依新吊孔重繪圓弧保護外框（安全邊距 ≥ 1.5 mm）
            </text>
          </g>

          {/* Right Hole Control Panel */}
          <rect x="324" y="54" width="188" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="338" y="75" fontSize="10.2" fontWeight="700" fill="#0F172A">屬性設定面板 · 吊孔設定</text>

          <rect x="338" y="90" width="76" height="34" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="346" y="103" fontSize="8" fill="#64748B">X 座標</text>
          <text x="346" y="117" fontSize="9.5" fontWeight="700" fill="#0F172A">16.5 mm</text>

          <rect x="422" y="90" width="76" height="34" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="430" y="103" fontSize="8" fill="#64748B">Y 座標</text>
          <text x="430" y="117" fontSize="9.5" fontWeight="700" fill="#0F172A">14.0 mm</text>

          <rect x="338" y="136" width="160" height="48" rx="7" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="348" y="154" fontSize="9" fontWeight="600" fill="#334155">吊孔直徑：3.0 mm</text>
          <text x="348" y="170" fontSize="8.5" fill="#64748B">移動吊孔後可自動修正外框弧度</text>

          {/* Regenerate Contour Button */}
          <rect x="338" y="198" width="160" height="32" rx="7" fill="#2563EB" />
          <text x="418" y="218" textAnchor="middle" fontSize="9.8" fontWeight="600" fill="#FFFFFF">
            依目前吊孔重繪圖文外框
          </text>

          <text x="338" y="252" fontSize="8.8" fill="#64748B">• 原頂部凸耳自動收合貼齊耳朵</text>
          <text x="338" y="268" fontSize="8.8" fill="#64748B">• 左上吊孔周圍生成平滑圓弧邊</text>

          <AnimatedCursor className="tut-cursor-step4" />
        </g>
      )}

      {/* STEP 4: Built-in 14 Categories, Custom Image Contour & 100mm Cap */}
      {stepIndex === 4 && (
        <g>
          {/* Left Symbol Drawer */}
          <rect x="28" y="54" width="144" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="40" y="75" fontSize="9.8" fontWeight="700" fill="#0F172A">素材工具箱 · 圖案庫</text>
          <rect x="40" y="84" width="120" height="22" rx="5" fill="#F1F5F9" />
          <text x="100" y="98" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#1E293B">
            新年 · 對話框 · 可愛動物
          </text>

          <rect x="40" y="116" width="56" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
          <circle cx="68" cy="138" r="9" fill="none" stroke="#0F172A" strokeWidth="1.6" />
          <path d="M 63 130 L 61 124 L 67 129 M 73 130 L 75 124 L 69 129" fill="none" stroke="#0F172A" strokeWidth="1.5" />
          <text x="68" y="163" textAnchor="middle" fontSize="8.5" fill="#475569">可愛動物</text>

          <rect x="102" y="116" width="56" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
          <path d="M 118 130 H 142 V 146 H 132 L 126 151 V 146 H 118 Z" fill="none" stroke="#0F172A" strokeWidth="1.5" />
          <text x="130" y="163" textAnchor="middle" fontSize="8.5" fill="#475569">對話框</text>

          <rect x="40" y="178" width="56" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
          <rect x="59" y="191" width="18" height="22" rx="3" fill="none" stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="68" cy="202" r="3" fill="none" stroke="#0F172A" strokeWidth="1.4" />
          <text x="68" y="225" textAnchor="middle" fontSize="8.5" fill="#475569">新年節慶</text>

          <rect x="102" y="178" width="56" height="54" rx="7" fill="#EFF6FF" stroke="#3B82F6" />
          <path d="M 130 192 L 135 202 L 146 203 L 138 210 L 140 220 L 130 215 L 120 220 L 122 210 L 114 203 L 125 202 Z" fill="none" stroke="#1D4ED8" strokeWidth="1.5" />
          <text x="130" y="226" textAnchor="middle" fontSize="8.2" fontWeight="600" fill="#1E3A8A">上傳圖片</text>

          {/* Ghost dragged upload card */}
          <g className="tut-upload-card-pulse" pointerEvents="none">
            <rect x="102" y="178" width="56" height="54" rx="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.6" />
            <path d="M 130 192 L 135 202 L 146 203 L 138 210 L 140 220 L 130 215 L 120 220 L 122 210 L 114 203 L 125 202 Z" fill="none" stroke="#0F172A" strokeWidth="1.6" />
          </g>

          <text x="100" y="264" textAnchor="middle" fontSize="8.5" fill="#64748B">每類 20 款 · 共 340 圖案</text>
          <text x="100" y="280" textAnchor="middle" fontSize="8.5" fill="#64748B">支援 SVG / PNG 匯入</text>

          {/* Middle Preview Canvas */}
          <rect x="184" y="54" width="144" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />
          <g className="tut-upload-preview">
            <path
              d="M 256 122 C 266 122, 272 132, 276 144 C 288 144, 298 152, 296 164 C 294 176, 286 184, 288 196 C 290 210, 278 220, 266 214 C 258 210, 254 210, 246 214 C 234 220, 222 210, 224 196 C 226 184, 218 176, 216 164 C 214 152, 224 144, 236 144 C 240 132, 246 122, 256 122 Z"
              fill="#FFFFFF"
              stroke="#DC2626"
              strokeWidth="2.4"
              className="tut-upload-contour"
            />
            <circle cx="256" cy="136" r="5.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2" />
            <path
              d="M 256 154 L 263 168 L 278 170 L 267 180 L 270 195 L 256 188 L 242 195 L 245 180 L 234 170 L 249 168 Z"
              fill="#0F172A"
            />
          </g>
          <text x="256" y="288" textAnchor="middle" fontSize="8.8" fontWeight="600" fill="#64748B">
            上限 100 × 100 mm
          </text>

          {/* Right Dimension & Contour Panel */}
          <rect x="340" y="54" width="172" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="352" y="75" fontSize="9.8" fontWeight="700" fill="#0F172A">屬性設定面板 · 尺寸外框</text>

          <rect x="352" y="92" width="70" height="28" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="360" y="110" fontSize="9.2" fill="#334155">寬 55 mm</text>
          <rect x="428" y="92" width="70" height="28" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
          <text x="436" y="110" fontSize="9.2" fill="#334155">高 60 mm</text>

          <rect x="352" y="132" width="146" height="44" rx="6" fill="#F8FAFC" stroke="#E2E8F0" />
          <text x="362" y="149" fontSize="8.8" fontWeight="600" fill="#334155">可選預設外框造型</text>
          <text x="362" y="164" fontSize="8.4" fill="#64748B">圓角方形 · 御守 · 貝茲繪圖筆</text>

          <rect x="352" y="190" width="146" height="32" rx="7" fill="#0F172A" />
          <text x="425" y="210" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
            一鍵產生圓滑外框
          </text>

          <text x="352" y="248" fontSize="8.5" fill="#64748B">• 全圖案均為可商用原創向量</text>
          <text x="352" y="264" fontSize="8.5" fill="#64748B">• 成品範圍：10 ～ 100 mm</text>

          <AnimatedCursor className="tut-cursor-step5" />
        </g>
      )}

      {/* STEP 5: Exploded 3 SVG Layers of Finished Cat + LUCKY Keychain */}
      {stepIndex === 5 && (
        <g>
          {/* Exploded 3 SVG Layers View */}
          <rect x="28" y="54" width="284" height="250" rx="8" fill="#F8FAFC" stroke="#E2E8F0" />

          {/* Layer 1: CUT (New Relocated-Hole Contour) */}
          <g className="tut-layer-cut">
            <path
              d={CONTOUR_LEFT_HOLE_PATH}
              fill="rgba(220,38,38,0.05)"
              stroke="#DC2626"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <text x="170" y="246" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#DC2626">
              CUT 外框切割（依新吊孔重繪）
            </text>
          </g>

          {/* Layer 2: HOLE (Relocated Upper-Left Hole) */}
          <g className="tut-layer-hole">
            <path
              d={CONTOUR_LEFT_HOLE_PATH}
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle cx="106" cy="116" r="6.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
            <text x="86" y="88" fontSize="9.2" fontWeight="700" fill="#2563EB">
              HOLE 自訂吊孔
            </text>
          </g>

          {/* Layer 3: ENGRAVE (Brush Cat + Text) */}
          <g className="tut-layer-engrave">
            <path
              d={CONTOUR_LEFT_HOLE_PATH}
              fill="rgba(15,23,42,0.025)"
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <BrushCatMotif />
            <LuckyTextMotif />
            <text x="180" y="86" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#0F172A">
              ENGRAVE 手繪＋文字
            </text>
          </g>

          {/* Right Export Summary */}
          <rect x="324" y="54" width="188" height="250" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="338" y="76" fontSize="11" fontWeight="700" fill="#0F172A">匯出雷射加工 SVG</text>
          <text x="338" y="98" fontSize="9.2" fill="#475569">• 比例：1 單位 = 1 mm</text>
          <text x="338" y="116" fontSize="9.2" fill="#475569">• 文字自動轉為向量 Path</text>
          <text x="338" y="134" fontSize="9.2" fill="#475569">• 保留筆刷手繪與重繪外框</text>
          <text x="338" y="152" fontSize="9.2" fill="#475569">• CUT / HOLE / ENGRAVE</text>

          <rect x="338" y="176" width="160" height="32" rx="7" fill="#0F172A" />
          <text x="418" y="196" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#FFFFFF">
            確認下載 SVG
          </text>

          <g className="tut-download-card">
            <rect x="338" y="222" width="160" height="58" rx="8" fill="#ECFDF5" stroke="#6EE7B7" />
            <text x="352" y="245" fontSize="10" fontWeight="700" fill="#065F46">✓ 匯出成功</text>
            <text x="352" y="264" fontSize="9.2" fontFamily="monospace" fill="#047857">lucky-cat-keychain.svg</text>
          </g>
        </g>
      )}
    </svg>
  );
}

function MobileTutorialStageVisual({ stepIndex }: { stepIndex: number }) {
  return (
    <svg
      viewBox="0 0 340 370"
      className="h-full w-full select-none"
      role="img"
      aria-label={`手機版步驟 ${stepIndex + 1} 動畫示範：${TUTORIAL_STEPS[stepIndex].title}`}
    >
      <defs>
        <pattern id="tut-m-dot-grid" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="0.9" fill="#CBD5E1" />
        </pattern>
        <clipPath id="tut-m-screen-clip">
          <rect x="26" y="54" width="288" height="304" rx="14" />
        </clipPath>
      </defs>

      {/* Outer Backdrop */}
      <rect width="340" height="370" fill="#F8FAFC" />
      <rect width="340" height="370" fill="url(#tut-m-dot-grid)" />

      {/* Phone Outer Shell */}
      <rect x="20" y="6" width="300" height="358" rx="22" fill="#0F172A" />
      <rect x="26" y="12" width="288" height="346" rx="17" fill="#FFFFFF" />

      {/* Phone Top Speaker Pill */}
      <rect x="145" y="17" width="50" height="4.5" rx="2.25" fill="#CBD5E1" />

      {/* Mobile App TopBar */}
      <line x1="26" y1="54" x2="314" y2="54" stroke="#E2E8F0" strokeWidth="1" />

      {/* Top-Left Button: 開啟素材工具箱 (Layers Icon) */}
      <rect
        x="33"
        y="30"
        width="20"
        height="18"
        rx="4"
        fill={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '#DBEAFE' : '#F8FAFC'}
        stroke={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '#2563EB' : '#CBD5E1'}
        strokeWidth={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '1.6' : '1'}
      />
      <path
        d="M 43 33.8 L 49 36.8 L 43 39.8 L 37 36.8 Z"
        fill="none"
        stroke={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M 37 39.6 L 43 42.6 L 49 39.6"
        fill="none"
        stroke={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 37 42.4 L 43 45.4 L 49 42.4"
        fill="none"
        stroke={stepIndex === 0 || stepIndex === 1 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <text x="59" y="42.5" fontSize="9.8" fontWeight="700" fill="#0F172A">
        雷雕鑰匙圈
      </text>

      {/* TopBar Right Mobile Actions */}
      <rect x="210" y="30" width="26" height="18" rx="4" fill="#EFF6FF" stroke="#BFDBFE" />
      <text x="223" y="42" textAnchor="middle" fontSize="8" fontWeight="600" fill="#1D4ED8">教學</text>
      <rect x="240" y="30" width="42" height="18" rx="4" fill={stepIndex === 5 ? '#2563EB' : '#0F172A'} />
      <text x="261" y="42" textAnchor="middle" fontSize="8" fontWeight="600" fill="#FFFFFF">下載SVG</text>

      {/* Top-Right Button: 開啟屬性設定面板 (SlidersHorizontal Icon) */}
      <rect
        x="286"
        y="30"
        width="20"
        height="18"
        rx="4"
        fill={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#DBEAFE' : '#F8FAFC'}
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#2563EB' : '#CBD5E1'}
        strokeWidth={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '1.6' : '1'}
      />
      <line
        x1="290"
        y1="35"
        x2="302"
        y2="35"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle
        cx="294"
        cy="35"
        r="1.35"
        fill="#FFFFFF"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.1"
      />
      <line
        x1="290"
        y1="39"
        x2="302"
        y2="39"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle
        cx="299"
        cy="39"
        r="1.35"
        fill="#FFFFFF"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.1"
      />
      <line
        x1="290"
        y1="43"
        x2="302"
        y2="43"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle
        cx="293"
        cy="43"
        r="1.35"
        fill="#FFFFFF"
        stroke={stepIndex === 2 || stepIndex === 3 || stepIndex === 4 ? '#1D4ED8' : '#334155'}
        strokeWidth="1.1"
      />

      {/* Clipped Screen Viewport */}
      <g clipPath="url(#tut-m-screen-clip)">
        <rect x="26" y="54" width="288" height="304" fill="#F8FAFC" />
        <rect x="26" y="54" width="288" height="304" fill="url(#tut-m-dot-grid)" />

        {/* STEP 0: Mobile Brush Drawing Studio */}
        {stepIndex === 0 && (
          <g>
            {/* Callout for 開啟素材工具箱 */}
            <polygon points="43,54 39,59 47,59" fill="#2563EB" />
            <rect x="32" y="59" width="166" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
            <text x="115" y="71.5" textAnchor="middle" fontSize="8.3" fontWeight="700" fill="#1D4ED8">
              點左上「開啟素材工具箱」→ 繪圖室
            </text>

            {/* Floating Mobile Brush Toolbar */}
            <rect x="36" y="83" width="268" height="25" rx="7" fill="#FFFFFF" stroke="#CBD5E1" />
            <rect x="41" y="86.5" width="46" height="18" rx="4" fill="#0F172A" />
            <text x="64" y="98.5" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#FFFFFF">畫筆</text>
            <rect x="92" y="86.5" width="54" height="18" rx="4" fill="#F8FAFC" />
            <text x="119" y="98.5" textAnchor="middle" fontSize="8.5" fill="#475569">貝茲曲線</text>
            <rect x="151" y="86.5" width="48" height="18" rx="4" fill="#EFF6FF" stroke="#BFDBFE" />
            <text x="175" y="98.5" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#1D4ED8">油漆桶</text>
            <rect x="204" y="86.5" width="46" height="18" rx="4" fill="#F8FAFC" />
            <text x="227" y="98.5" textAnchor="middle" fontSize="8.5" fill="#475569">橡皮擦</text>
            <text x="278" y="98.5" textAnchor="middle" fontSize="8" fontWeight="600" fill="#64748B">1.4mm</text>

            {/* Cat Drawing Centered on Mobile Canvas */}
            <g transform="translate(0, 18)">
              <BrushCatMotif animated />
              <g className="tut-commit-box">
                <rect
                  x="116"
                  y="98"
                  width="108"
                  height="82"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <rect x="112.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="220.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="112.5" y="176.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="220.5" y="176.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
              </g>
            </g>

            {/* Success Banner */}
            <g className="tut-commit-box">
              <text x="170" y="278" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#047857">
                ✓ 已將手繪向量圖案加入畫布
              </text>
            </g>

            {/* Bottom Mobile Confirm Bar */}
            <rect x="44" y="295" width="252" height="32" rx="8" fill="#059669" />
            <text x="170" y="315" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#FFFFFF">
              完成加入畫布
            </text>
          </g>
        )}

        {/* STEP 1: Add Text via 開啟素材工具箱 Drawer */}
        {stepIndex === 1 && (
          <g>
            {/* Callout for 開啟素材工具箱 */}
            <polygon points="43,54 39,59 47,59" fill="#2563EB" />
            <rect x="32" y="59" width="166" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
            <text x="115" y="71.5" textAnchor="middle" fontSize="8.3" fontWeight="700" fill="#1D4ED8">
              點左上「開啟素材工具箱」→ 文字
            </text>

            {/* Upper Canvas Preview */}
            <g transform="translate(34, -2) scale(0.8)">
              <BrushCatMotif />
              <g className="tut-text-add">
                <rect
                  x="108"
                  y="182"
                  width="124"
                  height="38"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <rect x="104.5" y="178.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="228.5" y="178.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="104.5" y="216.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="228.5" y="216.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <LuckyTextMotif animated />
              </g>
            </g>

            {/* Bottom Mobile Text Tool Drawer */}
            <g className="tut-m-drawer-up">
              <rect x="26" y="196" width="288" height="162" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
              <rect x="150" y="203" width="40" height="3.5" rx="1.75" fill="#CBD5E1" />
              <text x="40" y="222" fontSize="10" fontWeight="700" fill="#0F172A">素材工具箱 · 文字工具與排版</text>

              {/* Text Input + Style Buttons */}
              <rect x="40" y="232" width="156" height="24" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <text x="50" y="248" fontSize="10" fontWeight="700" fill="#0F172A">LUCKY</text>

              <rect x="204" y="232" width="48" height="24" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <rect x="204" y="232" width="48" height="24" rx="5" fill="#0F172A" className="tut-bold-btn-active" />
              <text x="228" y="247" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">粗體 B</text>
              <text x="228" y="247" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF" className="tut-bold-btn-active">粗體 B</text>

              <rect x="256" y="232" width="44" height="24" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <text x="278" y="247" textAnchor="middle" fontSize="9" fill="#334155">置中</text>

              {/* Letter Spacing Slider */}
              <text x="40" y="279" fontSize="9" fill="#64748B">字距微調</text>
              <rect x="92" y="274" width="208" height="6" rx="3" fill="#E2E8F0" />
              <rect x="92" y="274" width="70" height="6" rx="3" fill="#2563EB" />
              <circle cx="122" cy="277" r="6" fill="#0F172A" className="tut-m-slider-thumb" />

              {/* Primary Add Text CTA */}
              <rect x="40" y="302" width="260" height="30" rx="7" fill="#0F172A" />
              <text x="170" y="321" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
                加入文字到畫布
              </text>
            </g>
          </g>
        )}

        {/* STEP 2: Touch Multi-Select + One-Click Smooth Contour */}
        {stepIndex === 2 && (
          <g>
            {/* Hint Callout for 開啟屬性設定面板 */}
            <polygon points="296,54 292,59 300,59" fill="#2563EB" />
            <rect x="132" y="59" width="176" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
            <text x="220" y="71.5" textAnchor="middle" fontSize="8.2" fontWeight="700" fill="#1D4ED8">
              也可點右上「開啟屬性設定面板」操作
            </text>

            <g transform="translate(17, 6) scale(0.9)">
              {/* Generated Red Smooth Contour */}
              <path
                d={CONTOUR_TOP_HOLE_PATH}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth="2.6"
                strokeLinejoin="round"
                className="tut-contour-draw-a"
              />
              {/* Generated Top Keyring Hole */}
              <g className="tut-hole-appear-a">
                <circle cx="170" cy="88" r="6.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2.4" />
                <text x="184" y="91" fontSize="8.8" fontWeight="700" fill="#2563EB">3mm 吊孔</text>
              </g>
              <BrushCatMotif />
              <LuckyTextMotif />
              <rect
                x="98"
                y="94"
                width="144"
                height="134"
                rx="4"
                fill="rgba(37, 99, 235, 0.08)"
                stroke="#2563EB"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                className="tut-marquee-box"
              />
              <g className="tut-multi-select-box">
                <rect
                  x="102"
                  y="98"
                  width="136"
                  height="124"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.3"
                  strokeDasharray="3 2"
                />
                <rect x="98.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="234.5" y="94.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="98.5" y="218.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
                <rect x="234.5" y="218.5" width="7" height="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
              </g>
            </g>

            {/* Mobile Floating Multi-Select Action Bar */}
            <rect x="38" y="270" width="264" height="72" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="50" y="289" fontSize="9.2" fontWeight="600" fill="#0F172A">
              已選取 2 個物件（手繪貓咪＋LUCKY）
            </text>
            <rect x="48" y="300" width="244" height="30" rx="7" fill="#0F172A" />
            <rect x="48" y="300" width="244" height="30" rx="7" fill="#2563EB" className="tut-btn-pulse-step3" />
            <text x="170" y="319" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
              一鍵產生圓滑外框
            </text>
          </g>
        )}

        {/* STEP 3: Drag Keyring Hole & Open 開啟屬性設定面板 Sheet */}
        {stepIndex === 3 && (
          <g>
            {/* Callout for 開啟屬性設定面板 */}
            <g className="tut-m-prop-callout">
              <polygon points="296,54 292,59 300,59" fill="#2563EB" />
              <rect x="138" y="59" width="170" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
              <text x="223" y="71.5" textAnchor="middle" fontSize="8.3" fontWeight="700" fill="#1D4ED8">
                點右上「開啟屬性設定面板」→ 吊孔
              </text>
            </g>

            <g transform="translate(17, 10) scale(0.9)">
              <path
                d={CONTOUR_TOP_HOLE_PATH}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth="2.5"
                strokeLinejoin="round"
                className="tut-old-contour-fade"
              />
              <path
                d={CONTOUR_TOP_HOLE_PATH}
                fill="none"
                stroke="#DC2626"
                strokeWidth="1.4"
                strokeDasharray="4 3"
                className="tut-old-contour-dashed"
              />
              <path
                d={CONTOUR_LEFT_HOLE_PATH}
                fill="#FFFFFF"
                stroke="#DC2626"
                strokeWidth="2.6"
                strokeLinejoin="round"
                className="tut-new-contour-draw-b"
              />
              <BrushCatMotif />
              <LuckyTextMotif />
              <g className="tut-hole-relocate">
                <circle cx="170" cy="88" r="14" fill="rgba(37, 99, 235, 0.08)" stroke="#93C5FD" strokeWidth="1.2" strokeDasharray="3 2" />
                <circle cx="170" cy="88" r="6.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2.5" />
                <line x1="160" y1="88" x2="180" y2="88" stroke="#2563EB" strokeWidth="1" />
                <line x1="170" y1="78" x2="170" y2="98" stroke="#2563EB" strokeWidth="1" />
              </g>
            </g>

            {/* Bottom Mobile Properties Sheet (開啟屬性設定面板) */}
            <g className="tut-m-prop-sheet-up">
              <rect x="26" y="232" width="288" height="126" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
              <rect x="150" y="239" width="40" height="3.5" rx="1.75" fill="#CBD5E1" />
              <text x="40" y="256" fontSize="9.8" fontWeight="700" fill="#0F172A">屬性設定面板 · 吊孔設定 (HOLE)</text>

              <rect x="40" y="264" width="82" height="22" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <text x="81" y="278" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#334155">X 16.5 mm</text>
              <rect x="129" y="264" width="82" height="22" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <text x="170" y="278" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#334155">Y 14.0 mm</text>
              <rect x="218" y="264" width="82" height="22" rx="5" fill="#F8FAFC" stroke="#CBD5E1" />
              <text x="259" y="278" textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#334155">直徑 3.0 mm</text>

              <rect x="40" y="294" width="260" height="30" rx="7" fill="#2563EB" />
              <text x="170" y="313" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
                依目前吊孔重繪圖文外框
              </text>

              <g className="tut-hole-warn-banner">
                <text x="170" y="343" textAnchor="middle" fontSize="8.8" fontWeight="600" fill="#B45309">
                  先拖曳吊孔至左上角，再開啟屬性面板重繪
                </text>
              </g>
              <g className="tut-hole-done-banner">
                <text x="170" y="343" textAnchor="middle" fontSize="8.8" fontWeight="600" fill="#047857">
                  ✓ 已依新吊孔重繪安全保護外框（邊距 ≥ 1.5 mm）
                </text>
              </g>
            </g>
          </g>
        )}

        {/* STEP 4: Highlight Both 開啟素材工具箱 (Left) & 開啟屬性設定面板 (Right) */}
        {stepIndex === 4 && (
          <g>
            {/* Dual Button Callouts */}
            <polygon points="43,54 39,59 47,59" fill="#2563EB" />
            <rect x="32" y="59" width="132" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
            <text x="98" y="71.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#1D4ED8">
              「開啟素材工具箱」圖案庫
            </text>

            <polygon points="296,54 292,59 300,59" fill="#2563EB" />
            <rect x="174" y="59" width="134" height="19" rx="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.1" />
            <text x="241" y="71.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#1D4ED8">
              「開啟屬性設定面板」調尺寸
            </text>

            {/* Right Canvas Preview Behind Drawer */}
            <g transform="translate(4, -14)">
              <g className="tut-upload-preview">
                <path
                  d="M 256 122 C 266 122, 272 132, 276 144 C 288 144, 298 152, 296 164 C 294 176, 286 184, 288 196 C 290 210, 278 220, 266 214 C 258 210, 254 210, 246 214 C 234 220, 222 210, 224 196 C 226 184, 218 176, 216 164 C 214 152, 224 144, 236 144 C 240 132, 246 122, 256 122 Z"
                  fill="#FFFFFF"
                  stroke="#DC2626"
                  strokeWidth="2.4"
                  className="tut-upload-contour"
                />
                <circle cx="256" cy="136" r="5.5" fill="#F8FAFC" stroke="#2563EB" strokeWidth="2" />
                <path
                  d="M 256 154 L 263 168 L 278 170 L 267 180 L 270 195 L 256 188 L 242 195 L 245 180 L 234 170 L 249 168 Z"
                  fill="#0F172A"
                />
              </g>
            </g>

            {/* Dimension Badge on Canvas */}
            <rect x="210" y="236" width="96" height="44" rx="7" fill="#FFFFFF" stroke="#CBD5E1" />
            <text x="258" y="254" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#0F172A">寬 55 × 高 60</text>
            <text x="258" y="270" textAnchor="middle" fontSize="8" fill="#64748B">上限 100×100 mm</text>

            {/* Left Mobile Asset Drawer (開啟素材工具箱) */}
            <rect x="26" y="82" width="174" height="276" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
            <text x="38" y="102" fontSize="9.8" fontWeight="700" fill="#0F172A">素材工具箱（17 類可商用）</text>
            <rect x="38" y="110" width="150" height="20" rx="5" fill="#F1F5F9" />
            <text x="113" y="123" textAnchor="middle" fontSize="8.2" fontWeight="600" fill="#1E293B">
              新年 · 對話框 · 可愛動物
            </text>

            <rect x="38" y="138" width="70" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
            <circle cx="73" cy="158" r="8.5" fill="none" stroke="#0F172A" strokeWidth="1.6" />
            <path d="M 68 150 L 66 144 L 72 149 M 78 150 L 80 144 L 74 149" fill="none" stroke="#0F172A" strokeWidth="1.5" />
            <text x="73" y="184" textAnchor="middle" fontSize="8.3" fill="#475569">可愛動物</text>

            <rect x="118" y="138" width="70" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
            <path d="M 141 151 H 165 V 166 H 155 L 149 171 V 166 H 141 Z" fill="none" stroke="#0F172A" strokeWidth="1.5" />
            <text x="153" y="184" textAnchor="middle" fontSize="8.3" fill="#475569">對話框</text>

            <rect x="38" y="200" width="70" height="54" rx="7" fill="#FFFFFF" stroke="#E2E8F0" />
            <rect x="64" y="211" width="18" height="21" rx="3" fill="none" stroke="#0F172A" strokeWidth="1.5" />
            <circle cx="73" cy="222" r="3" fill="none" stroke="#0F172A" strokeWidth="1.4" />
            <text x="73" y="247" textAnchor="middle" fontSize="8.3" fill="#475569">新年節慶</text>

            <rect x="118" y="200" width="70" height="54" rx="7" fill="#EFF6FF" stroke="#3B82F6" />
            <path d="M 153 211 L 158 220 L 169 221 L 161 228 L 163 237 L 153 232 L 143 237 L 145 228 L 137 221 L 148 220 Z" fill="none" stroke="#1D4ED8" strokeWidth="1.5" />
            <text x="153" y="248" textAnchor="middle" fontSize="8.2" fontWeight="600" fill="#1E3A8A">上傳圖片</text>

            {/* Ghost Flying Upload Card */}
            <g className="tut-m-upload-card-pulse" pointerEvents="none">
              <rect x="118" y="200" width="70" height="54" rx="7" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.6" />
              <path d="M 153 211 L 158 220 L 169 221 L 161 228 L 163 237 L 153 232 L 143 237 L 145 228 L 137 221 L 148 220 Z" fill="none" stroke="#0F172A" strokeWidth="1.6" />
            </g>

            <text x="113" y="280" textAnchor="middle" fontSize="8.3" fill="#64748B">每類 20 款 · 共 340 圖案</text>
            <text x="113" y="298" textAnchor="middle" fontSize="8.3" fill="#64748B">支援 SVG / PNG 轉外框</text>
          </g>
        )}

        {/* STEP 5: Exploded 3 SVG Layers + Mobile Export Sheet */}
        {stepIndex === 5 && (
          <g>
            {/* Upper Canvas Exploded 3 SVG Layers */}
            <g transform="translate(26, -6) scale(0.84)">
              <g className="tut-layer-cut">
                <path
                  d={CONTOUR_LEFT_HOLE_PATH}
                  fill="rgba(220,38,38,0.05)"
                  stroke="#DC2626"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <text x="170" y="246" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#DC2626">
                  CUT 外框切割
                </text>
              </g>
              <g className="tut-layer-hole">
                <path
                  d={CONTOUR_LEFT_HOLE_PATH}
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx="106" cy="116" r="6.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
                <text x="86" y="88" fontSize="9.5" fontWeight="700" fill="#2563EB">
                  HOLE 吊孔
                </text>
              </g>
              <g className="tut-layer-engrave">
                <path
                  d={CONTOUR_LEFT_HOLE_PATH}
                  fill="rgba(15,23,42,0.025)"
                  stroke="#94A3B8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <BrushCatMotif />
                <LuckyTextMotif />
                <text x="186" y="86" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0F172A">
                  ENGRAVE 雕刻
                </text>
              </g>
            </g>

            {/* Bottom Mobile Export Sheet */}
            <rect x="26" y="224" width="288" height="134" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
            <rect x="150" y="231" width="40" height="3.5" rx="1.75" fill="#CBD5E1" />
            <text x="40" y="248" fontSize="10" fontWeight="700" fill="#0F172A">匯出雷射加工 SVG</text>
            <text x="300" y="248" textAnchor="end" fontSize="8.8" fontWeight="600" fill="#64748B">1:1 mm · 文字轉Path</text>

            <text x="40" y="264" fontSize="8.5" fill="#475569">
              圖層：CUT（紅）· HOLE（藍）· ENGRAVE（黑）
            </text>

            <rect x="40" y="274" width="260" height="30" rx="7" fill="#0F172A" />
            <text x="170" y="293" textAnchor="middle" fontSize="10" fontWeight="600" fill="#FFFFFF">
              確認下載 SVG
            </text>

            <g className="tut-download-card">
              <rect x="40" y="312" width="260" height="34" rx="8" fill="#ECFDF5" stroke="#6EE7B7" />
              <text x="52" y="328" fontSize="9" fontWeight="700" fill="#065F46">✓ 匯出成功</text>
              <text x="288" y="328" textAnchor="end" fontSize="8.8" fontFamily="monospace" fill="#047857">
                lucky-cat-keychain.svg
              </text>
            </g>
          </g>
        )}
      </g>

      {/* Touch Tap Overlay (unclipped across TopBar & canvas) */}
      {stepIndex === 0 && <AnimatedTouchTap className="tut-m-touch-step1" />}
      {stepIndex === 1 && <AnimatedTouchTap className="tut-m-touch-step2" />}
      {stepIndex === 2 && <AnimatedTouchTap className="tut-m-touch-step3" />}
      {stepIndex === 3 && <AnimatedTouchTap className="tut-m-touch-step4" />}
      {stepIndex === 4 && <AnimatedTouchTap className="tut-m-touch-step5" />}
      {stepIndex === 5 && <AnimatedTouchTap className="tut-m-touch-step6" />}
    </svg>
  );
}

export const GuideModal: React.FC<GuideModalProps> = ({ open, onClose }) => {
  const [activeStep, setActiveStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [replayTick, setReplayTick] = useState(0);
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');

  // Reset to step 1 and auto-play whenever opened
  useEffect(() => {
    if (open) {
      setActiveStep(0);
      setIsPlaying(true);
      setReplayTick((t) => t + 1);
      if (typeof window !== 'undefined') {
        setDeviceMode(window.innerWidth < 768 ? 'mobile' : 'desktop');
      }
    }
  }, [open]);

  // Auto-advance step timer
  useEffect(() => {
    if (!open || !isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % TUTORIAL_STEPS.length);
    }, STEP_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [open, isPlaying, activeStep]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setActiveStep((prev) => (prev + 1) % TUTORIAL_STEPS.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveStep((prev) => (prev - 1 + TUTORIAL_STEPS.length) % TUTORIAL_STEPS.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentStep = TUTORIAL_STEPS[activeStep];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="tut-modal-enter flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 id="guide-modal-title" className="text-base font-bold text-slate-900 sm:text-lg">
              網站使用教學
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop / Mobile Animation Toggle */}
            <div
              role="group"
              aria-label="切換教學裝置示範"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setDeviceMode('desktop');
                  setReplayTick((t) => t + 1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  deviceMode === 'desktop'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>電腦版示範</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeviceMode('mobile');
                  setReplayTick((t) => t + 1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  deviceMode === 'mobile'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>手機版示範</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="關閉網站使用教學"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Step Navigation Tabs */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {TUTORIAL_STEPS.map((step, idx) => {
              const active = idx === activeStep;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    setActiveStep(idx);
                    setReplayTick((t) => t + 1);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-mono-tabular text-[11px] opacity-80">{step.number}</span>
                  <span>{step.shortTitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Zone Content Body */}
        <div className="grid flex-1 gap-0 overflow-y-auto lg:grid-cols-12">
          {/* Left Zone: Animated Interactive Stage */}
          <div className="flex flex-col justify-between border-b border-slate-200 bg-slate-50/70 p-4 lg:col-span-7 lg:border-b-0 lg:border-r sm:p-5">
            {deviceMode === 'desktop' ? (
              <div
                key={`desktop-${activeStep}-${replayTick}`}
                className={`aspect-[540/330] w-full overflow-hidden rounded-xl border border-slate-200 bg-white ${
                  isPlaying ? '' : 'tut-paused'
                }`}
              >
                <TutorialStageVisual stepIndex={activeStep} />
              </div>
            ) : (
              <div
                key={`mobile-${activeStep}-${replayTick}`}
                className={`mx-auto aspect-[340/370] w-full max-w-[320px] overflow-hidden rounded-xl border border-slate-200 bg-white ${
                  isPlaying ? '' : 'tut-paused'
                }`}
              >
                <MobileTutorialStageVisual stepIndex={activeStep} />
              </div>
            )}

            {/* Animation Playback Bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>暫停動畫</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>播放動畫</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReplayTick((t) => t + 1);
                    setIsPlaying(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                  title="重播本步驟動畫"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>重播</span>
                </button>
              </div>

              <span className="font-mono-tabular text-xs font-medium text-slate-500">
                第 {activeStep + 1} / {TUTORIAL_STEPS.length} 步
              </span>
            </div>
          </div>

          {/* Right Zone: Step Explanation & Shortcuts */}
          <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-5">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-blue-700">
                  步驟 {currentStep.number} · {currentStep.shortTitle}
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  {currentStep.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {currentStep.summary}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <div className="text-xs font-semibold text-slate-800">操作重點</div>
                <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700">
                  {currentStep.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                <span className="font-semibold text-slate-900">小技巧：</span>
                {currentStep.tip}
              </div>
            </div>

            {/* Compact Shortcut / Mobile Gesture Reference */}
            <div className="mt-5 border-t border-slate-200 pt-3">
              {deviceMode === 'desktop' ? (
                <>
                  <div className="text-xs font-semibold text-slate-800">電腦版面板用法與常用快捷鍵</div>
                  <div className="mt-2 space-y-1.5 text-[11px] text-slate-600">
                    <div className="rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1.5">
                      <span className="font-semibold text-blue-900">左側「素材工具箱」面板</span> · 選擇外框造型、開啟繪圖室手繪、瀏覽 17 類圖案庫（或上傳圖片）與新增文字
                    </div>
                    <div className="rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1.5">
                      <span className="font-semibold text-blue-900">右側「屬性設定面板」</span> · 設定成品尺寸（10～100 mm）、調整文字大小／行距／字距、設定吊孔與圖層順序
                    </div>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-mono-tabular font-semibold text-slate-800">Ctrl+Z / Y</span> · 復原重做
                    </div>
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-mono-tabular font-semibold text-slate-800">Ctrl+D</span> · 複製物件
                    </div>
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-mono-tabular font-semibold text-slate-800">方向鍵</span> · 微調 0.5mm
                    </div>
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-mono-tabular font-semibold text-slate-800">Delete</span> · 刪除選取
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-semibold text-slate-800">手機版按鈕與操作重點</div>
                  <div className="mt-2 space-y-1.5 text-[11px] text-slate-600">
                    <div className="rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1.5">
                      <span className="font-semibold text-blue-900">左上「開啟素材工具箱」按鈕</span> · 開啟外框造型、17 類圖案庫、自訂圖案繪圖室與文字新增功能
                    </div>
                    <div className="rounded-md border border-blue-100 bg-blue-50/70 px-2.5 py-1.5">
                      <span className="font-semibold text-blue-900">右上「開啟屬性設定面板」按鈕</span> · 調整成品尺寸、文字大小／行距／字距、吊孔座標與圖層順序
                    </div>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-semibold text-slate-800">單指拖曳</span> · 移動物件／框選
                    </div>
                    <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
                      <span className="font-semibold text-slate-800">數字－／＋</span> · 觸控精準微調
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer Step Controls */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={() =>
              setActiveStep((prev) => (prev - 1 + TUTORIAL_STEPS.length) % TUTORIAL_STEPS.length)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上一步
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveStep((prev) => (prev + 1) % TUTORIAL_STEPS.length)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              下一步
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              開始設計
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
