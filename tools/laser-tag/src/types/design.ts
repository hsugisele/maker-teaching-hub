export type FrameType =
  | 'circle'
  | 'ellipse'
  | 'square'
  | 'rounded-square'
  | 'diamond'
  | 'heart'
  | 'star'
  | 'hexagram'
  | 'flower'
  | 'scallop-circle'
  | 'starburst'
  | 'hexagon'
  | 'cloud'
  | 'teardrop'
  | 'tag'
  | 'shield'
  | 'arch'
  | 'omamori'
  | 'starfish'
  | 'cat'
  | 'dog'
  | 'bear'
  | 'rabbit'
  | 'mouse-head'
  | 'bone'
  | 'tshirt'
  | 'tank-top'
  | 'shorts'
  | 'gift-box'
  | 'ribbon-badge'
  | 'custom-bezier';

export interface BezierHandleOffset {
  dx: number;
  dy: number;
}

export interface BezierPoint {
  x: number;
  y: number;
  handleIn?: BezierHandleOffset | null;
  handleOut?: BezierHandleOffset | null;
}

export type SymbolCategory =
  | 'geometric'
  | 'expression'
  | 'ui'
  | 'omamori'
  | 'corner'
  | 'doodle-people'
  | 'doodle-weather'
  | 'doodle-objects'
  | 'floral'
  | 'succulent'
  | 'christmas'
  | 'newyear'
  | 'speech-bubble'
  | 'cute-animals'
  | 'sports-balls'
  | 'sports-action'
  | 'sports-gear';

export type BuiltinSymbolShape =
  // 幾何圖形 (20)
  | 'circle'
  | 'square'
  | 'triangle'
  | 'star'
  | 'heart'
  | 'diamond'
  | 'line'
  | 'hexagon'
  | 'pentagon'
  | 'octagon'
  | 'cross'
  | 'ring'
  | 'crescent'
  | 'sparkle'
  | 'sun'
  | 'cloud-geo'
  | 'droplet'
  | 'infinity'
  | 'spiral'
  | 'crown'
  // 表情圖案 (20)
  | 'smile'
  | 'sad'
  | 'wink'
  | 'surprised'
  | 'cool'
  | 'laugh'
  | 'grin'
  | 'love-eyes'
  | 'star-eyes'
  | 'kiss'
  | 'tongue'
  | 'sleepy'
  | 'angry'
  | 'cry'
  | 'dizzy'
  | 'neutral'
  | 'shy'
  | 'cat-smile'
  | 'robot-face'
  | 'ghost-face'
  // 按鈕／介面符號 (20)
  | 'power'
  | 'play'
  | 'pause'
  | 'stop'
  | 'arrow-right'
  | 'arrow-up'
  | 'arrow-left'
  | 'arrow-down'
  | 'fast-forward'
  | 'rewind'
  | 'volume'
  | 'mute'
  | 'home'
  | 'settings'
  | 'search'
  | 'lock'
  | 'bell'
  | 'wifi'
  | 'battery'
  | 'check'
  // 御守常用圖案 (20)
  | 'omamori-knot'
  | 'torii'
  | 'sakura'
  | 'ume'
  | 'mount-fuji'
  | 'daruma'
  | 'maneki-paw'
  | 'ema'
  | 'suzumushi'
  | 'lantern'
  | 'folding-fan'
  | 'clover-four'
  | 'shimenawa'
  | 'crane-origami'
  | 'koban'
  | 'gourd'
  | 'bamboo-leaf'
  | 'seigaiha'
  | 'asanoha'
  | 'rising-sun'
  // 常用裝飾角與裝飾邊圖案 (10 個裝飾角 + 10 個裝飾邊)
  | 'corner-curl-heart'
  | 'corner-star-dash'
  | 'corner-leaf-bud'
  | 'corner-diamond-totem'
  | 'corner-trio-diamond'
  | 'corner-rosette-lace'
  | 'corner-fleur-line'
  | 'corner-cartouche'
  | 'corner-scallop-garland'
  | 'corner-triangle-dot'
  | 'border-interlock-diamond'
  | 'border-fleur-diamond'
  | 'border-arrow-totem'
  | 'border-mandala-line'
  | 'border-diamond-trio'
  | 'border-cross-dot'
  | 'border-star-wave'
  | 'border-feather-arrow'
  | 'border-leaf-vine'
  | 'border-heart-curl'
  // 手繪人物 (20)
  | 'dp-pigtails'
  | 'dp-bun-flower'
  | 'dp-sunhat'
  | 'dp-afro-dots'
  | 'dp-twin-tails'
  | 'dp-bangs-heart'
  | 'dp-striped-boy'
  | 'dp-parted-boy'
  | 'dp-buzz-boy'
  | 'dp-ahoge-boy'
  | 'dp-bolt-boy'
  | 'dp-bow-cat'
  | 'dp-double-buns'
  | 'dp-curly-girl'
  | 'dp-side-braid'
  | 'dp-cap-boy'
  | 'dp-spiky-boy'
  | 'dp-headband-girl'
  | 'dp-plaid-girl'
  | 'dp-curly-heart'
  // 手繪天氣 (20)
  | 'dw-angry-rain'
  | 'dw-umbrella-rain'
  | 'dw-smile-sun'
  | 'dw-rain-cloud-text'
  | 'dw-snowman'
  | 'dw-hat-moon'
  | 'dw-shooting-star'
  | 'dw-shy-cloud'
  | 'dw-gentleman-cloud'
  | 'dw-wind-cloud'
  | 'dw-mittens-snow'
  | 'dw-rainbow-cloud'
  | 'dw-tornado'
  | 'dw-lightning-bolt'
  | 'dw-heart-breeze'
  | 'dw-sun-moon'
  | 'dw-storm-cloud'
  | 'dw-raindrops'
  | 'dw-windsock'
  | 'dw-snow-cloud'
  // 手繪小物 (20)
  | 'do-burger'
  | 'do-diamond-sketch'
  | 'do-cat-whiskers'
  | 'do-envelope'
  | 'do-desk-lamp'
  | 'do-pineapple'
  | 'do-teapot'
  | 'do-straw-hat'
  | 'do-watermelon'
  | 'do-donut'
  | 'do-cactus-pot'
  | 'do-mushroom'
  | 'do-handbag'
  | 'do-open-book'
  | 'do-bunting'
  | 'do-house'
  | 'do-sailboat'
  | 'do-little-bird'
  | 'do-vintage-car'
  | 'do-coffee-mug'
  // 花草 (20)
  | 'fl-daisy'
  | 'fl-tulip'
  | 'fl-rose'
  | 'fl-sunflower'
  | 'fl-lavender'
  | 'fl-lily'
  | 'fl-bellflower'
  | 'fl-baby-breath'
  | 'fl-fern'
  | 'fl-monstera'
  | 'fl-ginkgo'
  | 'fl-maple'
  | 'fl-eucalyptus'
  | 'fl-olive-branch'
  | 'fl-clover-sprout'
  | 'fl-dandelion'
  | 'fl-lotus'
  | 'fl-morning-glory'
  | 'fl-wheat'
  | 'fl-flower-wreath'
  // 多肉植物 (20)
  | 'sc-echeveria'
  | 'sc-potted-rosette'
  | 'sc-bunny-ear-cactus'
  | 'sc-saguaro'
  | 'sc-ball-cactus'
  | 'sc-string-of-pearls'
  | 'sc-haworthia'
  | 'sc-aloe'
  | 'sc-bear-paw'
  | 'sc-jade-plant'
  | 'sc-moon-cactus'
  | 'sc-lithops'
  | 'sc-burro-tail'
  | 'sc-agave'
  | 'sc-paddle-plant'
  | 'sc-christmas-cactus'
  | 'sc-cactus-pair'
  | 'sc-terrarium'
  | 'sc-smiling-cactus'
  | 'sc-triple-pots'
  // 聖誕節 (20)
  | 'xm-tree'
  | 'xm-snowman'
  | 'xm-santa-hat'
  | 'xm-santa-face'
  | 'xm-reindeer'
  | 'xm-gift-box'
  | 'xm-stocking'
  | 'xm-snowflake'
  | 'xm-jingle-bells'
  | 'xm-wreath'
  | 'xm-candy-cane'
  | 'xm-gingerbread'
  | 'xm-ornament'
  | 'xm-sleigh'
  | 'xm-holly'
  | 'xm-candle'
  | 'xm-mitten'
  | 'xm-star-bethlehem'
  | 'xm-hot-cocoa'
  | 'xm-snow-globe'
  // 新年節慶 (20)
  | 'ny-lantern'
  | 'ny-red-envelope'
  | 'ny-firecracker'
  | 'ny-ingot'
  | 'ny-lucky-coin'
  | 'ny-chinese-knot'
  | 'ny-diamond-fu'
  | 'ny-vertical-couplet'
  | 'ny-pineapple-luck'
  | 'ny-persimmon'
  | 'ny-tangerine'
  | 'ny-lucky-bell'
  | 'ny-lion-head'
  | 'ny-koi-fish'
  | 'ny-plum-blossom'
  | 'ny-lucky-bag'
  | 'ny-fireworks'
  | 'ny-champagne'
  | 'ny-auspicious-cloud'
  | 'ny-drum'
  // 對話框／泡泡框 (20)
  | 'sb-round'
  | 'sb-rounded-rect'
  | 'sb-cloud-thought'
  | 'sb-circle-thought'
  | 'sb-heart-bubble'
  | 'sb-starburst'
  | 'sb-double-chat'
  | 'sb-dots'
  | 'sb-heart-inside'
  | 'sb-exclaim'
  | 'sb-question'
  | 'sb-smile-bubble'
  | 'sb-pixel-bubble'
  | 'sb-ribbon-banner'
  | 'sb-scallop-bubble'
  | 'sb-oval-double'
  | 'sb-tag-bubble'
  | 'sb-whisper-dash'
  | 'sb-star-bubble'
  | 'sb-music-bubble'
  // 可愛動物 (20)
  | 'ca-kitten'
  | 'ca-puppy'
  | 'ca-bunny'
  | 'ca-panda'
  | 'ca-bear-cub'
  | 'ca-penguin'
  | 'ca-chick'
  | 'ca-cow'
  | 'ca-sheep'
  | 'ca-deer'
  | 'ca-fox'
  | 'ca-hedgehog'
  | 'ca-squirrel'
  | 'ca-koala'
  | 'ca-elephant'
  | 'ca-lion'
  | 'ca-giraffe'
  | 'ca-hippo'
  | 'ca-frog'
  | 'ca-otter'
  // 運動球類與器材 (20)
  | 'sp-football'
  | 'sp-football-helmet'
  | 'sp-football-tee'
  | 'sp-goalpost'
  | 'sp-baseball'
  | 'sp-baseball-bat'
  | 'sp-baseball-glove'
  | 'sp-baseball-cap'
  | 'sp-home-plate'
  | 'sp-basketball'
  | 'sp-basketball-hoop'
  | 'sp-basketball-jersey'
  | 'sp-soccer'
  | 'sp-volleyball'
  | 'sp-tennis-ball'
  | 'sp-tennis-racket'
  | 'sp-badminton'
  | 'sp-pingpong'
  | 'sp-bowling'
  | 'sp-golf'
  // 競技運動與賽跑 (20)
  | 'sa-baseball-batter'
  | 'sa-baseball-pitcher'
  | 'sa-baseball-catcher'
  | 'sa-baseball-slide'
  | 'sa-baseball-bats'
  | 'sa-football-run'
  | 'sa-football-scrum'
  | 'sa-football-kick'
  | 'sa-football-tackle'
  | 'sa-football-goal'
  | 'sa-judo-throw'
  | 'sa-judo-bow'
  | 'sa-judo-grip'
  | 'sa-judo-sweep'
  | 'sa-judo-pin'
  | 'sa-runner-sprint'
  | 'sa-starting-block'
  | 'sa-finish-ribbon'
  | 'sa-hurdles'
  | 'sa-runner-marathon'
  // 賽事獎盃與裝備 (20)
  | 'sg-trophy'
  | 'sg-medal-first'
  | 'sg-podium'
  | 'sg-stopwatch'
  | 'sg-whistle'
  | 'sg-finish-flag'
  | 'sg-finish-ribbon'
  | 'sg-running-shoe'
  | 'sg-cleats'
  | 'sg-sneaker-sole'
  | 'sg-water-bottle'
  | 'sg-dumbbell'
  | 'sg-kettlebell'
  | 'sg-barbell'
  | 'sg-jump-rope'
  | 'sg-scoreboard'
  | 'sg-megaphone'
  | 'sg-track-lane'
  | 'sg-heart-pulse'
  | 'sg-torch';

export type SymbolShape = BuiltinSymbolShape | 'custom-svg';

export interface CustomSvgPayload {
  assetId: string;
  name: string;
  viewBox: [number, number, number, number];
  innerSvg: string;
}

export interface CustomSymbolAsset {
  id: string;
  name: string;
  viewBox: [number, number, number, number];
  innerSvg: string;
  defaultWidthMm: number;
  defaultHeightMm: number;
  createdAt: number;
}

export type TextAlign = 'left' | 'center' | 'right';

export type LayerKind = 'CUT' | 'HOLE' | 'ENGRAVE';

export type MaterialPresetId = 'acrylic-clear' | 'birch-wood' | 'matte-black' | 'kraft';

export type ContourOrigin =
  | {
      mode: 'auto-objects';
      paddingMm: number;
      objectIds?: string[];
    }
  | {
      mode: 'preset-frame';
      baseFrameType: Exclude<FrameType, 'custom-bezier'>;
      cornerRadius: number;
      baseWidth?: number;
      baseHeight?: number;
      offsetX?: number;
      offsetY?: number;
    };

export interface FrameConfig {
  type: FrameType;
  cornerRadius: number; // mm, used for rounded-square, tag, omamori
  customBezierPoints?: BezierPoint[]; // mm, used when type === 'custom-bezier'
  contourOrigin?: ContourOrigin;
}

export interface HoleConfig {
  enabled: boolean;
  diameter: number; // mm
  x: number; // center X in mm
  y: number; // center Y in mm
}

export interface BaseObject {
  id: string;
  x: number; // center X in mm
  y: number; // center Y in mm
  rotation: number; // degrees
  layer: 'ENGRAVE';
}

export interface SymbolObject extends BaseObject {
  type: 'symbol';
  shape: SymbolShape;
  width: number; // mm
  height: number; // mm
  strokeWidth: number; // mm
  filled: boolean;
  customSvg?: CustomSvgPayload;
}

export interface TextObject extends BaseObject {
  type: 'text';
  content: string;
  fontId: string;
  fontSize: number; // mm
  lineHeight?: number; // multiplier, default 1.25
  letterSpacing?: number; // mm, default 0
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  filled: boolean;
  strokeWidth: number; // mm (used when filled is false)
}

export type DesignObject = SymbolObject | TextObject;

export interface KeychainProject {
  projectName: string;
  unit: 'mm';
  width: number; // mm
  height: number; // mm
  frame: FrameConfig;
  hole: HoleConfig;
  objects: DesignObject[];
  material: MaterialPresetId;
}

export type SelectionTarget =
  | { kind: 'object'; id: string }
  | { kind: 'objects'; ids: string[] }
  | { kind: 'hole' }
  | null;

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  target: 'dimensions' | 'hole' | 'object';
  targetId?: string;
  message: string;
  canAutoFix?: boolean;
}

export interface TextPathReportItem {
  objectId: string;
  content: string;
  fontName: string;
  canConvertToPath: boolean;
  missingChars: string[];
  reason?: string;
}

export interface SvgExportOptions {
  convertTextToPath: boolean;
  convertSymbolsToOutline?: boolean;
  cutColor: string;
  holeColor: string;
  engraveColor: string;
  cutStrokeWidthMm: number;
  includeBackgroundRef: boolean;
  flattenSvgToPolylines?: boolean;
}
