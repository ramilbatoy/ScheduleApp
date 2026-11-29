import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { FOLDER_GRID_ROW_MIN, folderGridColumns } from '@/ui/layout/folderGrid';

/**
 * Tracks content width (via onLayout) with window width as the first paint fallback.
 * List layout always reports 1 column.
 * Ignores sub-pixel / keyboard noise so column count does not thrash on Android.
 */
export function useFolderGridColumns(layout: 'grid' | 'list' = 'grid') {
  const { width: windowWidth } = useWindowDimensions();
  const [contentWidth, setContentWidth] = useState(windowWidth);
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

  const columns = layout === 'list' ? 1 : folderGridColumns(contentWidth);
  /** Multi-column grids use compact chrome; single-column grid/list stay full. */
  const compact = layout === 'grid' && columns >= 2;
  return { columns: columns as 1 | 2 | 3, contentWidth, onGridLayout, compact, windowWidth };
}
