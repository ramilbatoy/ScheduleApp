import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/hooks';
import { folderChrome } from '@/ui/folderCardPaint';
import { spacing } from '@/ui/theme';

/**
 * Visual shell only. Children keep the existing folder card (title, details,
 * open tap, and any expand control already on the card).
 */
export function FolderShell({
  children,
  testID,
  stretch = false,
}: {
  children: ReactNode;
  testID?: string;
  stretch?: boolean;
}) {
  const scheme = useTheme().scheme;
  const chrome = folderChrome(scheme);
  const [rowWidth, setRowWidth] = useState(0);
  const tabWidth = rowWidth > 0 ? Math.round(Math.min(120, Math.max(68, rowWidth * 0.38))) : 96;
  const face = Math.max(44, tabWidth - 18);
  return (
    <View
      testID={testID}
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        setRowWidth((prev) => (prev === next ? prev : next));
      }}
      style={[styles.wrap, stretch ? { flex: 1 } : null]}>
      <View style={[styles.tab, { width: tabWidth }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.tabFace, { width: face, backgroundColor: chrome.tab }]} />
        <View style={[styles.tabShoulder, { left: face - 1, borderBottomColor: chrome.tab }]} />
      </View>
      <View style={[styles.back, { backgroundColor: chrome.tab, shadowColor: scheme === 'dark' ? '#000000' : '#3A3F72' }]}>
        <View pointerEvents="none" style={styles.papers}>
          <View style={[styles.paperRear, { backgroundColor: chrome.paperEdge }]} />
          <View style={[styles.paperFront, { backgroundColor: chrome.paper }]} />
        </View>
        <View style={[styles.cover, { backgroundColor: chrome.card }]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14, minWidth: 0 },
  tab: { position: 'absolute', top: 0, left: 16, height: 16, zIndex: 4 },
  tabFace: {
    height: 16,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 3,
  },
  tabShoulder: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
    borderBottomWidth: 16,
    borderRightWidth: 18,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderRightColor: 'transparent',
  },
  back: {
    marginTop: 15,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    borderTopLeftRadius: 4,
    minWidth: 0,
    shadowColor: '#C48A00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  papers: { position: 'absolute', top: 3, left: 10, right: 10, zIndex: 1 },
  paperRear: {
    height: 7,
    marginRight: 8,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  paperFront: {
    height: 12,
    marginTop: -3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 4,
  },
  cover: {
    marginTop: 18,
    borderRadius: 18,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    zIndex: 2,
    minWidth: 0,
  },
});
