import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_HEIGHT_MM,
  DEFAULT_HOLE_DIAMETER_MM,
  DEFAULT_WIDTH_MM,
  LOCAL_STORAGE_KEY,
} from '../../data/constants';
import { getFrameDefinition } from '../../data/frames';
import type { KeychainProject } from '../../types/design';

export function createInitialProject(): KeychainProject {
  const frameType = 'rounded-square';
  const def = getFrameDefinition(frameType);
  const holePos = def.getDefaultHolePosition(
    DEFAULT_WIDTH_MM,
    DEFAULT_HEIGHT_MM,
    DEFAULT_HOLE_DIAMETER_MM
  );

  return {
    projectName: 'keychain-design',
    unit: 'mm',
    width: DEFAULT_WIDTH_MM,
    height: DEFAULT_HEIGHT_MM,
    frame: {
      type: frameType,
      cornerRadius: 8,
    },
    hole: {
      enabled: true,
      diameter: DEFAULT_HOLE_DIAMETER_MM,
      x: holePos.x,
      y: holePos.y,
    },
    objects: [
      {
        id: 'symbol-initial-1',
        type: 'symbol',
        shape: 'star',
        x: 25,
        y: 22,
        width: 12,
        height: 12,
        rotation: 0,
        strokeWidth: 0.6,
        filled: true,
        layer: 'ENGRAVE',
      },
      {
        id: 'text-initial-1',
        type: 'text',
        content: 'STUDIO',
        fontId: 'sans',
        fontSize: 5.5,
        x: 25,
        y: 35,
        rotation: 0,
        bold: true,
        italic: false,
        align: 'center',
        filled: true,
        strokeWidth: 0.4,
        layer: 'ENGRAVE',
      },
    ],
    material: 'acrylic-clear',
  };
}

export function createBlankProject(): KeychainProject {
  const frameType = 'rounded-square';
  const def = getFrameDefinition(frameType);
  const holePos = def.getDefaultHolePosition(
    DEFAULT_WIDTH_MM,
    DEFAULT_HEIGHT_MM,
    DEFAULT_HOLE_DIAMETER_MM
  );

  return {
    projectName: 'keychain-design',
    unit: 'mm',
    width: DEFAULT_WIDTH_MM,
    height: DEFAULT_HEIGHT_MM,
    frame: {
      type: frameType,
      cornerRadius: 8,
    },
    hole: {
      enabled: true,
      diameter: DEFAULT_HOLE_DIAMETER_MM,
      x: holePos.x,
      y: holePos.y,
    },
    objects: [],
    material: 'acrylic-clear',
  };
}

function isValidLoadedProject(data: unknown): data is KeychainProject {
  if (!data || typeof data !== 'object') return false;
  const p = data as Partial<KeychainProject>;
  return (
    typeof p.width === 'number' &&
    typeof p.height === 'number' &&
    Boolean(p.frame?.type) &&
    Boolean(p.hole) &&
    Array.isArray(p.objects)
  );
}

export function loadProjectFromStorage(): {
  project: KeychainProject;
  restored: boolean;
  storageError?: string;
} {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      return { project: createInitialProject(), restored: false };
    }
    const parsed = JSON.parse(raw);
    if (isValidLoadedProject(parsed)) {
      return { project: parsed, restored: true };
    }
    return { project: createInitialProject(), restored: false };
  } catch {
    return {
      project: createInitialProject(),
      restored: false,
      storageError: '瀏覽器本機暫存（LocalStorage）目前無法存取，您的設計仍可正常編輯與匯出。',
    };
  }
}

const MAX_HISTORY = 50;

export function useProjectHistory(initialProject: KeychainProject) {
  const [present, setPresent] = useState<KeychainProject>(initialProject);
  const [past, setPast] = useState<KeychainProject[]>([]);
  const [future, setFuture] = useState<KeychainProject[]>([]);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const presentRef = useRef(present);
  presentRef.current = present;

  // Save to LocalStorage whenever committed present changes
  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(present));
      setStorageWarning(null);
    } catch {
      setStorageWarning('無法自動儲存至瀏覽器本機暫存（容量已滿或處於無痕限制模式），建議下載專案 JSON 備份。');
    }
  }, [present]);

  /**
   * Commit a new state onto the Undo history stack.
   */
  const commit = useCallback((updater: KeychainProject | ((prev: KeychainProject) => KeychainProject)) => {
    setPresent((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prev;
      setPast((oldPast) => [...oldPast.slice(-(MAX_HISTORY - 1)), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  /**
   * Transient update for 60fps dragging/resizing/rotating without flooding history.
   * Call `commitSnapshot(beforeDragProject)` on pointerup!
   */
  const setTransient = useCallback(
    (updater: KeychainProject | ((prev: KeychainProject) => KeychainProject)) => {
      setPresent((prev) => (typeof updater === 'function' ? updater(prev) : updater));
    },
    []
  );

  const commitSnapshot = useCallback((snapshotBeforeGesture: KeychainProject) => {
    setPast((oldPast) => [...oldPast.slice(-(MAX_HISTORY - 1)), snapshotBeforeGesture]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast((oldPast) => {
      if (oldPast.length === 0) return oldPast;
      const previous = oldPast[oldPast.length - 1];
      setFuture((oldFuture) => [presentRef.current, ...oldFuture]);
      setPresent(previous);
      return oldPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((oldFuture) => {
      if (oldFuture.length === 0) return oldFuture;
      const next = oldFuture[0];
      setPast((oldPast) => [...oldPast, presentRef.current]);
      setPresent(next);
      return oldFuture.slice(1);
    });
  }, []);

  const resetAll = useCallback((nextProject: KeychainProject) => {
    setPast((oldPast) => [...oldPast.slice(-(MAX_HISTORY - 1)), presentRef.current]);
    setFuture([]);
    setPresent(nextProject);
  }, []);

  return {
    project: present,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    storageWarning,
    commit,
    setTransient,
    commitSnapshot,
    undo,
    redo,
    resetAll,
  };
}
