import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Check,
  Eraser,
  Maximize2,
  Minus,
  PaintBucket,
  PenTool,
  Plus,
  RotateCcw,
  Spline,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { MATERIAL_PRESETS, MAX_FONT_SIZE_MM, MIN_FONT_SIZE_MM, MIN_OBJECT_SIZE_MM } from '../../data/constants';
import { createDefaultBezierFramePoints, getFrameDefinition } from '../../data/frames';
import { getSymbolDefinition, type SymbolPrimitive } from '../../data/symbols';
import {
  buildOpenBezierPath,
  buildSegmentPreviewPath,
  getBezierSegmentMidpoint,
  insertBezierNodeAtSegment,
  toggleBezierNodeSmooth,
} from '../../features/bezier/bezierMath';
import {
  buildPatternBezierPath,
  buildSmoothBrushPath,
  erasePatternStrokes,
  findPatternBezierHit,
  nextStrokeId,
  paintBucketFillPattern,
  type BrushPoint,
  type PatternStrokeItem,
} from '../../features/brush/brushMath';
import { getFontOption } from '../../features/typography/fontLoader';
import { getObjectDimensionsMm } from '../../features/dimensions/validation';
import type {
  BezierPoint,
  DesignObject,
  KeychainProject,
  MaterialPresetId,
  SelectionTarget,
  SymbolObject,
  SymbolShape,
  TextObject,
  ValidationIssue,
} from '../../types/design';

const BASE_PX_PER_MM = 6;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 4.0;

interface DesignCanvasProps {
  project: KeychainProject;
  selection: SelectionTarget;
  issues: ValidationIssue[];
  bezierEditMode: boolean;
  bezierSubMode: 'draw' | 'edit';
  onChangeBezierSubMode: (mode: 'draw' | 'edit') => void;
  onExitBezierEdit: () => void;
  onCommitCustomBezierFrame: (points: BezierPoint[]) => void;
  brushMode: boolean;
  brushInitialTool?: 'brush' | 'bezier';
  onExitBrushMode: () => void;
  onCommitBrushDrawing: (items: PatternStrokeItem[]) => void;
  onSelect: (target: SelectionTarget) => void;
  onTransientChange: (updater: (prev: KeychainProject) => KeychainProject) => void;
  onCommitSnapshot: (snapshotBeforeGesture: KeychainProject) => void;
  onHoleDragEnd?: (snapshotBeforeGesture: KeychainProject) => void;
  onGenerateContourForObjects?: (ids: string[]) => Promise<void>;
  onDeleteObjects?: (ids: string[]) => void;
  onDropSymbol: (shape: SymbolShape, xMm: number, yMm: number) => void;
  onDropCustomSymbol: (assetId: string, xMm: number, yMm: number) => void;
  onChangeMaterial: (material: MaterialPresetId) => void;
  onZoomChange?: (zoom: number) => void;
}

type GestureState =
  | {
      mode: 'move-object';
      objectId: string;
      startMm: { x: number; y: number };
      startObjX: number;
      startObjY: number;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'move-objects';
      startMm: { x: number; y: number };
      startPositions: Record<string, { x: number; y: number }>;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'marquee';
      startMm: { x: number; y: number };
      curMm: { x: number; y: number };
      additive: boolean;
      baseIds: string[];
      moved: boolean;
    }
  | {
      mode: 'move-hole';
      startMm: { x: number; y: number };
      startHoleX: number;
      startHoleY: number;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'rotate-object';
      objectId: string;
      cx: number;
      cy: number;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'resize-object';
      objectId: string;
      cx: number;
      cy: number;
      startDist: number;
      startWidth: number;
      startHeight: number;
      startFontSize: number;
      isText: boolean;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'move-bezier-node';
      nodeIndex: number;
      startMm: { x: number; y: number };
      startNodeX: number;
      startNodeY: number;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    }
  | {
      mode: 'move-bezier-handle';
      nodeIndex: number;
      handleSide: 'in' | 'out';
      anchorX: number;
      anchorY: number;
      beforeSnapshot: KeychainProject;
      moved: boolean;
    };

const round2 = (n: number) => Number(n.toFixed(2));
const round1 = (n: number) => Number(n.toFixed(1));

function getObjectWorldAabb(obj: DesignObject) {
  const dims = getObjectDimensionsMm(obj);
  const hw = dims.width / 2;
  const hh = dims.height / 2;
  const rad = (obj.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const aw = hw * cos + hh * sin;
  const ah = hw * sin + hh * cos;
  return {
    minX: obj.x - aw,
    maxX: obj.x + aw,
    minY: obj.y - ah,
    maxY: obj.y + ah,
  };
}

function getSelectionObjectIds(selection: SelectionTarget): string[] {
  if (!selection) return [];
  if (selection.kind === 'object') return [selection.id];
  if (selection.kind === 'objects') return selection.ids;
  return [];
}

function selectionFromIds(ids: string[]): SelectionTarget {
  if (ids.length === 0) return null;
  if (ids.length === 1) return { kind: 'object', id: ids[0] };
  return { kind: 'objects', ids };
}

function renderSymbolPrimitiveCanvas(
  prim: SymbolPrimitive,
  obj: SymbolObject,
  engraveColor: string,
  idx: number
) {
  const avgScale = (obj.width + obj.height) / 200;
  const strokeInNorm = obj.strokeWidth / Math.max(avgScale, 0.01);
  const useFill = prim.forceFill ? true : prim.forceStroke ? false : obj.filled;
  const fill = useFill ? engraveColor : 'none';
  const stroke = useFill ? 'none' : engraveColor;
  const strokeWidth = useFill ? 0 : strokeInNorm;

  const common = {
    fill,
    stroke,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  if (prim.tag === 'path') {
    return <path key={idx} d={String(prim.attrs.d)} {...common} />;
  }
  if (prim.tag === 'circle') {
    return (
      <circle
        key={idx}
        cx={Number(prim.attrs.cx)}
        cy={Number(prim.attrs.cy)}
        r={Number(prim.attrs.r)}
        {...common}
      />
    );
  }
  if (prim.tag === 'rect') {
    return (
      <rect
        key={idx}
        x={Number(prim.attrs.x)}
        y={Number(prim.attrs.y)}
        width={Number(prim.attrs.width)}
        height={Number(prim.attrs.height)}
        rx={Number(prim.attrs.rx ?? 0)}
        {...common}
      />
    );
  }
  if (prim.tag === 'line') {
    return (
      <line
        key={idx}
        x1={Number(prim.attrs.x1)}
        y1={Number(prim.attrs.y1)}
        x2={Number(prim.attrs.x2)}
        y2={Number(prim.attrs.y2)}
        {...common}
      />
    );
  }
  return <polygon key={idx} points={String(prim.attrs.points)} {...common} />;
}

export const DesignCanvas: React.FC<DesignCanvasProps> = ({
  project,
  selection,
  issues,
  bezierEditMode,
  bezierSubMode,
  onChangeBezierSubMode,
  onExitBezierEdit,
  onCommitCustomBezierFrame,
  brushMode,
  brushInitialTool = 'brush',
  onExitBrushMode,
  onCommitBrushDrawing,
  onSelect,
  onTransientChange,
  onCommitSnapshot,
  onHoleDragEnd,
  onGenerateContourForObjects,
  onDeleteObjects,
  onDropSymbol,
  onDropCustomSymbol,
  onChangeMaterial,
  onZoomChange,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gestureRef = useRef<GestureState | null>(null);
  const penDrawDragIdxRef = useRef<number | null>(null);
  const brushDrawingRef = useRef<BrushPoint[] | null>(null);
  const patternBezierDragIdxRef = useRef<number | null>(null);
  const isErasingRef = useRef(false);
  const eraseBeforeSnapshotRef = useRef<PatternStrokeItem[] | null>(null);
  const patternGestureRef = useRef<
    | {
        mode: 'move-node';
        itemId: string;
        nodeIndex: number;
        startMm: BrushPoint;
        startNodeX: number;
        startNodeY: number;
        beforeSnapshot: PatternStrokeItem[];
        moved: boolean;
      }
    | {
        mode: 'move-handle';
        itemId: string;
        nodeIndex: number;
        handleSide: 'in' | 'out';
        anchorX: number;
        anchorY: number;
        beforeSnapshot: PatternStrokeItem[];
        moved: boolean;
      }
    | null
  >(null);

  const [zoom, setZoom] = useState(1.25);
  const [isDragOver, setIsDragOver] = useState(false);
  const [liveAngleHud, setLiveAngleHud] = useState<number | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [multiContourBusy, setMultiContourBusy] = useState(false);
  const [draftPoints, setDraftPoints] = useState<BezierPoint[]>([]);
  const [hoverMm, setHoverMm] = useState<{ x: number; y: number } | null>(null);
  const [selectedNodeIdx, setSelectedNodeIdx] = useState<number | null>(null);

  const [patternTool, setPatternTool] = useState<
    'brush' | 'bezier' | 'bezier-edit' | 'fill' | 'eraser'
  >('brush');
  const [patternStrokes, setPatternStrokes] = useState<PatternStrokeItem[]>([]);
  const [patternUndoStack, setPatternUndoStack] = useState<PatternStrokeItem[][]>([]);
  const [activeBrushStroke, setActiveBrushStroke] = useState<BrushPoint[] | null>(null);
  const [brushWidthMm, setBrushWidthMm] = useState(0.8);
  const [eraserRadiusMm, setEraserRadiusMm] = useState(2.5);
  const [patternBezierDraft, setPatternBezierDraft] = useState<BezierPoint[]>([]);
  const [patternBezierFilled, setPatternBezierFilled] = useState(false);
  const [patternHoverMm, setPatternHoverMm] = useState<{ x: number; y: number } | null>(null);
  const [selectedPatternBezierId, setSelectedPatternBezierId] = useState<string | null>(null);
  const [selectedPatternNodeIdx, setSelectedPatternNodeIdx] = useState<number | null>(null);
  const [patternStatusMsg, setPatternStatusMsg] = useState<string | null>(null);

  const patternStrokesRef = useRef<PatternStrokeItem[]>(patternStrokes);
  patternStrokesRef.current = patternStrokes;

  useEffect(() => {
    if (!patternStatusMsg) return;
    const t = setTimeout(() => setPatternStatusMsg(null), 2800);
    return () => clearTimeout(t);
  }, [patternStatusMsg]);

  useEffect(() => {
    if (!bezierEditMode || bezierSubMode === 'draw') {
      setDraftPoints([]);
      setHoverMm(null);
      penDrawDragIdxRef.current = null;
    }
    setSelectedNodeIdx(null);
  }, [bezierEditMode, bezierSubMode]);

  useEffect(() => {
    if (brushMode) {
      setPatternTool(brushInitialTool);
      setPatternHoverMm(null);
      setPatternStatusMsg(null);
    } else {
      setPatternStrokes([]);
      setPatternUndoStack([]);
      setActiveBrushStroke(null);
      setPatternBezierDraft([]);
      setPatternHoverMm(null);
      setSelectedPatternBezierId(null);
      setSelectedPatternNodeIdx(null);
      setPatternStatusMsg(null);
      brushDrawingRef.current = null;
      patternBezierDragIdxRef.current = null;
      isErasingRef.current = false;
      eraseBeforeSnapshotRef.current = null;
      patternGestureRef.current = null;
    }
  }, [brushMode, brushInitialTool]);

  const commitActivePatternBezier = useCallback(
    (closed: boolean, enterEdit = true) => {
      if (patternBezierDraft.length < 2) {
        setPatternBezierDraft([]);
        patternBezierDragIdxRef.current = null;
        return null;
      }
      const nextItem: PatternStrokeItem = {
        id: nextStrokeId('bezier'),
        kind: 'bezier',
        points: patternBezierDraft,
        closed,
        filled: closed ? patternBezierFilled : false,
        strokeWidthMm: brushWidthMm,
      };
      setPatternUndoStack((u) => [...u, patternStrokesRef.current]);
      setPatternStrokes((prev) => [...prev, nextItem]);
      setPatternBezierDraft([]);
      patternBezierDragIdxRef.current = null;
      setSelectedPatternBezierId(nextItem.id);
      setSelectedPatternNodeIdx(null);
      if (enterEdit) {
        setPatternTool('bezier-edit');
      }
      return nextItem.id;
    },
    [brushWidthMm, patternBezierDraft, patternBezierFilled]
  );

  const switchPatternTool = useCallback(
    (nextTool: 'brush' | 'bezier' | 'bezier-edit' | 'fill' | 'eraser') => {
      setPatternStatusMsg(null);
      let newlyCommittedId: string | null = null;
      if (patternTool === 'bezier' && patternBezierDraft.length >= 2) {
        newlyCommittedId = commitActivePatternBezier(false, false);
      } else {
        setPatternBezierDraft([]);
        patternBezierDragIdxRef.current = null;
      }

      if (nextTool === 'bezier-edit') {
        if (newlyCommittedId) {
          setSelectedPatternBezierId(newlyCommittedId);
        } else if (
          !selectedPatternBezierId ||
          !patternStrokesRef.current.some(
            (s) => s.id === selectedPatternBezierId && s.kind === 'bezier'
          )
        ) {
          const latestBezier = [...patternStrokesRef.current]
            .reverse()
            .find((s) => s.kind === 'bezier');
          setSelectedPatternBezierId(latestBezier?.id ?? null);
        }
        setSelectedPatternNodeIdx(null);
      }
      setPatternTool(nextTool);
    },
    [commitActivePatternBezier, patternBezierDraft.length, patternTool, selectedPatternBezierId]
  );

  const selectedPatternBezier = useMemo(() => {
    if (!selectedPatternBezierId) return null;
    const found = patternStrokes.find(
      (s): s is Extract<PatternStrokeItem, { kind: 'bezier' }> =>
        s.id === selectedPatternBezierId && s.kind === 'bezier'
    );
    return found ?? null;
  }, [patternStrokes, selectedPatternBezierId]);

  const hasPatternBezierItems = useMemo(
    () => patternStrokes.some((s) => s.kind === 'bezier'),
    [patternStrokes]
  );

  const isToolMode = bezierEditMode || brushMode;

  const updateZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom)).toFixed(2));
      setZoom(clamped);
      onZoomChange?.(clamped);
    },
    [onZoomChange]
  );

  const fitToCanvas = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const availW = Math.max(200, el.clientWidth - 96);
    const availH = Math.max(200, el.clientHeight - 116);
    const neededZoomX = availW / (project.width * BASE_PX_PER_MM);
    const neededZoomY = availH / (project.height * BASE_PX_PER_MM);
    updateZoom(Math.min(2.4, Math.max(0.6, Math.min(neededZoomX, neededZoomY))));
  }, [project.width, project.height, updateZoom]);

  // Fit on initial mount
  useEffect(() => {
    fitToCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pxPerMm = BASE_PX_PER_MM * zoom;
  const canvasPxW = project.width * pxPerMm;
  const canvasPxH = project.height * pxPerMm;

  const material = useMemo(
    () => MATERIAL_PRESETS.find((m) => m.id === project.material) ?? MATERIAL_PRESETS[0],
    [project.material]
  );

  const frameDef = getFrameDefinition(project.frame.type);
  const framePath = frameDef.getPath(
    project.width,
    project.height,
    project.frame.cornerRadius,
    project.frame.customBezierPoints
  );

  const clientToMm = useCallback((clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  }, []);

  const handleStageWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.15 : 0.15;
      updateZoom(zoom + delta);
    }
  };

  // Drag-and-drop from AssetPanel
  const handleDragOver = (e: React.DragEvent) => {
    if (
      e.dataTransfer.types.includes('application/x-keychain-symbol') ||
      e.dataTransfer.types.includes('application/x-keychain-custom-symbol')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const pt = clientToMm(e.clientX, e.clientY);
    const clampedX = round2(Math.min(project.width - 3, Math.max(3, pt.x)));
    const clampedY = round2(Math.min(project.height - 3, Math.max(3, pt.y)));

    const customAssetId = e.dataTransfer.getData('application/x-keychain-custom-symbol');
    if (customAssetId) {
      onDropCustomSymbol(customAssetId, clampedX, clampedY);
      return;
    }

    const shape = e.dataTransfer.getData('application/x-keychain-symbol') as SymbolShape;
    if (!shape) return;
    onDropSymbol(shape, clampedX, clampedY);
  };

  // Start dragging an object (or multi-selection group)
  const handleObjectPointerDown = (e: React.PointerEvent, obj: DesignObject) => {
    if (isToolMode) return;
    e.stopPropagation();

    const currentIds = getSelectionObjectIds(selection);
    if (e.shiftKey) {
      const exists = currentIds.includes(obj.id);
      const nextIds = exists
        ? currentIds.filter((id) => id !== obj.id)
        : [...currentIds, obj.id];
      onSelect(selectionFromIds(nextIds));
      return;
    }

    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const startMm = clientToMm(e.clientX, e.clientY);

    if (selection?.kind === 'objects' && currentIds.includes(obj.id)) {
      const startPositions: Record<string, { x: number; y: number }> = {};
      for (const item of project.objects) {
        if (currentIds.includes(item.id)) {
          startPositions[item.id] = { x: item.x, y: item.y };
        }
      }
      gestureRef.current = {
        mode: 'move-objects',
        startMm,
        startPositions,
        beforeSnapshot: project,
        moved: false,
      };
      return;
    }

    onSelect({ kind: 'object', id: obj.id });
    gestureRef.current = {
      mode: 'move-object',
      objectId: obj.id,
      startMm,
      startObjX: obj.x,
      startObjY: obj.y,
      beforeSnapshot: project,
      moved: false,
    };
  };

  // Start marquee box-selection on empty stage / frame background
  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (isToolMode || e.button !== 0) return;
    if (
      stageRef.current &&
      e.target === stageRef.current &&
      (e.nativeEvent.offsetX > stageRef.current.clientWidth ||
        e.nativeEvent.offsetY > stageRef.current.clientHeight)
    ) {
      return;
    }
    const startMm = clientToMm(e.clientX, e.clientY);
    const baseIds = e.shiftKey ? getSelectionObjectIds(selection) : [];
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gestureRef.current = {
      mode: 'marquee',
      startMm,
      curMm: startMm,
      additive: e.shiftKey,
      baseIds,
      moved: false,
    };
    setMarqueeBox(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g || g.mode !== 'marquee') return;
    const curMm = clientToMm(e.clientX, e.clientY);
    g.curMm = curMm;
    const dist = Math.hypot(curMm.x - g.startMm.x, curMm.y - g.startMm.y);
    if (dist >= 0.8) {
      g.moved = true;
      const x1 = Math.min(g.startMm.x, curMm.x);
      const y1 = Math.min(g.startMm.y, curMm.y);
      const x2 = Math.max(g.startMm.x, curMm.x);
      const y2 = Math.max(g.startMm.y, curMm.y);
      setMarqueeBox({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });

      const hitIds = project.objects
        .filter((o) => {
          const box = getObjectWorldAabb(o);
          return !(box.maxX < x1 || box.minX > x2 || box.maxY < y1 || box.minY > y2);
        })
        .map((o) => o.id);

      const merged = g.additive
        ? Array.from(new Set([...g.baseIds, ...hitIds]))
        : hitIds;
      const curIds = getSelectionObjectIds(selection);
      if (
        merged.length !== curIds.length ||
        merged.some((id, idx) => curIds[idx] !== id)
      ) {
        onSelect(selectionFromIds(merged));
      }
    }
  };

  const handleStagePointerUp = () => {
    const g = gestureRef.current;
    if (!g || g.mode !== 'marquee') return;
    gestureRef.current = null;
    setMarqueeBox(null);
    if (!g.moved && !g.additive) {
      onSelect(null);
    }
  };

  // Start dragging the hole
  const handleHolePointerDown = (e: React.PointerEvent) => {
    if (isToolMode) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    onSelect({ kind: 'hole' });
    const startMm = clientToMm(e.clientX, e.clientY);
    gestureRef.current = {
      mode: 'move-hole',
      startMm,
      startHoleX: project.hole.x,
      startHoleY: project.hole.y,
      beforeSnapshot: project,
      moved: false,
    };
  };

  // Start rotating selected object
  const handleRotatePointerDown = (e: React.PointerEvent, obj: DesignObject) => {
    if (isToolMode) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gestureRef.current = {
      mode: 'rotate-object',
      objectId: obj.id,
      cx: obj.x,
      cy: obj.y,
      beforeSnapshot: project,
      moved: false,
    };
    setLiveAngleHud(obj.rotation);
  };

  // Start resizing selected object
  const handleResizePointerDown = (e: React.PointerEvent, obj: DesignObject) => {
    if (isToolMode) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const startMm = clientToMm(e.clientX, e.clientY);
    const dims = getObjectDimensionsMm(obj);
    const dist = Math.max(1, Math.hypot(startMm.x - obj.x, startMm.y - obj.y));
    gestureRef.current = {
      mode: 'resize-object',
      objectId: obj.id,
      cx: obj.x,
      cy: obj.y,
      startDist: dist,
      startWidth: obj.type === 'symbol' ? obj.width : dims.width,
      startHeight: obj.type === 'symbol' ? obj.height : dims.height,
      startFontSize: obj.type === 'text' ? obj.fontSize : 6,
      isText: obj.type === 'text',
      beforeSnapshot: project,
      moved: false,
    };
  };

  const clampCanvasMm = useCallback(
    (raw: { x: number; y: number }) => ({
      x: round2(Math.min(project.width, Math.max(0, raw.x))),
      y: round2(Math.min(project.height, Math.max(0, raw.y))),
    }),
    [project.height, project.width]
  );

  const closeThreshMm = Math.max(2.0, 10 / pxPerMm);

  const handleSvgPointerDown = (e: React.PointerEvent) => {
    if (brushMode) {
      if (e.button !== 0) return;
      e.stopPropagation();
      const pt = clampCanvasMm(clientToMm(e.clientX, e.clientY));
      setPatternHoverMm(pt);

      if (patternTool === 'brush') {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        brushDrawingRef.current = [pt];
        setActiveBrushStroke([pt]);
      } else if (patternTool === 'eraser') {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        isErasingRef.current = true;
        eraseBeforeSnapshotRef.current = patternStrokesRef.current;
        setPatternStrokes((prev) => erasePatternStrokes(prev, pt, eraserRadiusMm));
      } else if (patternTool === 'fill') {
        const res = paintBucketFillPattern(
          patternStrokesRef.current,
          pt,
          project.width,
          project.height
        );
        if (res.changed) {
          setPatternUndoStack((u) => [...u, patternStrokesRef.current]);
          setPatternStrokes(res.items);
          setPatternStatusMsg(null);
        } else if (res.message) {
          setPatternStatusMsg(res.message);
        }
      } else if (patternTool === 'bezier-edit') {
        const hitId = findPatternBezierHit(
          patternStrokesRef.current,
          pt,
          Math.max(2.4, 8 / pxPerMm)
        );
        if (hitId) {
          setSelectedPatternBezierId(hitId);
          setSelectedPatternNodeIdx(null);
        } else {
          setSelectedPatternNodeIdx(null);
        }
      } else if (patternTool === 'bezier') {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        if (
          patternBezierDraft.length >= 3 &&
          Math.hypot(pt.x - patternBezierDraft[0].x, pt.y - patternBezierDraft[0].y) <=
            closeThreshMm
        ) {
          commitActivePatternBezier(true, true);
          return;
        }
        const newIdx = patternBezierDraft.length;
        patternBezierDragIdxRef.current = newIdx;
        setPatternBezierDraft((prev) => [
          ...prev,
          { x: pt.x, y: pt.y, handleIn: null, handleOut: null },
        ]);
      }
      return;
    }

    if (!bezierEditMode) return;
    if (bezierSubMode === 'edit') {
      e.stopPropagation();
      setSelectedNodeIdx(null);
      return;
    }
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const pt = clampCanvasMm(clientToMm(e.clientX, e.clientY));

    if (
      draftPoints.length >= 3 &&
      Math.hypot(pt.x - draftPoints[0].x, pt.y - draftPoints[0].y) <= closeThreshMm
    ) {
      onCommitCustomBezierFrame(draftPoints);
      setDraftPoints([]);
      setHoverMm(null);
      penDrawDragIdxRef.current = null;
      onChangeBezierSubMode('edit');
      return;
    }

    const newIdx = draftPoints.length;
    penDrawDragIdxRef.current = newIdx;
    setDraftPoints((prev) => [...prev, { x: pt.x, y: pt.y, handleIn: null, handleOut: null }]);
    setSelectedNodeIdx(newIdx);
  };

  const handleBezierNodePointerDown = (e: React.PointerEvent, idx: number, pt: BezierPoint) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelectedNodeIdx(idx);
    const startMm = clientToMm(e.clientX, e.clientY);
    gestureRef.current = {
      mode: 'move-bezier-node',
      nodeIndex: idx,
      startMm,
      startNodeX: pt.x,
      startNodeY: pt.y,
      beforeSnapshot: project,
      moved: false,
    };
  };

  const handleBezierHandlePointerDown = (
    e: React.PointerEvent,
    idx: number,
    side: 'in' | 'out',
    anchor: BezierPoint
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelectedNodeIdx(idx);
    gestureRef.current = {
      mode: 'move-bezier-handle',
      nodeIndex: idx,
      handleSide: side,
      anchorX: anchor.x,
      anchorY: anchor.y,
      beforeSnapshot: project,
      moved: false,
    };
  };

  const handlePatternBezierNodePointerDown = (
    e: React.PointerEvent,
    itemId: string,
    idx: number,
    pt: BezierPoint
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelectedPatternBezierId(itemId);
    setSelectedPatternNodeIdx(idx);
    const startMm = clientToMm(e.clientX, e.clientY);
    patternGestureRef.current = {
      mode: 'move-node',
      itemId,
      nodeIndex: idx,
      startMm,
      startNodeX: pt.x,
      startNodeY: pt.y,
      beforeSnapshot: patternStrokesRef.current,
      moved: false,
    };
  };

  const handlePatternBezierHandlePointerDown = (
    e: React.PointerEvent,
    itemId: string,
    idx: number,
    side: 'in' | 'out',
    anchor: BezierPoint
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setSelectedPatternBezierId(itemId);
    setSelectedPatternNodeIdx(idx);
    patternGestureRef.current = {
      mode: 'move-handle',
      itemId,
      nodeIndex: idx,
      handleSide: side,
      anchorX: anchor.x,
      anchorY: anchor.y,
      beforeSnapshot: patternStrokesRef.current,
      moved: false,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    if (brushMode) {
      const pt = clampCanvasMm(clientToMm(e.clientX, e.clientY));
      setPatternHoverMm(pt);

      const pg = patternGestureRef.current;
      if (pg) {
        if (pg.mode === 'move-node') {
          const dx = pt.x - pg.startMm.x;
          const dy = pt.y - pg.startMm.y;
          if (Math.hypot(dx, dy) > 0.05) pg.moved = true;
          const nx = round2(Math.min(project.width, Math.max(0, pg.startNodeX + dx)));
          const ny = round2(Math.min(project.height, Math.max(0, pg.startNodeY + dy)));
          setPatternStrokes((prev) =>
            prev.map((item) =>
              item.id === pg.itemId && item.kind === 'bezier'
                ? {
                    ...item,
                    points: item.points.map((p, idx) =>
                      idx === pg.nodeIndex ? { ...p, x: nx, y: ny } : p
                    ),
                  }
                : item
            )
          );
        } else if (pg.mode === 'move-handle') {
          pg.moved = true;
          const dx = round2(pt.x - pg.anchorX);
          const dy = round2(pt.y - pg.anchorY);
          const breakSymmetry = e.altKey;
          setPatternStrokes((prev) =>
            prev.map((item) => {
              if (item.id !== pg.itemId || item.kind !== 'bezier') return item;
              return {
                ...item,
                points: item.points.map((p, idx) => {
                  if (idx !== pg.nodeIndex) return p;
                  const len = Math.hypot(dx, dy);
                  if (pg.handleSide === 'out') {
                    const nextOut = { dx, dy };
                    let nextIn = p.handleIn ?? null;
                    if (!breakSymmetry && p.handleIn && len > 0.05) {
                      const oppLen = Math.hypot(p.handleIn.dx, p.handleIn.dy);
                      nextIn = {
                        dx: round2((-dx / len) * oppLen),
                        dy: round2((-dy / len) * oppLen),
                      };
                    }
                    return { ...p, handleOut: nextOut, handleIn: nextIn };
                  } else {
                    const nextIn = { dx, dy };
                    let nextOut = p.handleOut ?? null;
                    if (!breakSymmetry && p.handleOut && len > 0.05) {
                      const oppLen = Math.hypot(p.handleOut.dx, p.handleOut.dy);
                      nextOut = {
                        dx: round2((-dx / len) * oppLen),
                        dy: round2((-dy / len) * oppLen),
                      };
                    }
                    return { ...p, handleIn: nextIn, handleOut: nextOut };
                  }
                }),
              };
            })
          );
        }
        return;
      }

      if (patternTool === 'brush' && brushDrawingRef.current) {
        const pts = brushDrawingRef.current;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.25) {
          pts.push(pt);
          setActiveBrushStroke([...pts]);
        }
      } else if (patternTool === 'eraser' && isErasingRef.current) {
        setPatternStrokes((prev) => erasePatternStrokes(prev, pt, eraserRadiusMm));
      } else if (patternTool === 'bezier' && patternBezierDragIdxRef.current !== null) {
        const dragIdx = patternBezierDragIdxRef.current;
        setPatternBezierDraft((prev) =>
          prev.map((p, idx) => {
            if (idx !== dragIdx) return p;
            const dx = pt.x - p.x;
            const dy = pt.y - p.y;
            if (Math.hypot(dx, dy) < 0.45) {
              return { ...p, handleIn: null, handleOut: null };
            }
            return {
              ...p,
              handleOut: { dx: round2(dx), dy: round2(dy) },
              handleIn: { dx: round2(-dx), dy: round2(-dy) },
            };
          })
        );
      }
      return;
    }

    if (bezierEditMode && bezierSubMode === 'draw') {
      const pt = clampCanvasMm(clientToMm(e.clientX, e.clientY));
      setHoverMm(pt);
      const dragIdx = penDrawDragIdxRef.current;
      if (dragIdx !== null) {
        setDraftPoints((prev) =>
          prev.map((p, idx) => {
            if (idx !== dragIdx) return p;
            const dx = pt.x - p.x;
            const dy = pt.y - p.y;
            if (Math.hypot(dx, dy) < 0.45) {
              return { ...p, handleIn: null, handleOut: null };
            }
            return {
              ...p,
              handleOut: { dx: round2(dx), dy: round2(dy) },
              handleIn: { dx: round2(-dx), dy: round2(-dy) },
            };
          })
        );
      }
      return;
    }

    const g = gestureRef.current;
    if (!g) return;
    const curMm = clientToMm(e.clientX, e.clientY);

    if (g.mode === 'move-object') {
      const dx = curMm.x - g.startMm.x;
      const dy = curMm.y - g.startMm.y;
      if (Math.hypot(dx, dy) > 0.05) g.moved = true;
      const nx = round2(g.startObjX + dx);
      const ny = round2(g.startObjY + dy);
      onTransientChange((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === g.objectId ? { ...o, x: nx, y: ny } : o
        ),
      }));
    } else if (g.mode === 'move-objects') {
      const dx = curMm.x - g.startMm.x;
      const dy = curMm.y - g.startMm.y;
      if (Math.hypot(dx, dy) > 0.05) g.moved = true;
      onTransientChange((prev) => ({
        ...prev,
        objects: prev.objects.map((o) => {
          const basePos = g.startPositions[o.id];
          if (!basePos) return o;
          return {
            ...o,
            x: round2(basePos.x + dx),
            y: round2(basePos.y + dy),
          };
        }),
      }));
    } else if (g.mode === 'move-hole') {
      const dx = curMm.x - g.startMm.x;
      const dy = curMm.y - g.startMm.y;
      if (Math.hypot(dx, dy) > 0.05) g.moved = true;
      const nx = round2(Math.min(project.width + 25, Math.max(-25, g.startHoleX + dx)));
      const ny = round2(Math.min(project.height + 25, Math.max(-25, g.startHoleY + dy)));
      onTransientChange((prev) => ({
        ...prev,
        hole: { ...prev.hole, x: nx, y: ny },
      }));
    } else if (g.mode === 'rotate-object') {
      g.moved = true;
      let deg = (Math.atan2(curMm.y - g.cy, curMm.x - g.cx) * 180) / Math.PI + 90;
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15;
      }
      const rounded = round1(deg);
      setLiveAngleHud(rounded);
      onTransientChange((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === g.objectId ? { ...o, rotation: rounded } : o
        ),
      }));
    } else if (g.mode === 'resize-object') {
      g.moved = true;
      const curDist = Math.max(0.5, Math.hypot(curMm.x - g.cx, curMm.y - g.cy));
      const ratio = Math.max(0.15, curDist / g.startDist);
      onTransientChange((prev) => ({
        ...prev,
        objects: prev.objects.map((o) => {
          if (o.id !== g.objectId) return o;
          if (o.type === 'symbol') {
            return {
              ...o,
              width: round2(Math.min(78, Math.max(MIN_OBJECT_SIZE_MM, g.startWidth * ratio))),
              height: round2(Math.min(78, Math.max(MIN_OBJECT_SIZE_MM, g.startHeight * ratio))),
            };
          } else {
            return {
              ...o,
              fontSize: round2(
                Math.min(MAX_FONT_SIZE_MM, Math.max(MIN_FONT_SIZE_MM, g.startFontSize * ratio))
              ),
            };
          }
        }),
      }));
    } else if (g.mode === 'move-bezier-node') {
      const dx = curMm.x - g.startMm.x;
      const dy = curMm.y - g.startMm.y;
      if (Math.hypot(dx, dy) > 0.05) g.moved = true;
      const nx = round2(Math.min(project.width, Math.max(0, g.startNodeX + dx)));
      const ny = round2(Math.min(project.height, Math.max(0, g.startNodeY + dy)));
      onTransientChange((prev) => ({
        ...prev,
        frame: {
          ...prev.frame,
          customBezierPoints: (prev.frame.customBezierPoints ?? []).map((p, idx) =>
            idx === g.nodeIndex ? { ...p, x: nx, y: ny } : p
          ),
        },
      }));
    } else if (g.mode === 'move-bezier-handle') {
      g.moved = true;
      const dx = round2(curMm.x - g.anchorX);
      const dy = round2(curMm.y - g.anchorY);
      const breakSymmetry = e.altKey;
      onTransientChange((prev) => ({
        ...prev,
        frame: {
          ...prev.frame,
          customBezierPoints: (prev.frame.customBezierPoints ?? []).map((p, idx) => {
            if (idx !== g.nodeIndex) return p;
            const len = Math.hypot(dx, dy);
            if (g.handleSide === 'out') {
              const nextOut = { dx, dy };
              let nextIn = p.handleIn ?? null;
              if (!breakSymmetry && p.handleIn && len > 0.05) {
                const oppLen = Math.hypot(p.handleIn.dx, p.handleIn.dy);
                nextIn = {
                  dx: round2((-dx / len) * oppLen),
                  dy: round2((-dy / len) * oppLen),
                };
              }
              return { ...p, handleOut: nextOut, handleIn: nextIn };
            } else {
              const nextIn = { dx, dy };
              let nextOut = p.handleOut ?? null;
              if (!breakSymmetry && p.handleOut && len > 0.05) {
                const oppLen = Math.hypot(p.handleOut.dx, p.handleOut.dy);
                nextOut = {
                  dx: round2((-dx / len) * oppLen),
                  dy: round2((-dy / len) * oppLen),
                };
              }
              return { ...p, handleIn: nextIn, handleOut: nextOut };
            }
          }),
        },
      }));
    }
  };

  const handleSvgPointerUp = () => {
    if (brushMode) {
      const pg = patternGestureRef.current;
      if (pg) {
        patternGestureRef.current = null;
        if (pg.moved) {
          setPatternUndoStack((u) => [...u, pg.beforeSnapshot]);
        }
      }
      if (brushDrawingRef.current) {
        const finalized = brushDrawingRef.current;
        brushDrawingRef.current = null;
        setActiveBrushStroke(null);
        if (finalized.length > 0) {
          setPatternUndoStack((u) => [...u, patternStrokesRef.current]);
          setPatternStrokes((prev) => [
            ...prev,
            {
              id: nextStrokeId('brush'),
              kind: 'freehand',
              points: finalized,
              strokeWidthMm: brushWidthMm,
            },
          ]);
        }
      }
      if (isErasingRef.current) {
        isErasingRef.current = false;
        const snap = eraseBeforeSnapshotRef.current;
        eraseBeforeSnapshotRef.current = null;
        if (snap && patternStrokesRef.current !== snap) {
          setPatternUndoStack((u) => [...u, snap]);
        }
      }
      if (patternBezierDragIdxRef.current !== null) {
        patternBezierDragIdxRef.current = null;
      }
      return;
    }

    if (penDrawDragIdxRef.current !== null) {
      penDrawDragIdxRef.current = null;
    }
    const g = gestureRef.current;
    if (!g || g.mode === 'marquee') return;
    gestureRef.current = null;
    setLiveAngleHud(null);
    if (g.moved) {
      if (g.mode === 'move-hole' && onHoleDragEnd) {
        onHoleDragEnd(g.beforeSnapshot);
      } else {
        onCommitSnapshot(g.beforeSnapshot);
      }
    }
  };

  const selectedIds = useMemo(() => getSelectionObjectIds(selection), [selection]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedObj =
    selection?.kind === 'object'
      ? project.objects.find((o) => o.id === selection.id) ?? null
      : null;
  const selectedObjects = useMemo(
    () =>
      selection?.kind === 'objects'
        ? project.objects.filter((o) => selectedIdSet.has(o.id))
        : [],
    [project.objects, selectedIdSet, selection?.kind]
  );
  const multiGroupBounds = useMemo(() => {
    if (selectedObjects.length < 2) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const o of selectedObjects) {
      const box = getObjectWorldAabb(o);
      if (box.minX < minX) minX = box.minX;
      if (box.minY < minY) minY = box.minY;
      if (box.maxX > maxX) maxX = box.maxX;
      if (box.maxY > maxY) maxY = box.maxY;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }, [selectedObjects]);

  const selectedObjDims = selectedObj ? getObjectDimensionsMm(selectedObj) : null;
  const holeHasIssue = issues.some((i) => i.target === 'hole' && i.severity === 'error');
  const errorObjIds = new Set(
    issues.filter((i) => i.target === 'object' && i.severity === 'error').map((i) => i.targetId)
  );

  // Ruler tick marks (in mm)
  const xTicks = useMemo(() => {
    const arr: number[] = [];
    for (let m = 0; m <= project.width; m += 1) arr.push(m);
    return arr;
  }, [project.width]);

  const yTicks = useMemo(() => {
    const arr: number[] = [];
    for (let m = 0; m <= project.height; m += 1) arr.push(m);
    return arr;
  }, [project.height]);

  // Screen-constant handle size in mm coordinates
  const handleRadiusMm = 4.2 / pxPerMm;
  const strokeHandleMm = 1.5 / pxPerMm;
  const rotateStemMm = 18 / pxPerMm;

  const editBezierPoints = project.frame.customBezierPoints ?? [];
  const isNearCloseTarget =
    bezierEditMode &&
    bezierSubMode === 'draw' &&
    draftPoints.length >= 3 &&
    hoverMm !== null &&
    Math.hypot(hoverMm.x - draftPoints[0].x, hoverMm.y - draftPoints[0].y) <= closeThreshMm;
  const isNearPatternCloseTarget =
    brushMode &&
    patternTool === 'bezier' &&
    patternBezierDraft.length >= 3 &&
    patternHoverMm !== null &&
    Math.hypot(
      patternHoverMm.x - patternBezierDraft[0].x,
      patternHoverMm.y - patternBezierDraft[0].y
    ) <= closeThreshMm;

  return (
    <main className="relative flex flex-1 flex-col overflow-hidden studio-grid-bg">
      {/* Canvas Top Control Strip */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3 py-2 backdrop-blur-xs">
        {/* Material preview selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
            材質預覽：
          </span>
          {MATERIAL_PRESETS.map((mat) => (
            <button
              key={mat.id}
              type="button"
              onClick={() => onChangeMaterial(mat.id)}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                project.material === mat.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {mat.label}
            </button>
          ))}
        </div>

        {/* Zoom controls (does not change exported mm dimensions) */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateZoom(zoom - 0.2)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            title="縮小檢視"
            aria-label="縮小檢視"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center font-mono-tabular text-[11px] font-medium text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => updateZoom(zoom + 0.2)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            title="放大檢視"
            aria-label="放大檢視"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToCanvas}
            className="ml-1 inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            title="適合畫布檢視"
          >
            <Maximize2 className="h-3 w-3" />
            適合畫布
          </button>
          <button
            type="button"
            onClick={() => updateZoom(1)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            title="重設縮放為 100%"
          >
            <RotateCcw className="h-3 w-3" />
            100%
          </button>
        </div>
      </div>

      {/* Bézier Pen Tool Contextual Strip */}
      {bezierEditMode && (
        <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50/95 px-3 py-2 text-xs text-blue-950">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-blue-900">
              <PenTool className="h-3.5 w-3.5" />
              {bezierSubMode === 'draw' ? '貝茲繪圖筆：繪製新外框' : '貝茲繪圖筆：編輯外框節點'}
            </span>
            <span className="font-mono-tabular text-[11px] text-blue-800">
              {bezierSubMode === 'draw'
                ? `已放 ${draftPoints.length} 點`
                : `共 ${editBezierPoints.length} 點${selectedNodeIdx !== null ? ` · 第 ${selectedNodeIdx + 1} 點` : ''}`}
            </span>
            <span className="hidden text-[11px] text-blue-700 md:inline">
              {bezierSubMode === 'draw'
                ? '點擊畫布新增頂點，按住拖曳可拉出曲線控制柄，點擊起點即可封閉。'
                : '拖曳方點移動頂點、拖曳圓點調整曲率（按住 Alt 可單側折角），點擊線段 + 新增節點。'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {bezierSubMode === 'draw' ? (
              <>
                <button
                  type="button"
                  disabled={draftPoints.length === 0}
                  onClick={() => setDraftPoints((prev) => prev.slice(0, -1))}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Undo2 className="h-3 w-3" />
                  復原一點
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const presetPts = createDefaultBezierFramePoints(project.width, project.height);
                    onCommitCustomBezierFrame(presetPts);
                    setDraftPoints([]);
                    onChangeBezierSubMode('edit');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  載入基礎圓形節點
                </button>
                <button
                  type="button"
                  disabled={draftPoints.length < 3}
                  onClick={() => {
                    onCommitCustomBezierFrame(draftPoints);
                    setDraftPoints([]);
                    onChangeBezierSubMode('edit');
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300 whitespace-nowrap"
                >
                  <Check className="h-3 w-3" />
                  封閉完成
                </button>
                <button
                  type="button"
                  onClick={onExitBezierEdit}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <X className="h-3 w-3" />
                  取消
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={selectedNodeIdx === null || selectedNodeIdx >= editBezierPoints.length}
                  onClick={() => {
                    if (selectedNodeIdx === null) return;
                    onCommitCustomBezierFrame(
                      toggleBezierNodeSmooth(editBezierPoints, selectedNodeIdx)
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Spline className="h-3 w-3" />
                  平滑 / 尖角切換
                </button>
                <button
                  type="button"
                  disabled={selectedNodeIdx === null || editBezierPoints.length <= 3}
                  onClick={() => {
                    if (selectedNodeIdx === null || editBezierPoints.length <= 3) return;
                    const next = editBezierPoints.filter((_, i) => i !== selectedNodeIdx);
                    onCommitCustomBezierFrame(next);
                    setSelectedNodeIdx(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Trash2 className="h-3 w-3" />
                  刪除節點
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBezierSubMode('draw')}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <PenTool className="h-3 w-3" />
                  重新繪製
                </button>
                <button
                  type="button"
                  onClick={onExitBezierEdit}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Check className="h-3 w-3" />
                  完成編輯
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Pattern Drawing Contextual Strip (Brush / Bézier Pen / Curve Edit / Paint Bucket / Eraser) */}
      {brushMode && (
        <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50/95 px-3 py-2 text-xs text-blue-950">
          <div className="flex flex-wrap items-center gap-2">
            {/* Sub-tool switcher */}
            <div className="inline-flex flex-wrap rounded-lg border border-blue-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => switchPatternTool('brush')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  patternTool === 'brush'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Brush className="h-3 w-3" />
                畫筆
              </button>
              <button
                type="button"
                onClick={() => switchPatternTool('bezier')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  patternTool === 'bezier'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <PenTool className="h-3 w-3" />
                貝茲曲線筆
              </button>
              <button
                type="button"
                disabled={!hasPatternBezierItems && patternBezierDraft.length < 2}
                onClick={() => switchPatternTool('bezier-edit')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                  patternTool === 'bezier-edit'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Spline className="h-3 w-3" />
                編輯曲線
              </button>
              <button
                type="button"
                onClick={() => switchPatternTool('fill')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  patternTool === 'fill'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <PaintBucket className="h-3 w-3" />
                油漆桶
              </button>
              <button
                type="button"
                onClick={() => switchPatternTool('eraser')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  patternTool === 'eraser'
                    ? 'bg-red-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Eraser className="h-3 w-3" />
                橡皮擦
              </button>
            </div>

            {patternTool === 'eraser' && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-blue-900">
                <span>擦除半徑</span>
                <input
                  type="range"
                  min={1.0}
                  max={6.0}
                  step={0.5}
                  value={eraserRadiusMm}
                  onChange={(e) => setEraserRadiusMm(Number(e.target.value))}
                  className="w-20 accent-red-600"
                />
                <span className="w-11 font-mono-tabular font-medium">
                  {eraserRadiusMm.toFixed(1)} mm
                </span>
              </label>
            )}

            {(patternTool === 'brush' || patternTool === 'bezier') && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-blue-900">
                <span>線寬</span>
                <input
                  type="range"
                  min={0.3}
                  max={3.0}
                  step={0.1}
                  value={brushWidthMm}
                  onChange={(e) => setBrushWidthMm(Number(e.target.value))}
                  className="w-20 accent-blue-600"
                />
                <span className="w-11 font-mono-tabular font-medium">
                  {brushWidthMm.toFixed(1)} mm
                </span>
              </label>
            )}

            {patternTool === 'bezier' && (
              <>
                <button
                  type="button"
                  onClick={() => setPatternBezierFilled((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    patternBezierFilled
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-blue-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  封閉填滿：{patternBezierFilled ? '開' : '關'}
                </button>
                <span className="text-[11px] text-blue-800">
                  {patternBezierDraft.length === 0
                    ? '點擊下錨點，拖曳拉出曲線；點回起點封閉或雙擊結束後可編修節點'
                    : `已標記 ${patternBezierDraft.length} 點`}
                </span>
              </>
            )}

            {patternTool === 'bezier-edit' && (
              <>
                {selectedPatternBezier ? (
                  <>
                    <button
                      type="button"
                      disabled={
                        selectedPatternNodeIdx === null ||
                        selectedPatternNodeIdx >= selectedPatternBezier.points.length
                      }
                      onClick={() => {
                        if (selectedPatternNodeIdx === null) return;
                        setPatternUndoStack((u) => [...u, patternStrokes]);
                        setPatternStrokes((prev) =>
                          prev.map((item) =>
                            item.id === selectedPatternBezier.id && item.kind === 'bezier'
                              ? {
                                  ...item,
                                  points: toggleBezierNodeSmooth(
                                    item.points,
                                    selectedPatternNodeIdx,
                                    item.closed
                                  ),
                                }
                              : item
                          )
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Spline className="h-3 w-3" />
                      平滑 / 尖角
                    </button>
                    <button
                      type="button"
                      disabled={
                        selectedPatternNodeIdx === null ||
                        selectedPatternBezier.points.length <=
                          (selectedPatternBezier.closed ? 3 : 2)
                      }
                      onClick={() => {
                        if (selectedPatternNodeIdx === null) return;
                        setPatternUndoStack((u) => [...u, patternStrokes]);
                        setPatternStrokes((prev) =>
                          prev.map((item) =>
                            item.id === selectedPatternBezier.id && item.kind === 'bezier'
                              ? {
                                  ...item,
                                  points: item.points.filter((_, i) => i !== selectedPatternNodeIdx),
                                }
                              : item
                          )
                        );
                        setSelectedPatternNodeIdx(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Trash2 className="h-3 w-3" />
                      刪除節點
                    </button>
                    <button
                      type="button"
                      disabled={selectedPatternBezier.points.length < 3}
                      onClick={() => {
                        setPatternUndoStack((u) => [...u, patternStrokes]);
                        setPatternStrokes((prev) =>
                          prev.map((item) =>
                            item.id === selectedPatternBezier.id && item.kind === 'bezier'
                              ? {
                                  ...item,
                                  closed: !item.closed,
                                  filled: !item.closed ? item.filled : false,
                                }
                              : item
                          )
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                    >
                      {selectedPatternBezier.closed ? '轉為開放曲線' : '封閉曲線'}
                    </button>
                    <button
                      type="button"
                      disabled={selectedPatternBezier.points.length < 3}
                      onClick={() => {
                        setPatternUndoStack((u) => [...u, patternStrokes]);
                        setPatternStrokes((prev) =>
                          prev.map((item) =>
                            item.id === selectedPatternBezier.id && item.kind === 'bezier'
                              ? {
                                  ...item,
                                  closed: true,
                                  filled: !item.filled,
                                }
                              : item
                          )
                        );
                      }}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                        selectedPatternBezier.closed && selectedPatternBezier.filled
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-blue-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {selectedPatternBezier.closed && selectedPatternBezier.filled
                        ? '已填滿（切回外框）'
                        : '填滿此曲線'}
                    </button>
                    <span className="hidden text-[11px] text-blue-700 xl:inline">
                      拖曳方點移動節點、圓點調整控制柄（Alt 可單側折角），點擊 + 新增節點
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-blue-800">
                    點擊畫布上的貝茲曲線即可選取並編輯節點與控制柄
                  </span>
                )}
              </>
            )}

            {patternTool === 'fill' && (
              <span className="text-[11px] text-blue-800">
                點擊封閉圖形內部或線框即可填滿／取消填滿
              </span>
            )}

            {patternTool === 'brush' && (
              <span className="font-mono-tabular text-[11px] text-blue-800">
                共 {patternStrokes.length} 道圖元
              </span>
            )}

            {patternStatusMsg && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                {patternStatusMsg}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {patternTool === 'bezier' && patternBezierDraft.length >= 2 && (
              <button
                type="button"
                onClick={() => commitActivePatternBezier(false, true)}
                className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100/60 whitespace-nowrap"
              >
                <Spline className="h-3 w-3" />
                完成並編輯曲線
              </button>
            )}
            {patternTool === 'bezier-edit' && (
              <button
                type="button"
                onClick={() => switchPatternTool('bezier')}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <PenTool className="h-3 w-3" />
                + 繪製新曲線
              </button>
            )}
            <button
              type="button"
              disabled={
                !(
                  (patternTool === 'bezier' && patternBezierDraft.length > 0) ||
                  patternUndoStack.length > 0
                )
              }
              onClick={() => {
                if (patternTool === 'bezier' && patternBezierDraft.length > 0) {
                  setPatternBezierDraft((prev) => prev.slice(0, -1));
                  return;
                }
                if (patternUndoStack.length > 0) {
                  const last = patternUndoStack[patternUndoStack.length - 1];
                  setPatternUndoStack((u) => u.slice(0, -1));
                  setPatternStrokes(last);
                  setSelectedPatternNodeIdx(null);
                }
              }}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <Undo2 className="h-3 w-3" />
              {patternTool === 'bezier' && patternBezierDraft.length > 0 ? '復原一點' : '復原'}
            </button>
            <button
              type="button"
              disabled={patternStrokes.length === 0 && patternBezierDraft.length === 0}
              onClick={() => {
                if (patternStrokes.length > 0) {
                  setPatternUndoStack((u) => [...u, patternStrokes]);
                }
                setPatternStrokes([]);
                setPatternBezierDraft([]);
                setSelectedPatternBezierId(null);
                setSelectedPatternNodeIdx(null);
                patternBezierDragIdxRef.current = null;
              }}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              <Trash2 className="h-3 w-3" />
              清空重畫
            </button>
            <button
              type="button"
              disabled={patternStrokes.length === 0 && patternBezierDraft.length < 2}
              onClick={() => {
                const finalItems: PatternStrokeItem[] =
                  patternBezierDraft.length >= 2
                    ? [
                        ...patternStrokes,
                        {
                          id: nextStrokeId('bezier'),
                          kind: 'bezier',
                          points: patternBezierDraft,
                          closed: false,
                          filled: false,
                          strokeWidthMm: brushWidthMm,
                        },
                      ]
                    : patternStrokes;
                onCommitBrushDrawing(finalItems);
                setPatternStrokes([]);
                setPatternUndoStack([]);
                setPatternBezierDraft([]);
                setActiveBrushStroke(null);
                setSelectedPatternBezierId(null);
                setSelectedPatternNodeIdx(null);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300 whitespace-nowrap"
            >
              <Check className="h-3 w-3" />
              完成加入畫布
            </button>
            <button
              type="button"
              onClick={onExitBrushMode}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <X className="h-3 w-3" />
              取消
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Stage */}
      <div
        ref={stageRef}
        onWheel={handleStageWheel}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className="relative min-h-0 flex-1 overflow-auto"
      >
        <div className="flex min-h-full w-max min-w-full items-center justify-center p-12 sm:p-14">
          <div
            className={`relative shrink-0 select-none transition-shadow ${
              isDragOver ? 'ring-2 ring-blue-500 ring-offset-4 rounded-sm' : ''
            }`}
            style={{
              width: canvasPxW,
              height: canvasPxH,
            }}
          >
          {/* Top Millimeter Ruler */}
          <div
            className="pointer-events-none absolute -top-6 left-0 h-5 border-b border-slate-300 bg-white/80"
            style={{ width: canvasPxW }}
            aria-hidden="true"
          >
            {xTicks.map((mm) => {
              const isMajor = mm % 10 === 0;
              const isMid = mm % 5 === 0 && !isMajor;
              if (!isMajor && !isMid && pxPerMm < 5) return null;
              return (
                <div
                  key={mm}
                  className="absolute bottom-0 border-l border-slate-400"
                  style={{
                    left: mm * pxPerMm,
                    height: isMajor ? 10 : isMid ? 6 : 3,
                  }}
                >
                  {isMajor && (
                    <span className="absolute -top-3.5 -translate-x-1/2 font-mono-tabular text-[9px] text-slate-500">
                      {mm}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Left Millimeter Ruler */}
          <div
            className="pointer-events-none absolute -left-6 top-0 w-5 border-r border-slate-300 bg-white/80"
            style={{ height: canvasPxH }}
            aria-hidden="true"
          >
            {yTicks.map((mm) => {
              const isMajor = mm % 10 === 0;
              const isMid = mm % 5 === 0 && !isMajor;
              if (!isMajor && !isMid && pxPerMm < 5) return null;
              return (
                <div
                  key={mm}
                  className="absolute right-0 border-t border-slate-400"
                  style={{
                    top: mm * pxPerMm,
                    width: isMajor ? 10 : isMid ? 6 : 3,
                  }}
                >
                  {isMajor && (
                    <span className="absolute -left-5 -translate-y-1/2 font-mono-tabular text-[9px] text-slate-500">
                      {mm}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Dimension Badge below canvas */}
          <div className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono-tabular text-[11px] font-semibold text-slate-600">
            成品尺寸：{project.width} × {project.height} mm
          </div>

          {/* Interactive Vector SVG Canvas (1 unit = 1 mm) */}
          <svg
            ref={svgRef}
            width={canvasPxW}
            height={canvasPxH}
            viewBox={`0 0 ${project.width} ${project.height}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            onPointerLeave={() => setPatternHoverMm(null)}
            onDoubleClick={() => {
              if (brushMode && patternTool === 'bezier' && patternBezierDraft.length >= 2) {
                commitActivePatternBezier(false, true);
              }
            }}
            className={`block overflow-visible ${
              (bezierEditMode && bezierSubMode === 'draw') ||
              (brushMode && patternTool !== 'bezier-edit')
                ? 'cursor-crosshair'
                : ''
            }`}
            style={{ touchAction: 'none' }}
          >
            <defs>
              <filter id="keychain-drop-shadow" x="-12%" y="-12%" width="124%" height="124%">
                <feDropShadow dx="0" dy="0.8" stdDeviation="1.1" floodColor="#0f172a" floodOpacity="0.14" />
              </filter>
              <mask id="keychain-hole-mask">
                <rect
                  x={-40}
                  y={-40}
                  width={project.width + 80}
                  height={project.height + 80}
                  fill="white"
                />
                {project.hole.enabled && (
                  <circle
                    cx={project.hole.x}
                    cy={project.hole.y}
                    r={project.hole.diameter / 2}
                    fill="black"
                  />
                )}
              </mask>
            </defs>

            {/* Bounding mm workspace reference box */}
            <rect
              x={0}
              y={0}
              width={project.width}
              height={project.height}
              fill="transparent"
              stroke={
                isToolMode
                  ? 'rgba(37, 99, 235, 0.55)'
                  : 'rgba(148, 163, 184, 0.45)'
              }
              strokeDasharray={`${2 / pxPerMm} ${2 / pxPerMm}`}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1}
              pointerEvents={isToolMode ? 'all' : 'none'}
            />

            {/* Material Keychain Body */}
            <path
              d={framePath}
              fill={material.fill}
              fillOpacity={bezierEditMode && bezierSubMode === 'draw' ? 0.3 : 1}
              mask="url(#keychain-hole-mask)"
              filter="url(#keychain-drop-shadow)"
              pointerEvents="none"
            />

            {/* ENGRAVE Objects */}
            <g
              id="canvas-engrave-layer"
              pointerEvents={isToolMode ? 'none' : 'auto'}
              opacity={bezierEditMode && bezierSubMode === 'draw' ? 0.35 : 1}
            >
              {project.objects.map((obj) => {
                const isSelected = selectedIdSet.has(obj.id);
                const dims = getObjectDimensionsMm(obj);
                const hasError = errorObjIds.has(obj.id);

                if (obj.type === 'symbol') {
                  const hitW = Math.max(dims.width, 5);
                  const hitH = Math.max(dims.height, 5);

                  if (obj.shape === 'custom-svg' && obj.customSvg) {
                    const [vx, vy, vw, vh] = obj.customSvg.viewBox;
                    const sx = obj.width / Math.max(vw, 0.01);
                    const sy = obj.height / Math.max(vh, 0.01);
                    const cx = vx + vw / 2;
                    const cy = vy + vh / 2;

                    return (
                      <g
                        key={obj.id}
                        transform={`translate(${obj.x}, ${obj.y}) rotate(${obj.rotation})`}
                        onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                        className="cursor-move"
                      >
                        <rect
                          x={-hitW / 2}
                          y={-hitH / 2}
                          width={hitW}
                          height={hitH}
                          fill="transparent"
                        />
                        <g
                          transform={`scale(${sx}, ${sy}) translate(${-cx}, ${-cy})`}
                          style={{ color: material.engravePreview }}
                          dangerouslySetInnerHTML={{ __html: obj.customSvg.innerSvg }}
                        />
                        {hasError && !isSelected && (
                          <rect
                            x={-dims.width / 2}
                            y={-dims.height / 2}
                            width={dims.width}
                            height={dims.height}
                            fill="none"
                            stroke="#DC2626"
                            strokeWidth={strokeHandleMm}
                            strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                            pointerEvents="none"
                          />
                        )}
                      </g>
                    );
                  }

                  const symDef = getSymbolDefinition(obj.shape);
                  const sx = obj.width / 100;
                  const sy = obj.height / 100;

                  return (
                    <g
                      key={obj.id}
                      transform={`translate(${obj.x}, ${obj.y}) rotate(${obj.rotation})`}
                      onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                      className="cursor-move"
                    >
                      {/* Invisible generous touch/click hit box */}
                      <rect
                        x={-hitW / 2}
                        y={-hitH / 2}
                        width={hitW}
                        height={hitH}
                        fill="transparent"
                      />
                      <g transform={`scale(${sx}, ${sy}) translate(-50, -50)`}>
                        {symDef.primitives.map((p, idx) =>
                          renderSymbolPrimitiveCanvas(p, obj, material.engravePreview, idx)
                        )}
                      </g>
                      {hasError && !isSelected && (
                        <rect
                          x={-dims.width / 2}
                          y={-dims.height / 2}
                          width={dims.width}
                          height={dims.height}
                          fill="none"
                          stroke="#DC2626"
                          strokeWidth={strokeHandleMm}
                          strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  );
                }

                // TextObject
                const textObj = obj as TextObject;
                const fontOpt = getFontOption(textObj.fontId);
                const lines = textObj.content.split(/\r?\n/);
                const lineHeight = textObj.fontSize * (textObj.lineHeight ?? 1.25);
                const letterSpacingMm = textObj.letterSpacing ?? 0;
                const totalH = (lines.length - 1) * lineHeight;
                const anchor =
                  textObj.align === 'left'
                    ? 'start'
                    : textObj.align === 'right'
                    ? 'end'
                    : 'middle';
                const xShift =
                  textObj.align === 'left'
                    ? -dims.width / 2 + 0.4
                    : textObj.align === 'right'
                    ? dims.width / 2 - 0.4
                    : 0;

                return (
                  <g
                    key={obj.id}
                    transform={`translate(${obj.x}, ${obj.y}) rotate(${obj.rotation})`}
                    onPointerDown={(e) => handleObjectPointerDown(e, obj)}
                    className="cursor-move"
                  >
                    <rect
                      x={-Math.max(dims.width, 6) / 2}
                      y={-Math.max(dims.height, 5) / 2}
                      width={Math.max(dims.width, 6)}
                      height={Math.max(dims.height, 5)}
                      fill="transparent"
                    />
                    <text
                      x={xShift}
                      textAnchor={anchor}
                      fontFamily={fontOpt.cssFamily}
                      fontSize={textObj.fontSize}
                      fontWeight={textObj.bold ? 700 : 400}
                      fontStyle={textObj.italic ? 'italic' : 'normal'}
                      letterSpacing={letterSpacingMm !== 0 ? letterSpacingMm : undefined}
                      fill={textObj.filled ? material.engravePreview : 'none'}
                      stroke={textObj.filled ? 'none' : material.engravePreview}
                      strokeWidth={textObj.filled ? 0 : textObj.strokeWidth}
                      style={{ userSelect: 'none' }}
                    >
                      {lines.map((line, i) => (
                        <tspan
                          key={i}
                          x={xShift}
                          y={-totalH / 2 + i * lineHeight}
                          dominantBaseline="central"
                        >
                          {line || ' '}
                        </tspan>
                      ))}
                    </text>
                    {hasError && !isSelected && (
                      <rect
                        x={-dims.width / 2}
                        y={-dims.height / 2}
                        width={dims.width}
                        height={dims.height}
                        fill="none"
                        stroke="#DC2626"
                        strokeWidth={strokeHandleMm}
                        strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}
            </g>

            {/* HOLE Layer */}
            {project.hole.enabled && (
              <g
                onPointerDown={handleHolePointerDown}
                pointerEvents={isToolMode ? 'none' : 'auto'}
                opacity={bezierEditMode && bezierSubMode === 'draw' ? 0.35 : 1}
                className={isToolMode ? '' : 'cursor-move'}
              >
                {/* Invisible hit ring for easy touch */}
                <circle
                  cx={project.hole.x}
                  cy={project.hole.y}
                  r={Math.max(project.hole.diameter / 2 + 1.2, 3.2)}
                  fill="transparent"
                />
                <circle
                  cx={project.hole.x}
                  cy={project.hole.y}
                  r={project.hole.diameter / 2}
                  fill="none"
                  stroke={holeHasIssue ? '#DC2626' : material.holePreview}
                  strokeWidth={strokeHandleMm * 1.15}
                />
                {selection?.kind === 'hole' && !isToolMode && (
                  <>
                    <circle
                      cx={project.hole.x}
                      cy={project.hole.y}
                      r={project.hole.diameter / 2 + 1}
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth={strokeHandleMm}
                      strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                      pointerEvents="none"
                    />
                    <line
                      x1={project.hole.x - 1.2}
                      y1={project.hole.y}
                      x2={project.hole.x + 1.2}
                      y2={project.hole.y}
                      stroke="#2563EB"
                      strokeWidth={strokeHandleMm * 0.8}
                      pointerEvents="none"
                    />
                    <line
                      x1={project.hole.x}
                      y1={project.hole.y - 1.2}
                      x2={project.hole.x}
                      y2={project.hole.y + 1.2}
                      stroke="#2563EB"
                      strokeWidth={strokeHandleMm * 0.8}
                      pointerEvents="none"
                    />
                  </>
                )}
              </g>
            )}

            {/* CUT Frame Outline */}
            <path
              d={framePath}
              fill="none"
              stroke={material.frameStrokePreview}
              strokeOpacity={bezierEditMode && bezierSubMode === 'draw' ? 0.25 : 1}
              strokeDasharray={
                bezierEditMode && bezierSubMode === 'draw'
                  ? `${3 / pxPerMm} ${2 / pxPerMm}`
                  : undefined
              }
              strokeWidth={strokeHandleMm * 1.1}
              pointerEvents="none"
            />

            {/* Bézier Pen Drawing Overlay */}
            {bezierEditMode && bezierSubMode === 'draw' && (
              <g>
                {draftPoints.length >= 2 && (
                  <path
                    d={buildOpenBezierPath(draftPoints)}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth={strokeHandleMm * 1.3}
                    pointerEvents="none"
                  />
                )}
                {draftPoints.length >= 1 && hoverMm && (
                  <path
                    d={buildSegmentPreviewPath(draftPoints[draftPoints.length - 1], hoverMm)}
                    fill="none"
                    stroke={isNearCloseTarget ? '#059669' : '#3B82F6'}
                    strokeWidth={strokeHandleMm}
                    strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                    pointerEvents="none"
                  />
                )}
                {draftPoints.map((pt, idx) => {
                  const isStart = idx === 0;
                  return (
                    <g key={idx} pointerEvents="none">
                      {pt.handleIn && (
                        <>
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x + pt.handleIn.dx}
                            y2={pt.y + pt.handleIn.dy}
                            stroke="#60A5FA"
                            strokeWidth={strokeHandleMm * 0.85}
                          />
                          <circle
                            cx={pt.x + pt.handleIn.dx}
                            cy={pt.y + pt.handleIn.dy}
                            r={handleRadiusMm * 0.85}
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm}
                          />
                        </>
                      )}
                      {pt.handleOut && (
                        <>
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x + pt.handleOut.dx}
                            y2={pt.y + pt.handleOut.dy}
                            stroke="#60A5FA"
                            strokeWidth={strokeHandleMm * 0.85}
                          />
                          <circle
                            cx={pt.x + pt.handleOut.dx}
                            cy={pt.y + pt.handleOut.dy}
                            r={handleRadiusMm * 0.85}
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm}
                          />
                        </>
                      )}
                      {isStart && isNearCloseTarget && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={handleRadiusMm * 2.2}
                          fill="rgba(5, 150, 105, 0.16)"
                          stroke="#059669"
                          strokeWidth={strokeHandleMm * 1.1}
                        />
                      )}
                      <rect
                        x={pt.x - handleRadiusMm}
                        y={pt.y - handleRadiusMm}
                        width={handleRadiusMm * 2}
                        height={handleRadiusMm * 2}
                        rx={handleRadiusMm * 0.2}
                        fill={isStart ? '#059669' : '#2563EB'}
                        stroke="#FFFFFF"
                        strokeWidth={strokeHandleMm}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Bézier Node & Handle Editing Overlay */}
            {bezierEditMode && bezierSubMode === 'edit' && editBezierPoints.length >= 3 && (
              <g>
                {/* Midpoint insertion markers */}
                {editBezierPoints.map((pt, idx) => {
                  const nextPt = editBezierPoints[(idx + 1) % editBezierPoints.length];
                  const mid = getBezierSegmentMidpoint(pt, nextPt);
                  return (
                    <g
                      key={`mid-${idx}`}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const next = insertBezierNodeAtSegment(editBezierPoints, idx);
                        onCommitCustomBezierFrame(next);
                        setSelectedNodeIdx(idx + 1);
                      }}
                    >
                      <circle
                        cx={mid.x}
                        cy={mid.y}
                        r={handleRadiusMm * 1.8}
                        fill="transparent"
                      />
                      <circle
                        cx={mid.x}
                        cy={mid.y}
                        r={handleRadiusMm * 0.85}
                        fill="#FFFFFF"
                        fillOpacity={0.9}
                        stroke="#64748B"
                        strokeWidth={strokeHandleMm * 0.85}
                        pointerEvents="none"
                      />
                      <line
                        x1={mid.x - handleRadiusMm * 0.42}
                        y1={mid.y}
                        x2={mid.x + handleRadiusMm * 0.42}
                        y2={mid.y}
                        stroke="#475569"
                        strokeWidth={strokeHandleMm * 0.75}
                        pointerEvents="none"
                      />
                      <line
                        x1={mid.x}
                        y1={mid.y - handleRadiusMm * 0.42}
                        x2={mid.x}
                        y2={mid.y + handleRadiusMm * 0.42}
                        stroke="#475569"
                        strokeWidth={strokeHandleMm * 0.75}
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}

                {/* Control handles & anchors */}
                {editBezierPoints.map((pt, idx) => {
                  const isNodeSel = selectedNodeIdx === idx;
                  return (
                    <g key={`node-${idx}`}>
                      {pt.handleIn && (
                        <>
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x + pt.handleIn.dx}
                            y2={pt.y + pt.handleIn.dy}
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm * 0.9}
                            pointerEvents="none"
                          />
                          <circle
                            cx={pt.x + pt.handleIn.dx}
                            cy={pt.y + pt.handleIn.dy}
                            r={handleRadiusMm * 2.1}
                            fill="transparent"
                            className="cursor-grab active:cursor-grabbing"
                            onPointerDown={(e) => handleBezierHandlePointerDown(e, idx, 'in', pt)}
                          />
                          <circle
                            cx={pt.x + pt.handleIn.dx}
                            cy={pt.y + pt.handleIn.dy}
                            r={handleRadiusMm * 0.9}
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm}
                            pointerEvents="none"
                          />
                        </>
                      )}

                      {pt.handleOut && (
                        <>
                          <line
                            x1={pt.x}
                            y1={pt.y}
                            x2={pt.x + pt.handleOut.dx}
                            y2={pt.y + pt.handleOut.dy}
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm * 0.9}
                            pointerEvents="none"
                          />
                          <circle
                            cx={pt.x + pt.handleOut.dx}
                            cy={pt.y + pt.handleOut.dy}
                            r={handleRadiusMm * 2.1}
                            fill="transparent"
                            className="cursor-grab active:cursor-grabbing"
                            onPointerDown={(e) => handleBezierHandlePointerDown(e, idx, 'out', pt)}
                          />
                          <circle
                            cx={pt.x + pt.handleOut.dx}
                            cy={pt.y + pt.handleOut.dy}
                            r={handleRadiusMm * 0.9}
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm}
                            pointerEvents="none"
                          />
                        </>
                      )}

                      {/* Anchor node */}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={handleRadiusMm * 2.3}
                        fill="transparent"
                        className="cursor-move"
                        onPointerDown={(e) => handleBezierNodePointerDown(e, idx, pt)}
                      />
                      <rect
                        x={pt.x - handleRadiusMm * 1.1}
                        y={pt.y - handleRadiusMm * 1.1}
                        width={handleRadiusMm * 2.2}
                        height={handleRadiusMm * 2.2}
                        rx={handleRadiusMm * 0.25}
                        fill={isNodeSel ? '#2563EB' : '#FFFFFF'}
                        stroke="#2563EB"
                        strokeWidth={strokeHandleMm * 1.15}
                        pointerEvents="none"
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Pattern Drawing Preview Overlay (Brush / Bézier Pen / Curve Edit / Paint Bucket / Eraser) */}
            {brushMode && (
              <>
                <g pointerEvents="none">
                  {patternStrokes.map((item) => {
                    if (item.kind === 'freehand') {
                      const isFreeFilled = Boolean(item.filled) && item.points.length >= 3;
                      return (
                        <path
                          key={item.id}
                          d={buildSmoothBrushPath(item.points, isFreeFilled)}
                          fill={isFreeFilled ? '#2563EB' : 'none'}
                          fillOpacity={isFreeFilled ? 0.82 : 1}
                          stroke={isFreeFilled ? 'none' : '#2563EB'}
                          strokeWidth={isFreeFilled ? 0 : item.strokeWidthMm}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      );
                    }
                    const isFilled = item.closed && item.filled;
                    return (
                      <path
                        key={item.id}
                        d={buildPatternBezierPath(item.points, item.closed)}
                        fill={isFilled ? '#2563EB' : 'none'}
                        fillOpacity={isFilled ? 0.85 : 1}
                        stroke={isFilled ? (patternTool === 'bezier-edit' && item.id === selectedPatternBezierId ? '#1D4ED8' : 'none') : '#2563EB'}
                        strokeWidth={
                          isFilled
                            ? patternTool === 'bezier-edit' && item.id === selectedPatternBezierId
                              ? strokeHandleMm
                              : 0
                            : item.strokeWidthMm
                        }
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  })}

                  {activeBrushStroke && activeBrushStroke.length > 0 && (
                    <path
                      d={buildSmoothBrushPath(activeBrushStroke)}
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth={brushWidthMm}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {patternTool === 'bezier' && patternBezierDraft.length >= 2 && (
                    <path
                      d={buildOpenBezierPath(patternBezierDraft)}
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth={brushWidthMm}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {patternTool === 'bezier' &&
                    patternBezierDraft.length >= 1 &&
                    patternHoverMm && (
                      <path
                        d={buildSegmentPreviewPath(
                          patternBezierDraft[patternBezierDraft.length - 1],
                          patternHoverMm
                        )}
                        fill="none"
                        stroke={isNearPatternCloseTarget ? '#059669' : '#3B82F6'}
                        strokeWidth={strokeHandleMm}
                        strokeDasharray={`${3 / pxPerMm} ${2 / pxPerMm}`}
                      />
                    )}

                  {patternTool === 'bezier' &&
                    patternBezierDraft.map((pt, idx) => {
                      const isStart = idx === 0;
                      return (
                        <g key={idx}>
                          {pt.handleIn && (
                            <>
                              <line
                                x1={pt.x}
                                y1={pt.y}
                                x2={pt.x + pt.handleIn.dx}
                                y2={pt.y + pt.handleIn.dy}
                                stroke="#60A5FA"
                                strokeWidth={strokeHandleMm * 0.85}
                              />
                              <circle
                                cx={pt.x + pt.handleIn.dx}
                                cy={pt.y + pt.handleIn.dy}
                                r={handleRadiusMm * 0.85}
                                fill="#FFFFFF"
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm}
                              />
                            </>
                          )}
                          {pt.handleOut && (
                            <>
                              <line
                                x1={pt.x}
                                y1={pt.y}
                                x2={pt.x + pt.handleOut.dx}
                                y2={pt.y + pt.handleOut.dy}
                                stroke="#60A5FA"
                                strokeWidth={strokeHandleMm * 0.85}
                              />
                              <circle
                                cx={pt.x + pt.handleOut.dx}
                                cy={pt.y + pt.handleOut.dy}
                                r={handleRadiusMm * 0.85}
                                fill="#FFFFFF"
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm}
                              />
                            </>
                          )}
                          {isStart && isNearPatternCloseTarget && (
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={handleRadiusMm * 2.2}
                              fill="rgba(5, 150, 105, 0.16)"
                              stroke="#059669"
                              strokeWidth={strokeHandleMm * 1.1}
                            />
                          )}
                          <rect
                            x={pt.x - handleRadiusMm}
                            y={pt.y - handleRadiusMm}
                            width={handleRadiusMm * 2}
                            height={handleRadiusMm * 2}
                            rx={handleRadiusMm * 0.2}
                            fill={isStart ? '#059669' : '#2563EB'}
                            stroke="#FFFFFF"
                            strokeWidth={strokeHandleMm}
                          />
                        </g>
                      );
                    })}

                  {patternTool === 'eraser' && patternHoverMm && (
                    <circle
                      cx={patternHoverMm.x}
                      cy={patternHoverMm.y}
                      r={eraserRadiusMm}
                      fill="rgba(239, 68, 68, 0.12)"
                      stroke="#DC2626"
                      strokeWidth={strokeHandleMm}
                      strokeDasharray={`${2.5 / pxPerMm} ${2 / pxPerMm}`}
                    />
                  )}
                </g>

                {/* Interactive Pattern Bézier Curve Node & Handle Editor */}
                {patternTool === 'bezier-edit' && selectedPatternBezier && (
                  <g>
                    {/* Segment midpoint insertion markers */}
                    {selectedPatternBezier.points.map((pt, idx) => {
                      const n = selectedPatternBezier.points.length;
                      if (!selectedPatternBezier.closed && idx >= n - 1) return null;
                      const nextPt = selectedPatternBezier.points[(idx + 1) % n];
                      const mid = getBezierSegmentMidpoint(pt, nextPt);
                      return (
                        <g
                          key={`pmid-${idx}`}
                          className="cursor-pointer"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setPatternUndoStack((u) => [...u, patternStrokes]);
                            setPatternStrokes((prev) =>
                              prev.map((item) =>
                                item.id === selectedPatternBezier.id && item.kind === 'bezier'
                                  ? {
                                      ...item,
                                      points: insertBezierNodeAtSegment(item.points, idx),
                                    }
                                  : item
                              )
                            );
                            setSelectedPatternNodeIdx(idx + 1);
                          }}
                        >
                          <circle
                            cx={mid.x}
                            cy={mid.y}
                            r={handleRadiusMm * 1.8}
                            fill="transparent"
                          />
                          <circle
                            cx={mid.x}
                            cy={mid.y}
                            r={handleRadiusMm * 0.85}
                            fill="#FFFFFF"
                            fillOpacity={0.9}
                            stroke="#64748B"
                            strokeWidth={strokeHandleMm * 0.85}
                            pointerEvents="none"
                          />
                          <line
                            x1={mid.x - handleRadiusMm * 0.42}
                            y1={mid.y}
                            x2={mid.x + handleRadiusMm * 0.42}
                            y2={mid.y}
                            stroke="#475569"
                            strokeWidth={strokeHandleMm * 0.75}
                            pointerEvents="none"
                          />
                          <line
                            x1={mid.x}
                            y1={mid.y - handleRadiusMm * 0.42}
                            x2={mid.x}
                            y2={mid.y + handleRadiusMm * 0.42}
                            stroke="#475569"
                            strokeWidth={strokeHandleMm * 0.75}
                            pointerEvents="none"
                          />
                        </g>
                      );
                    })}

                    {/* Control handles & anchor squares */}
                    {selectedPatternBezier.points.map((pt, idx) => {
                      const isNodeSel = selectedPatternNodeIdx === idx;
                      return (
                        <g key={`pnode-${idx}`}>
                          {pt.handleIn && (
                            <>
                              <line
                                x1={pt.x}
                                y1={pt.y}
                                x2={pt.x + pt.handleIn.dx}
                                y2={pt.y + pt.handleIn.dy}
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm * 0.9}
                                pointerEvents="none"
                              />
                              <circle
                                cx={pt.x + pt.handleIn.dx}
                                cy={pt.y + pt.handleIn.dy}
                                r={handleRadiusMm * 2.1}
                                fill="transparent"
                                className="cursor-grab active:cursor-grabbing"
                                onPointerDown={(e) =>
                                  handlePatternBezierHandlePointerDown(
                                    e,
                                    selectedPatternBezier.id,
                                    idx,
                                    'in',
                                    pt
                                  )
                                }
                              />
                              <circle
                                cx={pt.x + pt.handleIn.dx}
                                cy={pt.y + pt.handleIn.dy}
                                r={handleRadiusMm * 0.9}
                                fill="#FFFFFF"
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm}
                                pointerEvents="none"
                              />
                            </>
                          )}

                          {pt.handleOut && (
                            <>
                              <line
                                x1={pt.x}
                                y1={pt.y}
                                x2={pt.x + pt.handleOut.dx}
                                y2={pt.y + pt.handleOut.dy}
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm * 0.9}
                                pointerEvents="none"
                              />
                              <circle
                                cx={pt.x + pt.handleOut.dx}
                                cy={pt.y + pt.handleOut.dy}
                                r={handleRadiusMm * 2.1}
                                fill="transparent"
                                className="cursor-grab active:cursor-grabbing"
                                onPointerDown={(e) =>
                                  handlePatternBezierHandlePointerDown(
                                    e,
                                    selectedPatternBezier.id,
                                    idx,
                                    'out',
                                    pt
                                  )
                                }
                              />
                              <circle
                                cx={pt.x + pt.handleOut.dx}
                                cy={pt.y + pt.handleOut.dy}
                                r={handleRadiusMm * 0.9}
                                fill="#FFFFFF"
                                stroke="#2563EB"
                                strokeWidth={strokeHandleMm}
                                pointerEvents="none"
                              />
                            </>
                          )}

                          {/* Anchor node */}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={handleRadiusMm * 2.3}
                            fill="transparent"
                            className="cursor-move"
                            onPointerDown={(e) =>
                              handlePatternBezierNodePointerDown(
                                e,
                                selectedPatternBezier.id,
                                idx,
                                pt
                              )
                            }
                          />
                          <rect
                            x={pt.x - handleRadiusMm * 1.1}
                            y={pt.y - handleRadiusMm * 1.1}
                            width={handleRadiusMm * 2.2}
                            height={handleRadiusMm * 2.2}
                            rx={handleRadiusMm * 0.25}
                            fill={isNodeSel ? '#2563EB' : '#FFFFFF'}
                            stroke="#2563EB"
                            strokeWidth={strokeHandleMm * 1.15}
                            pointerEvents="none"
                          />
                        </g>
                      );
                    })}
                  </g>
                )}
              </>
            )}

            {/* Selected Object Transform Box & Handles */}
            {!isToolMode && selectedObj && selectedObjDims && (
              <g
                transform={`translate(${selectedObj.x}, ${selectedObj.y}) rotate(${selectedObj.rotation})`}
              >
                {/* Bounding box */}
                <rect
                  x={-selectedObjDims.width / 2}
                  y={-selectedObjDims.height / 2}
                  width={selectedObjDims.width}
                  height={selectedObjDims.height}
                  fill="none"
                  stroke={errorObjIds.has(selectedObj.id) ? '#DC2626' : '#2563EB'}
                  strokeWidth={strokeHandleMm}
                  strokeDasharray={`${4 / pxPerMm} ${2.5 / pxPerMm}`}
                  pointerEvents="none"
                />

                {/* Rotation stem & handle */}
                <line
                  x1={0}
                  y1={-selectedObjDims.height / 2}
                  x2={0}
                  y2={-selectedObjDims.height / 2 - rotateStemMm}
                  stroke="#2563EB"
                  strokeWidth={strokeHandleMm}
                  pointerEvents="none"
                />
                <circle
                  cx={0}
                  cy={-selectedObjDims.height / 2 - rotateStemMm}
                  r={handleRadiusMm * 2.2}
                  fill="transparent"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => handleRotatePointerDown(e, selectedObj)}
                />
                <circle
                  cx={0}
                  cy={-selectedObjDims.height / 2 - rotateStemMm}
                  r={handleRadiusMm * 1.15}
                  fill="#FFFFFF"
                  stroke="#2563EB"
                  strokeWidth={strokeHandleMm}
                  pointerEvents="none"
                />

                {/* 4 Corner Resize Handles */}
                {[
                  { x: -selectedObjDims.width / 2, y: -selectedObjDims.height / 2, cursor: 'nwse-resize' },
                  { x: selectedObjDims.width / 2, y: -selectedObjDims.height / 2, cursor: 'nesw-resize' },
                  { x: selectedObjDims.width / 2, y: selectedObjDims.height / 2, cursor: 'nwse-resize' },
                  { x: -selectedObjDims.width / 2, y: selectedObjDims.height / 2, cursor: 'nesw-resize' },
                ].map((corner, i) => (
                  <g key={i}>
                    {/* Generous touch target */}
                    <circle
                      cx={corner.x}
                      cy={corner.y}
                      r={handleRadiusMm * 2.4}
                      fill="transparent"
                      style={{ cursor: corner.cursor }}
                      onPointerDown={(e) => handleResizePointerDown(e, selectedObj)}
                    />
                    <rect
                      x={corner.x - handleRadiusMm}
                      y={corner.y - handleRadiusMm}
                      width={handleRadiusMm * 2}
                      height={handleRadiusMm * 2}
                      rx={handleRadiusMm * 0.25}
                      fill="#FFFFFF"
                      stroke="#2563EB"
                      strokeWidth={strokeHandleMm}
                      pointerEvents="none"
                    />
                  </g>
                ))}
              </g>
            )}
            {/* Multi-Selection Outlines & Group Bounding Box */}
            {!isToolMode && selection?.kind === 'objects' && selectedObjects.length >= 2 && (
              <g pointerEvents="none">
                {selectedObjects.map((o) => {
                  const d = getObjectDimensionsMm(o);
                  return (
                    <rect
                      key={`multi-sel-${o.id}`}
                      transform={`translate(${o.x}, ${o.y}) rotate(${o.rotation})`}
                      x={-d.width / 2}
                      y={-d.height / 2}
                      width={d.width}
                      height={d.height}
                      fill="rgba(37, 99, 235, 0.05)"
                      stroke="#3B82F6"
                      strokeWidth={strokeHandleMm * 0.9}
                    />
                  );
                })}
                {multiGroupBounds && (
                  <rect
                    x={multiGroupBounds.x - 0.8}
                    y={multiGroupBounds.y - 0.8}
                    width={multiGroupBounds.w + 1.6}
                    height={multiGroupBounds.h + 1.6}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth={strokeHandleMm * 1.1}
                    strokeDasharray={`${4 / pxPerMm} ${2.5 / pxPerMm}`}
                  />
                )}
              </g>
            )}

            {/* Marquee Box-Selection Overlay */}
            {!isToolMode && marqueeBox && (
              <rect
                x={marqueeBox.x}
                y={marqueeBox.y}
                width={marqueeBox.w}
                height={marqueeBox.h}
                fill="rgba(37, 99, 235, 0.12)"
                stroke="#2563EB"
                strokeWidth={strokeHandleMm * 1.1}
                strokeDasharray={`${4 / pxPerMm} ${2.5 / pxPerMm}`}
                pointerEvents="none"
              />
            )}
          </svg>

          {/* Live rotation angle HUD */}
          {liveAngleHud !== null && (
            <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-white shadow">
              {liveAngleHud}°
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Floating Multi-Selection Quick Action Bar */}
      {!isToolMode && selection?.kind === 'objects' && selectedObjects.length >= 2 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur-xs"
        >
          <span className="font-mono-tabular text-xs font-semibold text-slate-800 whitespace-nowrap">
            已框選 {selectedObjects.length} 個物件
          </span>
          {onGenerateContourForObjects && (
            <button
              type="button"
              disabled={multiContourBusy}
              onClick={async () => {
                if (multiContourBusy) return;
                setMultiContourBusy(true);
                try {
                  await onGenerateContourForObjects(selectedObjects.map((o) => o.id));
                } finally {
                  setMultiContourBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Spline className="h-3.5 w-3.5" />
              {multiContourBusy ? '正在產生外框…' : '一鍵產生圓滑外框'}
            </button>
          )}
          {onDeleteObjects && (
            <button
              type="button"
              onClick={() => onDeleteObjects(selectedObjects.map((o) => o.id))}
              title="刪除選取物件 (Delete)"
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              刪除
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelect(null)}
            title="取消選取"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </main>
  );
};
