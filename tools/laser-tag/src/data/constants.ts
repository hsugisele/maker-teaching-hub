import type { MaterialPresetId } from '../types/design';

/**
 * Centralized dimension & safety constants (all in mm).
 * Adjust MIN_DIMENSION_MM here to change minimum keychain size globally.
 */
export const MIN_DIMENSION_MM = 10;
export const MAX_DIMENSION_MM = 100;
export const DEFAULT_WIDTH_MM = 50;
export const DEFAULT_HEIGHT_MM = 50;

export const MIN_HOLE_DIAMETER_MM = 2;
export const MAX_HOLE_DIAMETER_MM = 12;
export const DEFAULT_HOLE_DIAMETER_MM = 3;
export const HOLE_EDGE_SAFETY_MARGIN_MM = 1.5;

export const MIN_OBJECT_SIZE_MM = 2;
export const MIN_FONT_SIZE_MM = 2.5;
export const MAX_FONT_SIZE_MM = 45;
export const DEFAULT_STROKE_WIDTH_MM = 0.6;

export const DEFAULT_SVG_CUT_COLOR = '#DC2626';
export const DEFAULT_SVG_HOLE_COLOR = '#2563EB';
export const DEFAULT_SVG_ENGRAVE_COLOR = '#111827';
export const DEFAULT_SVG_CUT_STROKE_MM = 0.2;

export const LOCAL_STORAGE_KEY = 'keychain_studio_project_v1';

export interface MaterialPreset {
  id: MaterialPresetId;
  label: string;
  fill: string;
  frameStrokePreview: string;
  engravePreview: string;
  holePreview: string;
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  {
    id: 'acrylic-clear',
    label: '透明壓克力',
    fill: 'rgba(248, 250, 252, 0.92)',
    frameStrokePreview: '#DC2626',
    engravePreview: '#0F172A',
    holePreview: '#2563EB',
  },
  {
    id: 'birch-wood',
    label: '樺木夾板',
    fill: '#EED9B7',
    frameStrokePreview: '#DC2626',
    engravePreview: '#2C1810',
    holePreview: '#2563EB',
  },
  {
    id: 'kraft',
    label: '牛皮木質',
    fill: '#D2A679',
    frameStrokePreview: '#DC2626',
    engravePreview: '#1C110A',
    holePreview: '#2563EB',
  },
  {
    id: 'matte-black',
    label: '霧面黑板',
    fill: '#1E293B',
    frameStrokePreview: '#F87171',
    engravePreview: '#E2E8F0',
    holePreview: '#60A5FA',
  },
];
