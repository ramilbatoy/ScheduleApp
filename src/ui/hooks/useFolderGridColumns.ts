import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { FOLDER_GRID_GUTTER, FOLDER_GRID_ROW_MIN, folderGridAllowed, folderGridColumns } from '@/ui/layout/folderGrid';

/** Page padding is 16px each side; the grid wrap's negative gutter adds the same inset back. */
function estimateRowWidth(windowWidth: number): number {
  return Math.max(0, windowWidth - 32 + FOLDER_GRID_GUTTER * 2);
}

/**
 * Tracks content width (via onLayout) with window width as the first paint fallback.
 * List layout always reports 1 column.
 * Ignores sub-pixel / keyboard noise so column count does not thrash on Android.
 */
export function useFolderGridColumns(layout: 'grid' | 'list' = 'grid') {
  const { width: windowWidth } = useWindowDimensions();
  const [contentWidth, setContentWidth] = useState(() => estimateRowWidth(windowWidth));
  const measured = useRef(false);
  const lastWindow = useRef(windowWidth);

  useEffect(() => {
    const delta = windowWidth - lastWindow.current;
    lastWindow.current = windowWidth;
    if (delta === 0) return;
    // A 1px viewport change often never fires onLayout. Shift the last row width by the same delta.
    setContentWidth((prev) => prev + delta);
  }, [windowWidth]);

  const onGridLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w <= 0) return;
    setContentWidth((prev) => {
      const crossesRowMin = (prev < FOLDER_GRID_ROW_MIN) !== (w < FOLDER_GRID_ROW_MIN);
      // Ignore tiny width jitter (Android keyboard / system bars), but never miss the list/grid cutoff.
      if (measured.current && !crossesRowMin && Math.abs(prev - w) < 8) return prev;
      measured.current = true;
      return w;
    });
  }, []);

  const gridAllowed = folderGridAllowed(contentWidth);
  const showGrid = layout === 'grid' && gridAllowed;
  const columns = (showGrid ? folderGridColumns(contentWidth) : 1) as 1 | 2 | 3;
  /** Multi-column grids use compact chrome; list and single-column stay full. */
  const compact = showGrid && columns >= 2;
  return { columns, contentWidth, onGridLayout, compact, windowWidth, gridAllowed, showGrid };
}
