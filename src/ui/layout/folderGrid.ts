import type { ViewStyle } from 'react-native';

/** Two columns fit in the folder row measured at a 370px viewport. Narrower rows stay a list. */
export const FOLDER_GRID_ROW_MIN = 346;

/** Horizontal cell inset. The wrap uses the same amount as a negative margin so the row width stays stable. */
export const FOLDER_GRID_GUTTER = 4;

/**
 * Folder / planner grid density from the row's content width.
 *
 * | Content width | Columns |
 * | --- | --- |
 * | &lt; 346 | 1 (callers force list view and hide the grid toggle) |
 * | 346–1023 | 2 |
 * | ≥ 1024 | 3 |
 */
export function folderGridColumns(contentWidth: number): 1 | 2 | 3 {
  if (contentWidth < FOLDER_GRID_ROW_MIN) return 1;
  if (contentWidth < 1024) return 2;
  return 3;
}

export function folderGridAllowed(contentWidth: number): boolean {
  return contentWidth >= FOLDER_GRID_ROW_MIN;
}

/** Historical Week helper name — same breakpoints as {@link folderGridColumns}. */
export function weekFolderColumns(width: number): 1 | 2 | 3 {
  return folderGridColumns(width);
}

/** Percent width + padding for a flex-wrap grid cell. */
export function folderGridCellStyle(columns: 1 | 2 | 3, pad = FOLDER_GRID_GUTTER): ViewStyle {
  const width = columns === 1 ? '100%' : columns === 2 ? '50%' : '33.333%';
  return { width, paddingHorizontal: pad, paddingBottom: pad * 2, minWidth: 0 };
}

export function folderGridWrapStyle(pad = FOLDER_GRID_GUTTER): ViewStyle {
  return { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -pad, alignItems: 'stretch' };
}
