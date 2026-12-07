import { useCallback, useEffect, useMemo, useState } from 'react';
import { TopBar } from './components/Header/TopBar';
import { AssetPanel } from './components/AssetPanel/AssetPanel';
import { DesignCanvas } from './components/DesignCanvas/DesignCanvas';
import { PropertiesPanel } from './components/PropertiesPanel/PropertiesPanel';
import { StatusBar } from './components/StatusBar/StatusBar';
import { ExportModal } from './components/Modals/ExportModal';
import { GuideModal } from './components/Modals/GuideModal';
import {
  DEFAULT_STROKE_WIDTH_MM,
  HOLE_EDGE_SAFETY_MARGIN_MM,
} from './data/constants';
import { buildBezierFramePath, getFrameDefinition } from './data/frames';
import { getSymbolDefinition } from './data/symbols';
import { scaleBezierPoints } from './features/bezier/bezierMath';
import {
  compilePatternDrawingToAsset,
  type PatternStrokeItem,
} from './features/brush/brushMath';
import {
  generatePresetFrameWithHoleContour,
  generateSmoothContourFrame,
} from './features/contour/autoContour';
import {
  getAllFonts,
  preloadBuiltinFonts,
  preloadProjectTextFonts,
  registerCustomFontFile,
} from './features/typography/fontLoader';
import {
  autoFixProjectIssues,
  isPointInPolygon,
  minDistanceToPolygonEdge,
  sampleFramePolygon,
  validateProject,
} from './features/dimensions/validation';
import {
  createBlankProject,
  createInitialProject,
  loadProjectFromStorage,
  useProjectHistory,
} from './features/history/useHistory';
import {
  loadCustomSymbolsFromStorage,
  parseUploadedSvgFile,
  saveCustomSymbolsToStorage,
} from './utils/svgUpload';
import type {
  BezierPoint,
  ContourOrigin,
  CustomSymbolAsset,
  DesignObject,
  FrameType,
  KeychainProject,
  MaterialPresetId,
  SelectionTarget,
  SymbolObject,
  SymbolShape,
  TextObject,
} from './types/design';

export default function App() {
  const initialLoad = useMemo(() => loadProjectFromStorage(), []);

  const {
    project,
    canUndo,
    canRedo,
    storageWarning,
    commit,
    setTransient,
    commitSnapshot,
    undo,
    redo,
    resetAll,
  } = useProjectHistory(initialLoad.project);

  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [bezierEditMode, setBezierEditMode] = useState(false);
  const [bezierSubMode, setBezierSubMode] = useState<'draw' | 'edit'>('draw');
  const [brushMode, setBrushMode] = useState(false);
  const [brushInitialTool, setBrushInitialTool] = useState<'brush' | 'bezier'>('brush');
  const [zoom, setZoom] = useState(1.25);
  const [lastContourPaddingMm, setLastContourPaddingMm] = useState(2.2);
  const [fonts, setFonts] = useState(() => getAllFonts());
  const [customSymbols, setCustomSymbols] = useState<CustomSymbolAsset[]>(() =>
    loadCustomSymbolsFromStorage()
  );
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    initialLoad.storageError
      ? { type: 'err', msg: initialLoad.storageError }
      : initialLoad.restored
      ? { type: 'ok', msg: '已從瀏覽器暫存還原上次的設計進度' }
      : null
  );

  const showToast = useCallback((type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  // Preload built-in opentype.js fonts in background
  useEffect(() => {
    preloadBuiltinFonts().catch(() => {
      // Handled gracefully during export diagnostics if unavailable
    });
  }, []);

  // Warm up active text object fonts (including fallback TTFs) when text/font/style changes
  useEffect(() => {
    preloadProjectTextFonts(project.objects).catch(() => {
      // Handled gracefully during export diagnostics if unavailable
    });
  }, [project.objects]);

  const issues = useMemo(() => validateProject(project), [project]);
  const errorCount = useMemo(
    () => issues.filter((i) => i.severity === 'error').length,
    [issues]
  );

  const handleStartBezierPen = useCallback(
    (mode: 'draw' | 'edit') => {
      const hasExisting =
        Boolean(project.frame.customBezierPoints) &&
        (project.frame.customBezierPoints?.length ?? 0) >= 3;
      if (mode === 'edit' && hasExisting) {
        if (project.frame.type !== 'custom-bezier') {
          commit((prev) => ({
            ...prev,
            frame: { ...prev.frame, type: 'custom-bezier' },
          }));
        }
        setBezierSubMode('edit');
      } else {
        setBezierSubMode('draw');
      }
      setBrushMode(false);
      setBezierEditMode(true);
      setSelection(null);
    },
    [commit, project.frame.customBezierPoints, project.frame.type]
  );

  const handleStartBrush = useCallback((initialTool: 'brush' | 'bezier' = 'brush') => {
    setBrushInitialTool(initialTool);
    setBezierEditMode(false);
    setSelection(null);
    setBrushMode(true);
  }, []);

  const handleCommitBrushDrawing = useCallback(
    (items: PatternStrokeItem[]) => {
      const compiled = compilePatternDrawingToAsset(
        items,
        `手繪圖案-${customSymbols.length + 1}`
      );
      if (!compiled) {
        setBrushMode(false);
        return;
      }

      setCustomSymbols((prev) => {
        const next = [compiled.asset, ...prev];
        saveCustomSymbolsToStorage(next);
        return next;
      });

      const id = `symbol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newObj: SymbolObject = {
        id,
        type: 'symbol',
        shape: 'custom-svg',
        x: compiled.centerX,
        y: compiled.centerY,
        width: compiled.widthMm,
        height: compiled.heightMm,
        rotation: 0,
        strokeWidth: DEFAULT_STROKE_WIDTH_MM,
        filled: true,
        layer: 'ENGRAVE',
        customSvg: {
          assetId: compiled.asset.id,
          name: compiled.asset.name,
          viewBox: compiled.asset.viewBox,
          innerSvg: compiled.asset.innerSvg,
        },
      };

      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, newObj],
      }));
      setSelection({ kind: 'object', id });
      setBrushMode(false);
      showToast('ok', `已將「${compiled.asset.name}」加入畫布與自訂圖庫`);
    },
    [commit, customSymbols.length, showToast]
  );

  const handleCommitCustomBezierFrame = useCallback(
    (points: BezierPoint[]) => {
      commit((prev) => {
        let nextHole = prev.hole;
        if (prev.hole.enabled && points.length >= 3) {
          const pathData = buildBezierFramePath(points, prev.width, prev.height);
          const poly = sampleFramePolygon(pathData);
          if (poly.length >= 3) {
            const r = prev.hole.diameter / 2;
            const minSafeDist = r + HOLE_EDGE_SAFETY_MARGIN_MM;
            const cur = { x: prev.hole.x, y: prev.hole.y };
            const curOk =
              isPointInPolygon(cur, poly) &&
              minDistanceToPolygonEdge(cur, poly) >= minSafeDist;

            if (!curOk) {
              let minX = Infinity;
              let maxX = -Infinity;
              let minY = Infinity;
              let maxY = -Infinity;
              let sumX = 0;
              let sumY = 0;
              for (const p of poly) {
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
                sumX += p.x;
                sumY += p.y;
              }
              const cx = (minX + maxX) / 2;
              let best: { x: number; y: number } | null = null;
              for (let y = minY + minSafeDist; y <= maxY - minSafeDist; y += 0.6) {
                const candidate = { x: cx, y };
                if (
                  isPointInPolygon(candidate, poly) &&
                  minDistanceToPolygonEdge(candidate, poly) >= minSafeDist
                ) {
                  best = candidate;
                  break;
                }
              }
              if (!best) {
                const centroid = { x: sumX / poly.length, y: sumY / poly.length };
                if (isPointInPolygon(centroid, poly)) {
                  best = centroid;
                }
              }
              if (best) {
                nextHole = {
                  ...prev.hole,
                  x: Number(best.x.toFixed(2)),
                  y: Number(best.y.toFixed(2)),
                };
              }
            }
          }
        }
        const nextContourOrigin =
          bezierSubMode === 'draw'
            ? undefined
            : prev.frame.contourOrigin?.mode === 'preset-frame'
            ? undefined
            : prev.frame.contourOrigin;
        return {
          ...prev,
          frame: {
            ...prev.frame,
            type: 'custom-bezier',
            customBezierPoints: points,
            contourOrigin: nextContourOrigin,
          },
          hole: nextHole,
        };
      });
    },
    [bezierSubMode, commit]
  );

  // Actions
  const handleSelectFrame = useCallback(
    (frameType: FrameType) => {
      if (frameType === 'custom-bezier') {
        const hasPts = (project.frame.customBezierPoints?.length ?? 0) >= 3;
        handleStartBezierPen(hasPts ? 'edit' : 'draw');
        return;
      }
      setBrushMode(false);
      setBezierEditMode(false);
      commit((prev) => {
        const def = getFrameDefinition(frameType);
        const holePos = def.getDefaultHolePosition(
          prev.width,
          prev.height,
          prev.hole.diameter
        );
        return {
          ...prev,
          frame: { ...prev.frame, type: frameType, contourOrigin: undefined },
          hole: { ...prev.hole, x: holePos.x, y: holePos.y },
        };
      });
    },
    [commit, handleStartBezierPen, project.frame.customBezierPoints?.length]
  );

  const handleUpdateDimensions = useCallback(
    (newWidth: number, newHeight: number) => {
      commit((prev) => {
        const dx = (newWidth - prev.width) / 2;
        const dy = (newHeight - prev.height) / 2;
        const sx = newWidth / Math.max(prev.width, 1);
        const sy = newHeight / Math.max(prev.height, 1);
        const def = getFrameDefinition(prev.frame.type);
        const defaultHole = def.getDefaultHolePosition(
          newWidth,
          newHeight,
          prev.hole.diameter
        );
        const wasHoleCentered = Math.abs(prev.hole.x - prev.width / 2) < 0.8;
        const nextContourOrigin: ContourOrigin | undefined =
          prev.frame.contourOrigin?.mode === 'preset-frame'
            ? {
                ...prev.frame.contourOrigin,
                baseWidth: prev.frame.contourOrigin.baseWidth
                  ? Number((prev.frame.contourOrigin.baseWidth * sx).toFixed(2))
                  : undefined,
                baseHeight: prev.frame.contourOrigin.baseHeight
                  ? Number((prev.frame.contourOrigin.baseHeight * sy).toFixed(2))
                  : undefined,
                offsetX: prev.frame.contourOrigin.offsetX
                  ? Number((prev.frame.contourOrigin.offsetX * sx).toFixed(2))
                  : undefined,
                offsetY: prev.frame.contourOrigin.offsetY
                  ? Number((prev.frame.contourOrigin.offsetY * sy).toFixed(2))
                  : undefined,
              }
            : prev.frame.contourOrigin;

        return {
          ...prev,
          width: newWidth,
          height: newHeight,
          frame: {
            ...prev.frame,
            customBezierPoints: scaleBezierPoints(prev.frame.customBezierPoints, sx, sy),
            contourOrigin: nextContourOrigin,
          },
          hole: {
            ...prev.hole,
            x: wasHoleCentered
              ? defaultHole.x
              : Number(Math.min(newWidth - 2, Math.max(2, prev.hole.x)).toFixed(2)),
            y: wasHoleCentered
              ? defaultHole.y
              : Number(Math.min(newHeight - 2, Math.max(2, prev.hole.y)).toFixed(2)),
          },
          objects: prev.objects.map((o) => ({
            ...o,
            x: Number((o.x + dx).toFixed(2)),
            y: Number((o.y + dy).toFixed(2)),
          })),
        };
      });
    },
    [commit]
  );

  const handleAddSymbol = useCallback(
    (shape: SymbolShape, xMm?: number, yMm?: number) => {
      const def = getSymbolDefinition(shape);
      const id = `symbol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newObj: SymbolObject = {
        id,
        type: 'symbol',
        shape,
        x: xMm ?? Number((project.width / 2).toFixed(2)),
        y: yMm ?? Number((project.height / 2).toFixed(2)),
        width: def.defaultSizeMm,
        height: def.defaultSizeMm,
        rotation: 0,
        strokeWidth: DEFAULT_STROKE_WIDTH_MM,
        filled: def.defaultFilled,
        layer: 'ENGRAVE',
      };
      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, newObj],
      }));
      setSelection({ kind: 'object', id });
      setLeftDrawerOpen(false);
    },
    [commit, project.height, project.width]
  );

  const handleAddCustomSymbol = useCallback(
    (asset: CustomSymbolAsset, xMm?: number, yMm?: number) => {
      const id = `symbol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newObj: SymbolObject = {
        id,
        type: 'symbol',
        shape: 'custom-svg',
        x: xMm ?? Number((project.width / 2).toFixed(2)),
        y: yMm ?? Number((project.height / 2).toFixed(2)),
        width: asset.defaultWidthMm,
        height: asset.defaultHeightMm,
        rotation: 0,
        strokeWidth: DEFAULT_STROKE_WIDTH_MM,
        filled: true,
        layer: 'ENGRAVE',
        customSvg: {
          assetId: asset.id,
          name: asset.name,
          viewBox: asset.viewBox,
          innerSvg: asset.innerSvg,
        },
      };
      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, newObj],
      }));
      setSelection({ kind: 'object', id });
      setLeftDrawerOpen(false);
    },
    [commit, project.height, project.width]
  );

  const handleDropCustomSymbol = useCallback(
    (assetId: string, xMm: number, yMm: number) => {
      const asset = customSymbols.find((s) => s.id === assetId);
      if (asset) {
        handleAddCustomSymbol(asset, xMm, yMm);
      }
    },
    [customSymbols, handleAddCustomSymbol]
  );

  const handleUploadCustomSvg = useCallback(
    async (file: File): Promise<CustomSymbolAsset> => {
      const asset = await parseUploadedSvgFile(file);
      setCustomSymbols((prev) => {
        const next = [asset, ...prev];
        saveCustomSymbolsToStorage(next);
        return next;
      });
      showToast('ok', `已上傳 SVG 圖案「${asset.name}」，可點擊一鍵產生外型外框`);
      return asset;
    },
    [showToast]
  );

  const handleDeleteCustomSymbol = useCallback((id: string) => {
    setCustomSymbols((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCustomSymbolsToStorage(next);
      return next;
    });
  }, []);

  const handleAddText = useCallback(
    (payload: { content: string; fontId: string; fontSize: number }) => {
      const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newText: TextObject = {
        id,
        type: 'text',
        content: payload.content,
        fontId: payload.fontId,
        fontSize: payload.fontSize,
        lineHeight: 1.25,
        letterSpacing: 0,
        x: Number((project.width / 2).toFixed(2)),
        y: Number((project.height / 2 + 4).toFixed(2)),
        rotation: 0,
        bold: false,
        italic: false,
        align: 'center',
        filled: true,
        strokeWidth: 0.35,
        layer: 'ENGRAVE',
      };
      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, newText],
      }));
      setSelection({ kind: 'object', id });
      setLeftDrawerOpen(false);
    },
    [commit, project.height, project.width]
  );

  const applyContourResultToProject = useCallback(
    (
      baseProject: KeychainProject,
      newObjectToAppend: DesignObject | null,
      res: Awaited<ReturnType<typeof generateSmoothContourFrame>>,
      nextContourOrigin?: ContourOrigin
    ): KeychainProject => {
      if (res.restorePresetFrame) {
        const restore = res.restorePresetFrame;
        const shiftX = restore.shiftX ?? 0;
        const shiftY = restore.shiftY ?? 0;
        const baseObjects = newObjectToAppend
          ? [...baseProject.objects, newObjectToAppend]
          : baseProject.objects;
        const shiftedObjects =
          shiftX === 0 && shiftY === 0
            ? baseObjects
            : baseObjects.map((o) => ({
                ...o,
                x: Number((o.x + shiftX).toFixed(2)),
                y: Number((o.y + shiftY).toFixed(2)),
              }));

        return {
          ...baseProject,
          width: restore.width ?? baseProject.width,
          height: restore.height ?? baseProject.height,
          frame: {
            type: restore.type,
            cornerRadius: restore.cornerRadius,
            customBezierPoints: undefined,
            contourOrigin: undefined,
          },
          hole:
            baseProject.hole.enabled && res.suggestedHole
              ? {
                  ...baseProject.hole,
                  x: res.suggestedHole.x,
                  y: res.suggestedHole.y,
                }
              : baseProject.hole,
          objects: shiftedObjects,
        };
      }

      const shiftX = res.adjustedCanvas?.shiftX ?? 0;
      const shiftY = res.adjustedCanvas?.shiftY ?? 0;
      const nextWidth = res.adjustedCanvas?.width ?? baseProject.width;
      const nextHeight = res.adjustedCanvas?.height ?? baseProject.height;

      const baseObjects = newObjectToAppend
        ? [...baseProject.objects, newObjectToAppend]
        : baseProject.objects;

      const nextObjects = baseObjects.map((o) => {
        const patch = res.targetObjectPatches?.[o.id];
        const patched = patch ? ({ ...o, ...patch } as DesignObject) : o;
        if (shiftX === 0 && shiftY === 0) return patched;
        return {
          ...patched,
          x: Number((patched.x + shiftX).toFixed(2)),
          y: Number((patched.y + shiftY).toFixed(2)),
        };
      });

      const resolvedContourOrigin: ContourOrigin | undefined =
        nextContourOrigin?.mode === 'preset-frame'
          ? {
              ...nextContourOrigin,
              baseWidth: nextContourOrigin.baseWidth ?? baseProject.width,
              baseHeight: nextContourOrigin.baseHeight ?? baseProject.height,
              offsetX: Number(((nextContourOrigin.offsetX ?? 0) + shiftX).toFixed(2)),
              offsetY: Number(((nextContourOrigin.offsetY ?? 0) + shiftY).toFixed(2)),
            }
          : nextContourOrigin;

      return {
        ...baseProject,
        width: nextWidth,
        height: nextHeight,
        frame: {
          ...baseProject.frame,
          type: 'custom-bezier',
          customBezierPoints: res.points,
          contourOrigin: resolvedContourOrigin,
        },
        hole:
          baseProject.hole.enabled && res.suggestedHole
            ? {
                ...baseProject.hole,
                x: res.suggestedHole.x,
                y: res.suggestedHole.y,
              }
            : baseProject.hole,
        objects: nextObjects,
      };
    },
    []
  );

  const resolvePresetContourOrigin = useCallback(
    (target: KeychainProject): ContourOrigin | undefined => {
      if (target.frame.type !== 'custom-bezier') {
        return {
          mode: 'preset-frame',
          baseFrameType: target.frame.type,
          cornerRadius: target.frame.cornerRadius,
          baseWidth: target.width,
          baseHeight: target.height,
          offsetX: 0,
          offsetY: 0,
        };
      }
      if (target.frame.contourOrigin?.mode === 'preset-frame') {
        return target.frame.contourOrigin;
      }
      return undefined;
    },
    []
  );

  const handleHoleDragEnd = useCallback(
    (snapshotBeforeGesture: KeychainProject) => {
      commitSnapshot(snapshotBeforeGesture);
      setTransient((curr) => {
        if (!curr.hole.enabled) return curr;
        const isPresetMode =
          curr.frame.type !== 'custom-bezier' ||
          curr.frame.contourOrigin?.mode === 'preset-frame';
        if (!isPresetMode) return curr;
        try {
          const res = generatePresetFrameWithHoleContour(curr);
          const origin = resolvePresetContourOrigin(curr);
          return applyContourResultToProject(curr, null, res, origin);
        } catch {
          return curr;
        }
      });
    },
    [applyContourResultToProject, commitSnapshot, resolvePresetContourOrigin, setTransient]
  );

  const handleGenerateContourForObject = useCallback(
    async (
      objectId: string,
      paddingMm = 2.2,
      useCurrentHolePosition = false
    ) => {
      const target = project.objects.find((o) => o.id === objectId);
      if (!target) return;
      setLastContourPaddingMm(paddingMm);
      try {
        const res = await generateSmoothContourFrame({
          project,
          targetObject: target,
          paddingMm,
          useCurrentHolePosition,
        });
        commit((prev) =>
          applyContourResultToProject(prev, null, res, {
            mode: 'auto-objects',
            paddingMm,
            objectIds: [objectId],
          })
        );
        setBezierEditMode(false);
        setBrushMode(false);
        setSelection({ kind: 'object', id: objectId });
        showToast('ok', '已依外型與吊孔位置自動產生雷切外框（可於右側微調節點）');
      } catch {
        showToast('err', '產生圓滑曲線外框失敗，請確認物件內容正常');
      }
    },
    [applyContourResultToProject, commit, project, showToast]
  );

  const handleGenerateContourForObjects = useCallback(
    async (
      objectIds: string[],
      paddingMm = 2.2,
      useCurrentHolePosition = false
    ) => {
      const idSet = new Set(objectIds);
      const targets = project.objects.filter((o) => idSet.has(o.id));
      if (targets.length === 0) return;
      setLastContourPaddingMm(paddingMm);
      try {
        const res = await generateSmoothContourFrame({
          project,
          targetObjects: targets,
          paddingMm,
          useCurrentHolePosition,
        });
        const targetIds = targets.map((t) => t.id);
        commit((prev) =>
          applyContourResultToProject(prev, null, res, {
            mode: 'auto-objects',
            paddingMm,
            objectIds: targetIds,
          })
        );
        setBezierEditMode(false);
        setBrushMode(false);
        setSelection(
          targetIds.length === 1
            ? { kind: 'object', id: targetIds[0] }
            : { kind: 'objects', ids: targetIds }
        );
        showToast('ok', `已依所選 ${targets.length} 個物件一鍵產生圓滑外框`);
      } catch {
        showToast('err', '產生多物件圓滑外框失敗，請確認物件內容正常');
      }
    },
    [applyContourResultToProject, commit, project, showToast]
  );

  const handleRegenerateContourForCurrentHole = useCallback(
    async (paddingMm?: number) => {
      const isAutoObjectsMode =
        project.frame.type === 'custom-bezier' &&
        project.frame.contourOrigin?.mode === 'auto-objects';

      if (isAutoObjectsMode) {
        if (project.objects.length === 0) {
          showToast('err', '請先於畫布加入圖案或文字物件');
          return;
        }
        const autoOrigin =
          project.frame.contourOrigin?.mode === 'auto-objects'
            ? project.frame.contourOrigin
            : null;
        const pad = paddingMm ?? autoOrigin?.paddingMm ?? lastContourPaddingMm;
        const scopedObjects =
          autoOrigin?.objectIds && autoOrigin.objectIds.length > 0
            ? project.objects.filter((o) => autoOrigin.objectIds!.includes(o.id))
            : [];
        const targetObjects =
          scopedObjects.length > 0 ? scopedObjects : project.objects;
        try {
          const res = await generateSmoothContourFrame({
            project,
            targetObjects,
            paddingMm: pad,
            useCurrentHolePosition: true,
          });
          commit((prev) =>
            applyContourResultToProject(prev, null, res, {
              mode: 'auto-objects',
              paddingMm: pad,
              objectIds: targetObjects.map((o) => o.id),
            })
          );
          setBezierEditMode(false);
          setBrushMode(false);
          showToast('ok', '已依現有圖文與新吊孔位置重新產生圓弧外框！');
        } catch {
          showToast('err', '重新產生外框失敗，請確認物件與吊孔位置正常');
        }
        return;
      }

      try {
        const res = generatePresetFrameWithHoleContour(project);
        const origin = resolvePresetContourOrigin(project);
        commit((prev) => applyContourResultToProject(prev, null, res, origin));
        setBezierEditMode(false);
        setBrushMode(false);
        showToast(
          'ok',
          res.restorePresetFrame
            ? '吊孔已位於安全範圍內，已維持原預設外框形狀'
            : '已依原外框保留主體並修正新吊孔的圓弧外框！'
        );
      } catch {
        showToast('err', '依吊孔位置修正原外框失敗，請確認吊孔座標');
      }
    },
    [
      applyContourResultToProject,
      commit,
      lastContourPaddingMm,
      project,
      resolvePresetContourOrigin,
      showToast,
    ]
  );

  const handleAddCustomSymbolAndContour = useCallback(
    async (asset: CustomSymbolAsset, paddingMm = 2.2) => {
      const existing = project.objects.find(
        (o): o is SymbolObject =>
          o.type === 'symbol' &&
          o.shape === 'custom-svg' &&
          o.customSvg?.assetId === asset.id
      );

      const targetObj: SymbolObject = existing ?? {
        id: `symbol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'symbol',
        shape: 'custom-svg',
        x: Number((project.width / 2).toFixed(2)),
        y: Number(
          (project.height / 2 + (project.hole.enabled ? 2 : 0)).toFixed(2)
        ),
        width: asset.defaultWidthMm,
        height: asset.defaultHeightMm,
        rotation: 0,
        strokeWidth: DEFAULT_STROKE_WIDTH_MM,
        filled: true,
        layer: 'ENGRAVE',
        customSvg: {
          assetId: asset.id,
          name: asset.name,
          viewBox: asset.viewBox,
          innerSvg: asset.innerSvg,
        },
      };

      setLastContourPaddingMm(paddingMm);
      try {
        const res = await generateSmoothContourFrame({
          project,
          targetObject: targetObj,
          paddingMm,
        });
        commit((prev) =>
          applyContourResultToProject(
            prev,
            existing ? null : targetObj,
            res,
            { mode: 'auto-objects', paddingMm, objectIds: [targetObj.id] }
          )
        );
        setBezierEditMode(false);
        setBrushMode(false);
        setSelection({ kind: 'object', id: targetObj.id });
        setLeftDrawerOpen(false);
        showToast('ok', `已依「${asset.name}」外型自動產生雷切外框`);
      } catch {
        showToast('err', '產生自訂圖案外框失敗，請重試');
      }
    },
    [applyContourResultToProject, commit, project, showToast]
  );

  const handleAddTextAndContour = useCallback(
    async (
      payload: { content: string; fontId: string; fontSize: number },
      paddingMm = 2.2
    ) => {
      const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newText: TextObject = {
        id,
        type: 'text',
        content: payload.content,
        fontId: payload.fontId,
        fontSize: payload.fontSize,
        lineHeight: 1.25,
        letterSpacing: 0,
        x: Number((project.width / 2).toFixed(2)),
        y: Number(
          (project.height / 2 + (project.hole.enabled ? 2.5 : 0)).toFixed(2)
        ),
        rotation: 0,
        bold: false,
        italic: false,
        align: 'center',
        filled: true,
        strokeWidth: 0.35,
        layer: 'ENGRAVE',
      };

      setLastContourPaddingMm(paddingMm);
      try {
        const res = await generateSmoothContourFrame({
          project,
          targetObject: newText,
          paddingMm,
        });
        commit((prev) =>
          applyContourResultToProject(prev, newText, res, {
            mode: 'auto-objects',
            paddingMm,
            objectIds: [id],
          })
        );
        setBezierEditMode(false);
        setBrushMode(false);
        setSelection({ kind: 'object', id });
        setLeftDrawerOpen(false);
        showToast('ok', '已新增文字並自動產生雷切外框');
      } catch {
        showToast('err', '產生文字外框失敗，請重試');
      }
    },
    [applyContourResultToProject, commit, project, showToast]
  );

  const handleUpdateObject = useCallback(
    (id: string, patch: Partial<DesignObject>) => {
      commit((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === id ? ({ ...o, ...patch } as DesignObject) : o
        ),
      }));
    },
    [commit]
  );

  const handleDuplicateObject = useCallback(
    (id: string) => {
      const target = project.objects.find((o) => o.id === id);
      if (!target) return;
      const newId = `${target.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const clone: DesignObject = {
        ...target,
        id: newId,
        x: Number(Math.min(project.width - 3, target.x + 3).toFixed(2)),
        y: Number(Math.min(project.height - 3, target.y + 3).toFixed(2)),
      };
      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, clone],
      }));
      setSelection({ kind: 'object', id: newId });
    },
    [commit, project.height, project.objects, project.width]
  );

  const handleDuplicateObjects = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = project.objects.filter((o) => idSet.has(o.id));
      if (targets.length === 0) return;
      const clones: DesignObject[] = targets.map((target) => ({
        ...target,
        id: `${target.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Number(Math.min(project.width - 3, target.x + 3).toFixed(2)),
        y: Number(Math.min(project.height - 3, target.y + 3).toFixed(2)),
      }));
      commit((prev) => ({
        ...prev,
        objects: [...prev.objects, ...clones],
      }));
      setSelection(
        clones.length === 1
          ? { kind: 'object', id: clones[0].id }
          : { kind: 'objects', ids: clones.map((c) => c.id) }
      );
    },
    [commit, project.height, project.objects, project.width]
  );

  const handleDeleteObject = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        objects: prev.objects.filter((o) => o.id !== id),
      }));
      setSelection((sel) => {
        if (!sel) return null;
        if (sel.kind === 'object' && sel.id === id) return null;
        if (sel.kind === 'objects') {
          const remaining = sel.ids.filter((itemId) => itemId !== id);
          if (remaining.length === 0) return null;
          if (remaining.length === 1) return { kind: 'object', id: remaining[0] };
          return { kind: 'objects', ids: remaining };
        }
        return sel;
      });
    },
    [commit]
  );

  const handleDeleteObjects = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commit((prev) => ({
        ...prev,
        objects: prev.objects.filter((o) => !idSet.has(o.id)),
      }));
      setSelection(null);
    },
    [commit]
  );

  const handleReorderObject = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commit((prev) => {
        const idx = prev.objects.findIndex((o) => o.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= prev.objects.length) return prev;
        const copy = [...prev.objects];
        const [item] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, item);
        return { ...prev, objects: copy };
      });
    },
    [commit]
  );

  const handleCenterObject = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === id
            ? {
                ...o,
                x: Number((prev.width / 2).toFixed(2)),
                y: Number((prev.height / 2).toFixed(2)),
              }
            : o
        ),
      }));
    },
    [commit]
  );

  const handleResetHoleToDefault = useCallback(() => {
    commit((prev) => {
      if (
        prev.frame.type === 'custom-bezier' &&
        prev.frame.contourOrigin?.mode === 'preset-frame'
      ) {
        const origin = prev.frame.contourOrigin;
        const baseW = origin.baseWidth ?? prev.width;
        const baseH = origin.baseHeight ?? prev.height;
        const def = getFrameDefinition(origin.baseFrameType);
        const pos = def.getDefaultHolePosition(baseW, baseH, prev.hole.diameter);
        const shiftX = -(origin.offsetX ?? 0);
        const shiftY = -(origin.offsetY ?? 0);
        return {
          ...prev,
          width: baseW,
          height: baseH,
          frame: {
            type: origin.baseFrameType,
            cornerRadius: origin.cornerRadius,
            customBezierPoints: undefined,
            contourOrigin: undefined,
          },
          hole: { ...prev.hole, enabled: true, x: pos.x, y: pos.y },
          objects:
            shiftX === 0 && shiftY === 0
              ? prev.objects
              : prev.objects.map((o) => ({
                  ...o,
                  x: Number((o.x + shiftX).toFixed(2)),
                  y: Number((o.y + shiftY).toFixed(2)),
                })),
        };
      }
      const def = getFrameDefinition(prev.frame.type);
      const pos = def.getDefaultHolePosition(
        prev.width,
        prev.height,
        prev.hole.diameter
      );
      return {
        ...prev,
        hole: { ...prev.hole, enabled: true, x: pos.x, y: pos.y },
      };
    });
  }, [commit]);

  const handleAutoFixAll = useCallback(() => {
    commit((prev) => autoFixProjectIssues(prev));
    showToast('ok', '已自動調整吊孔與物件至安全範圍內');
  }, [commit, showToast]);

  const handleUploadCustomFont = useCallback(async (file: File) => {
    await registerCustomFontFile(file);
    setFonts(getAllFonts());
  }, []);

  const handleExportJson = useCallback(() => {
    try {
      const json = JSON.stringify(project, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.projectName.trim() || 'keychain-design'}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('ok', '已下載設計專案 JSON 檔');
    } catch {
      showToast('err', '匯出 JSON 檔案失敗');
    }
  }, [project, showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<KeychainProject>;
        if (
          typeof parsed.width !== 'number' ||
          typeof parsed.height !== 'number' ||
          !parsed.frame?.type ||
          !parsed.hole ||
          !Array.isArray(parsed.objects)
        ) {
          throw new Error('格式不正確');
        }
        resetAll(parsed as KeychainProject);
        setBezierEditMode(false);
        setBrushMode(false);
        setSelection(null);
        showToast('ok', `已成功載入專案「${parsed.projectName || file.name}」`);
      } catch {
        showToast('err', '無法載入此 JSON 檔，請確認為本設計器匯出的專案檔。');
      }
    },
    [resetAll, showToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (isEditingText) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (isEditingText) return;
        e.preventDefault();
        redo();
        return;
      }

      if (isEditingText) return;

      if (e.key === 'Escape' && bezierEditMode) {
        e.preventDefault();
        setBezierEditMode(false);
        return;
      }

      if (e.key === 'Escape' && brushMode) {
        e.preventDefault();
        setBrushMode(false);
        return;
      }

      if (bezierEditMode || brushMode) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (selection?.kind === 'object') {
          e.preventDefault();
          handleDuplicateObject(selection.id);
        } else if (selection?.kind === 'objects') {
          e.preventDefault();
          handleDuplicateObjects(selection.ids);
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection?.kind === 'object') {
          e.preventDefault();
          handleDeleteObject(selection.id);
        } else if (selection?.kind === 'objects') {
          e.preventDefault();
          handleDeleteObjects(selection.ids);
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selection) {
        e.preventDefault();
        const step = e.shiftKey ? 2 : 0.5;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        if (selection.kind === 'object') {
          commit((prev) => ({
            ...prev,
            objects: prev.objects.map((o) =>
              o.id === selection.id
                ? {
                    ...o,
                    x: Number((o.x + dx).toFixed(2)),
                    y: Number((o.y + dy).toFixed(2)),
                  }
                : o
            ),
          }));
        } else if (selection.kind === 'objects') {
          const idSet = new Set(selection.ids);
          commit((prev) => ({
            ...prev,
            objects: prev.objects.map((o) =>
              idSet.has(o.id)
                ? {
                    ...o,
                    x: Number((o.x + dx).toFixed(2)),
                    y: Number((o.y + dy).toFixed(2)),
                  }
                : o
            ),
          }));
        } else if (selection.kind === 'hole') {
          commit((prev) => ({
            ...prev,
            hole: {
              ...prev.hole,
              x: Number(Math.min(prev.width, Math.max(0, prev.hole.x + dx)).toFixed(2)),
              y: Number(Math.min(prev.height, Math.max(0, prev.hole.y + dy)).toFixed(2)),
            },
          }));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bezierEditMode, brushMode, commit, handleDeleteObject, handleDeleteObjects, handleDuplicateObject, handleDuplicateObjects, redo, selection, undo]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopBar
        projectName={project.projectName}
        onProjectNameChange={(name) =>
          commit((prev) => ({ ...prev, projectName: name }))
        }
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onResetBlank={() => {
          resetAll(createBlankProject());
          setBezierEditMode(false);
          setBrushMode(false);
          setSelection(null);
          showToast('ok', '已清空畫布，可重新開始設計');
        }}
        onResetSample={() => {
          resetAll(createInitialProject());
          setBezierEditMode(false);
          setBrushMode(false);
          setSelection(null);
          showToast('ok', '已還原預設範例設計');
        }}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenExport={() => setExportModalOpen(true)}
        onOpenGuide={() => setGuideModalOpen(true)}
        errorCount={errorCount}
        onToggleLeftDrawer={() => {
          setRightDrawerOpen(false);
          setLeftDrawerOpen((v) => !v);
        }}
        onToggleRightDrawer={() => {
          setLeftDrawerOpen(false);
          setRightDrawerOpen((v) => !v);
        }}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Panel */}
        <div className="hidden lg:flex lg:shrink-0">
          <AssetPanel
            activeFrame={project.frame.type}
            previewWidth={project.width}
            previewHeight={project.height}
            cornerRadius={project.frame.cornerRadius}
            customBezierPoints={project.frame.customBezierPoints}
            bezierEditMode={bezierEditMode}
            brushMode={brushMode}
            fonts={fonts}
            customSymbols={customSymbols}
            onSelectFrame={handleSelectFrame}
            onStartBezierPen={handleStartBezierPen}
            onStartBrush={handleStartBrush}
            onAddSymbol={(shape) => handleAddSymbol(shape)}
            onAddCustomSymbol={(asset) => handleAddCustomSymbol(asset)}
            onAddCustomSymbolAndContour={handleAddCustomSymbolAndContour}
            onUploadCustomSvg={handleUploadCustomSvg}
            onDeleteCustomSymbol={handleDeleteCustomSymbol}
            onAddText={handleAddText}
            onAddTextAndContour={handleAddTextAndContour}
            onUploadCustomFont={handleUploadCustomFont}
          />
        </div>

        {/* Mobile/Tablet Left Drawer */}
        {leftDrawerOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setLeftDrawerOpen(false)}
            />
            <div className="relative z-10 flex h-full w-72 max-w-[85vw] bg-white shadow-xl">
              <AssetPanel
                activeFrame={project.frame.type}
                previewWidth={project.width}
                previewHeight={project.height}
                cornerRadius={project.frame.cornerRadius}
                customBezierPoints={project.frame.customBezierPoints}
                bezierEditMode={bezierEditMode}
                brushMode={brushMode}
                fonts={fonts}
                customSymbols={customSymbols}
                onSelectFrame={handleSelectFrame}
                onStartBezierPen={handleStartBezierPen}
                onStartBrush={handleStartBrush}
                onAddSymbol={(shape) => handleAddSymbol(shape)}
                onAddCustomSymbol={(asset) => handleAddCustomSymbol(asset)}
                onAddCustomSymbolAndContour={handleAddCustomSymbolAndContour}
                onUploadCustomSvg={handleUploadCustomSvg}
                onDeleteCustomSymbol={handleDeleteCustomSymbol}
                onAddText={handleAddText}
                onAddTextAndContour={handleAddTextAndContour}
                onUploadCustomFont={handleUploadCustomFont}
                onCloseMobile={() => setLeftDrawerOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Center Interactive Vector Canvas */}
        <DesignCanvas
          project={project}
          selection={selection}
          issues={issues}
          bezierEditMode={bezierEditMode}
          bezierSubMode={bezierSubMode}
          onChangeBezierSubMode={setBezierSubMode}
          onExitBezierEdit={() => setBezierEditMode(false)}
          onCommitCustomBezierFrame={handleCommitCustomBezierFrame}
          brushMode={brushMode}
          brushInitialTool={brushInitialTool}
          onExitBrushMode={() => setBrushMode(false)}
          onCommitBrushDrawing={handleCommitBrushDrawing}
          onSelect={setSelection}
          onTransientChange={setTransient}
          onCommitSnapshot={commitSnapshot}
          onHoleDragEnd={handleHoleDragEnd}
          onGenerateContourForObjects={(ids) => handleGenerateContourForObjects(ids)}
          onDeleteObjects={handleDeleteObjects}
          onDropSymbol={handleAddSymbol}
          onDropCustomSymbol={handleDropCustomSymbol}
          onChangeMaterial={(material: MaterialPresetId) =>
            commit((prev) => ({ ...prev, material }))
          }
          onZoomChange={setZoom}
        />

        {/* Desktop Right Panel */}
        <div className="hidden lg:flex lg:shrink-0">
          <PropertiesPanel
            project={project}
            selection={selection}
            fonts={fonts}
            onSelect={setSelection}
            onUpdateDimensions={handleUpdateDimensions}
            onUpdateFrameCornerRadius={(cornerRadius) =>
              commit((prev) => ({
                ...prev,
                frame: { ...prev.frame, cornerRadius },
              }))
            }
            onUpdateHole={(patch) =>
              commit((prev) => ({
                ...prev,
                hole: { ...prev.hole, ...patch },
              }))
            }
            onResetHoleToDefault={handleResetHoleToDefault}
            onUpdateObject={handleUpdateObject}
            onDuplicateObject={handleDuplicateObject}
            onDeleteObject={handleDeleteObject}
            onReorderObject={handleReorderObject}
            onCenterObject={handleCenterObject}
            onGenerateContourForObject={handleGenerateContourForObject}
            onGenerateContourForObjects={handleGenerateContourForObjects}
            onDeleteObjects={handleDeleteObjects}
            onRegenerateContourForCurrentHole={handleRegenerateContourForCurrentHole}
            onOpenBezierEdit={() => handleStartBezierPen('edit')}
          />
        </div>

        {/* Mobile/Tablet Right Drawer */}
        {rightDrawerOpen && (
          <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setRightDrawerOpen(false)}
            />
            <div className="relative z-10 flex h-full w-80 max-w-[88vw] bg-white shadow-xl">
              <PropertiesPanel
                project={project}
                selection={selection}
                fonts={fonts}
                onSelect={setSelection}
                onUpdateDimensions={handleUpdateDimensions}
                onUpdateFrameCornerRadius={(cornerRadius) =>
                  commit((prev) => ({
                    ...prev,
                    frame: { ...prev.frame, cornerRadius },
                  }))
                }
                onUpdateHole={(patch) =>
                  commit((prev) => ({
                    ...prev,
                    hole: { ...prev.hole, ...patch },
                  }))
                }
                onResetHoleToDefault={handleResetHoleToDefault}
                onUpdateObject={handleUpdateObject}
                onDuplicateObject={handleDuplicateObject}
                onDeleteObject={handleDeleteObject}
                onReorderObject={handleReorderObject}
                onCenterObject={handleCenterObject}
                onGenerateContourForObject={handleGenerateContourForObject}
                onGenerateContourForObjects={handleGenerateContourForObjects}
                onDeleteObjects={handleDeleteObjects}
                onRegenerateContourForCurrentHole={handleRegenerateContourForCurrentHole}
                onOpenBezierEdit={() => handleStartBezierPen('edit')}
                onCloseMobile={() => setRightDrawerOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Non-intrusive Toast Notification */}
        {toast && (
          <div
            role="status"
            className={`pointer-events-auto fixed bottom-12 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-4 py-2 text-xs font-medium shadow-lg ${
              toast.type === 'err'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-slate-200 bg-slate-900 text-white'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </div>

      <StatusBar
        width={project.width}
        height={project.height}
        zoom={zoom}
        issues={issues}
        storageWarning={storageWarning}
        onAutoFixAll={handleAutoFixAll}
      />

      <ExportModal
        open={exportModalOpen}
        project={project}
        onProjectNameChange={(name) =>
          commit((prev) => ({ ...prev, projectName: name }))
        }
        onClose={() => setExportModalOpen(false)}
        onAutoFix={handleAutoFixAll}
        onUploadCustomFont={handleUploadCustomFont}
        onExportSuccess={(fileName) =>
          showToast('ok', `已成功匯出並下載 ${fileName}`)
        }
      />

      <GuideModal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
      />
    </div>
  );
}
