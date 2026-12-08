import type { KeychainProject, LayerKind, SvgExportOptions, TextPathReportItem } from '../../types/design';
import { collectKeychainVectorShapes } from './svgGenerator';
import { pathDataToPolylines } from './svgPathNormalizer';

const fmtDxf = (n: number): string => {
  if (!Number.isFinite(n) || Math.abs(n) < 1e-6) return '0.0';
  const rounded = Number(n.toFixed(4));
  return Object.is(rounded, -0) ? '0.0' : String(rounded);
};

function layerAciColor(layer: LayerKind): number {
  switch (layer) {
    case 'CUT':
      return 1; // Red
    case 'HOLE':
      return 5; // Blue
    case 'ENGRAVE':
    default:
      return 7; // Black/White
  }
}

export interface GeneratedDxfResult {
  dxfString: string;
  validationErrors: string[];
  textReport: TextPathReportItem[];
  allTextsPathConverted: boolean;
}

/**
 * Generates an AutoCAD R12 (AC1009) ASCII DXF with 1 unit = 1 mm, Y-axis flipped up-positive,
 * and 2D POLYLINE/VERTEX/SEQEND entities separated into CUT (Red 1), HOLE (Blue 5), ENGRAVE (7) layers.
 * Natively supported by legacy AutoLaser.exe (TopWisdom) and industrial laser software.
 */
export async function generateKeychainDxf(
  project: KeychainProject,
  options: SvgExportOptions
): Promise<GeneratedDxfResult> {
  const collection = await collectKeychainVectorShapes(project, {
    ...options,
    convertTextToPath: true,
  });

  const w = project.width;
  const h = project.height;

  const lines: string[] = [
    // HEADER (strict AC1009 AutoCAD R12)
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSBASE', '10', '0.0', '20', '0.0', '30', '0.0',
    '9', '$EXTMIN', '10', '0.0', '20', '0.0', '30', '0.0',
    '9', '$EXTMAX', '10', fmtDxf(w), '20', fmtDxf(h), '30', '0.0',
    '9', '$LIMMIN', '10', '0.0', '20', '0.0',
    '9', '$LIMMAX', '10', fmtDxf(w), '20', fmtDxf(h),
    '9', '$LUNITS', '70', '2',
    '9', '$MEASUREMENT', '70', '1',
    '0', 'ENDSEC',

    // TABLES (LTYPE + LAYER)
    '0', 'SECTION',
    '2', 'TABLES',
    '0', 'TABLE',
    '2', 'LTYPE',
    '70', '1',
    '0', 'LTYPE',
    '2', 'CONTINUOUS',
    '70', '0',
    '3', 'Solid line',
    '72', '65',
    '73', '0',
    '40', '0.0',
    '0', 'ENDTAB',

    '0', 'TABLE',
    '2', 'LAYER',
    '70', '3',
    '0', 'LAYER', '2', 'ENGRAVE', '70', '0', '62', '7', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'HOLE', '70', '0', '62', '5', '6', 'CONTINUOUS',
    '0', 'LAYER', '2', 'CUT', '70', '0', '62', '1', '6', 'CONTINUOUS',
    '0', 'ENDTAB',
    '0', 'ENDSEC',

    // ENTITIES
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  for (const item of collection.paths) {
    const subpaths = pathDataToPolylines(item.d, 0.03);
    const aci = layerAciColor(item.layer);

    for (const sp of subpaths) {
      if (sp.points.length < 2) continue;
      lines.push(
        '0', 'POLYLINE',
        '8', item.layer,
        '62', String(aci),
        '66', '1',
        '10', '0.0',
        '20', '0.0',
        '30', '0.0',
        '70', sp.closed ? '1' : '0'
      );

      for (const pt of sp.points) {
        // Flip Y from SVG (top-down) to DXF CAD (bottom-up)
        const dxfY = h - pt.y;
        lines.push(
          '0', 'VERTEX',
          '8', item.layer,
          '10', fmtDxf(pt.x),
          '20', fmtDxf(dxfY),
          '30', '0.0'
        );
      }

      lines.push('0', 'SEQEND');
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');

  return {
    dxfString: lines.join('\r\n') + '\r\n',
    validationErrors: collection.validationErrors,
    textReport: collection.textReport,
    allTextsPathConverted: collection.allTextsPathConverted,
  };
}

export function triggerDxfDownload(dxfString: string, projectName: string): void {
  const safeName = projectName
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '-');
  const fileName = `${safeName || 'keychain-design'}.dxf`;
  const blob = new Blob([dxfString], { type: 'application/dxf;charset=ascii' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
