import notoSans400 from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import notoSans700 from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff?url';
import notoSans400Italic from '@fontsource/noto-sans/files/noto-sans-latin-400-italic.woff?url';
import notoSans700Italic from '@fontsource/noto-sans/files/noto-sans-latin-700-italic.woff?url';

import notoSerif400 from '@fontsource/noto-serif/files/noto-serif-latin-400-normal.woff?url';
import notoSerif700 from '@fontsource/noto-serif/files/noto-serif-latin-700-normal.woff?url';
import notoSerif400Italic from '@fontsource/noto-serif/files/noto-serif-latin-400-italic.woff?url';
import notoSerif700Italic from '@fontsource/noto-serif/files/noto-serif-latin-700-italic.woff?url';

import quicksand400 from '@fontsource/quicksand/files/quicksand-latin-400-normal.woff?url';
import quicksand700 from '@fontsource/quicksand/files/quicksand-latin-700-normal.woff?url';

import jetbrainsMono400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff?url';
import jetbrainsMono700 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url';
import jetbrainsMono400Italic from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-italic.woff?url';
import jetbrainsMono700Italic from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-italic.woff?url';

import kalam400 from '@fontsource/kalam/files/kalam-latin-400-normal.woff?url';
import kalam700 from '@fontsource/kalam/files/kalam-latin-700-normal.woff?url';

export interface FontOption {
  id: string;
  name: string;
  categoryLabel: string;
  cssFamily: string;
  licenseNote: string;
  isCustom?: boolean;
  supportsBuiltInCjkPath: boolean;
  preferTtfForAllText?: boolean;
  woffUrls: {
    normal: string;
    bold?: string;
    italic?: string;
    boldItalic?: string;
  };
  cjkTtfUrls?: {
    normal: string | string[];
    bold?: string | string[];
  };
}

export const BUILTIN_FONTS: FontOption[] = [
  {
    id: 'sans',
    name: '無襯線黑體',
    categoryLabel: '思源黑體 / Noto Sans TC',
    cssFamily:
      '"Noto Sans TC", "Noto Sans TC CDN", "Noto Sans", "PingFang TC", "Microsoft JhengHei", sans-serif',
    licenseNote: 'SIL OFL 1.1（完整繁體中文與英數向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSans400,
      bold: notoSans700,
      italic: notoSans400Italic,
      boldItalic: notoSans700Italic,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/SubsetOTF/TC/NotoSansTC-Regular.otf',
        'https://fonts.gstatic.com/s/notosanstc/v40/-nFuOG829Oofr2wohFbTp9ifNAn722rq0MXz76Cy_Co.ttf',
      ],
      bold: [
        'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/SubsetOTF/TC/NotoSansTC-Bold.otf',
        'https://fonts.gstatic.com/s/notosanstc/v40/-nFuOG829Oofr2wohFbTp9ifNAn722rq0MXz70e1_Co.ttf',
      ],
    },
  },
  {
    id: 'serif',
    name: '襯線明體',
    categoryLabel: '思源宋體 / Noto Serif TC',
    cssFamily: '"Noto Serif TC", "Noto Serif TC CDN", "Noto Serif", "PMingLiU", serif',
    licenseNote: 'SIL OFL 1.1（完整繁體中文與英數向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSerif400,
      bold: notoSerif700,
      italic: notoSerif400Italic,
      boldItalic: notoSerif700Italic,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Serif/SubsetOTF/TC/NotoSerifTC-Regular.otf',
        'https://fonts.gstatic.com/s/notoseriftc/v37/XLYzIZb5bJNDGYxLBibeHZ0BnHwmuanx8cUaGX9aMOpD.ttf',
      ],
      bold: [
        'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Serif/SubsetOTF/TC/NotoSerifTC-Bold.otf',
        'https://fonts.gstatic.com/s/notoseriftc/v37/XLYzIZb5bJNDGYxLBibeHZ0BnHwmuanx8cUaGX-9N-pD.ttf',
      ],
    },
  },
  {
    id: 'rounded',
    name: '繁中圓體（粉圓）',
    categoryLabel: 'Huninn 粉圓體 / 圓體',
    cssFamily:
      '"Huninn", "Huninn CDN", "cwTeXQYuan CDN", "Quicksand", "Noto Sans TC", "PingFang TC", ui-rounded, sans-serif',
    licenseNote: 'SIL OFL 1.1（臺灣繁體中文圓體，支援完整補字與向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: quicksand400,
      bold: quicksand700,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/justfont/open-huninn-font@master/font/jf-openhuninn-2.1.ttf',
        'https://fonts.gstatic.com/s/huninn/v9/OpNNnoINg9bQ4xkpjg.ttf',
      ],
    },
  },
  {
    id: 'handwriting-tc',
    name: '手寫體繁體（芫荽）',
    categoryLabel: 'Iansui 芫荽硬筆手寫',
    cssFamily:
      '"Iansui", "Iansui CDN", "LXGW WenKai TC", "LXGW WenKai TC CDN", "Kaiti TC", "Noto Sans TC", cursive',
    licenseNote: 'SIL OFL 1.1（臺灣繁體中文手寫體，支援完整補字與向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSans400,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/ButTaiwan/iansui@main/fonts/ttf/Iansui-Regular.ttf',
        'https://fonts.gstatic.com/s/iansui/v14/w8gbH2UoTuUp5bOajQ.ttf',
      ],
    },
  },
  {
    id: 'handwriting-wenkai',
    name: '手寫體繁體（文楷）',
    categoryLabel: 'LXGW WenKai TC 霞鶩文楷',
    cssFamily:
      '"LXGW WenKai TC", "LXGW WenKai TC CDN", "Iansui", "Iansui CDN", "Noto Sans TC", cursive',
    licenseNote: 'SIL OFL 1.1（大字庫繁體中文溫潤手寫體，支援向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSans400,
      bold: notoSans700,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKaiTC@main/fonts/TTF/LXGWWenKaiTC-Regular.ttf',
        'https://fonts.gstatic.com/s/lxgwwenkaitc/v11/w8gDH20td8wNsI3f40DmtXZb48uK.ttf',
      ],
      bold: [
        'https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKaiTC@main/fonts/TTF/LXGWWenKaiTC-Medium.ttf',
        'https://fonts.gstatic.com/s/lxgwwenkaitc/v11/w8gAH20td8wNsI3f40DmtXZb4_M2Avkp.ttf',
      ],
    },
  },
  {
    id: 'chenyuluoyan',
    name: '辰宇落雁體（手寫繁體）',
    categoryLabel: 'ChenYuluoyan 2.0 落雁手寫',
    cssFamily:
      '"ChenYuluoyan", "Iansui", "Iansui CDN", "LXGW WenKai TC", "Noto Sans TC", cursive',
    licenseNote: 'SIL OFL 1.1（臺灣開源繁體手寫字型，支援向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSans400,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/gh/Chenyu-otf/chenyuluoyan_thin@main/ChenYuluoyan-2.0-Thin.ttf',
      ],
    },
  },
  {
    id: 'calligraphy',
    name: '書法字型（毛筆行楷）',
    categoryLabel: 'TW-Kai 全字庫正楷 / 教育部標準楷書',
    cssFamily:
      '"TW-Kai", "TW-MOE-Std-Kai CDN", "LXGW WenKai TC", "LXGW WenKai TC CDN", "Kaiti TC", "DFKai-SB", serif',
    licenseNote: '台灣全字庫正楷體 / 教育部標準楷書（完整繁體中文與英數向量 Path）',
    supportsBuiltInCjkPath: true,
    preferTtfForAllText: true,
    woffUrls: {
      normal: notoSerif400,
    },
    cjkTtfUrls: {
      normal: [
        'https://cdn.jsdelivr.net/npm/@fontpkg/tw-moe-std-kai@4.0.0/edukai-4.0.ttf',
        'https://cdn.jsdelivr.net/npm/@fontpkg/tw-kai@98.1.0/%E5%8F%B0%E6%B9%BE%E5%85%A8%E5%AD%97%E5%BA%93%E6%AD%A3%E6%A5%B7%E4%BD%93.ttf',
      ],
    },
  },
  {
    id: 'mono',
    name: '等寬字體',
    categoryLabel: 'JetBrains Mono / 等寬中文',
    cssFamily:
      '"JetBrains Mono", "LXGW WenKai Mono TC", "LXGW WenKai Mono TC CDN", "Noto Sans TC", "Noto Sans TC CDN", monospace',
    licenseNote: 'SIL OFL 1.1（英數等寬搭配文楷等寬繁體中文補字）',
    supportsBuiltInCjkPath: true,
    woffUrls: {
      normal: jetbrainsMono400,
      bold: jetbrainsMono700,
      italic: jetbrainsMono400Italic,
      boldItalic: jetbrainsMono700Italic,
    },
  },
  {
    id: 'handwriting',
    name: '英數草寫手寫',
    categoryLabel: 'Kalam 手寫草體',
    cssFamily:
      '"Kalam", "Iansui", "Iansui CDN", "LXGW WenKai TC", "LXGW WenKai TC CDN", "Noto Sans TC", cursive',
    licenseNote: 'SIL OFL 1.1（英數手寫草體搭配繁體手寫補字）',
    supportsBuiltInCjkPath: true,
    woffUrls: {
      normal: kalam400,
      bold: kalam700,
    },
  },
];
