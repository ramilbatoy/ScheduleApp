import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, LayoutAnimation, Platform, Pressable, StyleSheet, UIManager, View } from 'react-native';

import { spacing } from '@/ui/theme';

import { AppText, Icon, type IconName } from './primitives';

/** Classic folder: darker back and tab, bright front, pale sheet in the pocket. */
const BACK = '#FFC107';
const COVER = '#FFE14A';
const PAPER = '#F4F4F4';
const PAPER_EDGE = '#E0E0E0';
const INK = '#1C2430';
const SPRING_DAMPING = 0.72;

if (Platform.OS === 'android' && typeof UIManager.setLayoutAnimationEnabledExperimental === 'function') {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FOLDER_LAYOUT_SPRING = {
  duration: 420,
  create: {
    type: LayoutAnimation.Types.spring,
    property: LayoutAnimation.Properties.opacity,
    springDamping: SPRING_DAMPING,
  },
  update: {
    type: LayoutAnimation.Types.spring,
    springDamping: SPRING_DAMPING,
  },
  delete: {
    type: LayoutAnimation.Types.spring,
    property: LayoutAnimation.Properties.opacity,
    springDamping: SPRING_DAMPING,
  },
};

function playFolderSpring() {
  LayoutAnimation.configureNext(FOLDER_LAYOUT_SPRING);
}

function FolderTab({ width }: { width: number }) {
  const shoulder = 18;
  const face = Math.max(44, width - shoulder);
  return (
    <View style={[styles.tab, { width }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.tabFace, { width: face }]} />
      <View style={[styles.tabShoulder, { left: face - 1 }]} />
    </View>
  );
}

/**
 * Folder face matched to a physical file folder: darker tab sloping into the
 * back, a pale sheet in the pocket, and a bright front cover. The circular
 * chevron expands the white details card with a spring layout animation.
 * Icon and title stay a sibling button that opens the folder.
 */
export function FolderFace({
  name,
  icon,
  iconColor,
  compact = false,
  expanded,
  onToggle,
  onOpen,
  testID,
  stretch = false,
  details,
  children,
}: {
  name: string;
  icon: string;
  iconColor: string;
  compact?: boolean;
  /** Omit with onToggle to keep the body visible (tasks group cards). */
  expanded?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  testID?: string;
  stretch?: boolean;
  details?: ReactNode;
  children?: ReactNode;
}) {
  const collapsible = !!onToggle;
  const open = collapsible ? !!expanded : true;
  const [rowWidth, setRowWidth] = useState(0);
  const tabWidth = rowWidth > 0 ? Math.round(Math.min(120, Math.max(68, rowWidth * 0.38))) : 96;
  const lift = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(lift, {
      toValue: open ? 1 : 0,
      useNativeDriver: true,
      damping: 16,
      stiffness: 170,
      mass: 0.7,
    }).start();
  }, [lift, open]);

  function toggle() {
    if (!onToggle) return;
    playFolderSpring();
    onToggle();
  }

  const paperY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const spin = lift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const iconBox = compact ? 32 : 40;
  const sheet = onOpen && !children ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open folder ${name}`}
      onPress={onOpen}
      testID={testID ? `${testID}-body` : undefined}
      style={styles.sheet}>
      {details}
    </Pressable>
  ) : (
    <View style={styles.sheet}>
      {details}
      {children}
    </View>
  );
  const body = open ? sheet : null;

  const identity = (
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: compact ? spacing.xs : spacing.sm }}>
      <View style={[styles.iconBox, { width: iconBox, height: iconBox, backgroundColor: `${iconColor}22` }]}>
        <Icon name={icon as IconName} color={iconColor} size={compact ? 18 : 20} />
      </View>
      <AppText variant={compact ? 'label' : 'title'} numberOfLines={2} color={INK} style={{ flex: 1, minWidth: 0 }}>
        {name}
      </AppText>
    </View>
  );

  return (
    <View
      style={[styles.wrap, stretch ? { flex: 1 } : null]}
      testID={testID}
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.width);
        setRowWidth((prev) => (prev === next ? prev : next));
      }}>
      <FolderTab width={tabWidth} />
      <View style={styles.back}>
        <Animated.View pointerEvents="none" style={[styles.papers, { transform: [{ translateY: paperY }] }]}>
          <View style={styles.paperRear} />
          <View style={styles.paperFront} />
        </Animated.View>
        <View style={styles.cover}>
            <View style={styles.header}>
              {onOpen ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open folder ${name}`}
                  onPress={onOpen}
                  testID={testID ? `${testID}-open` : undefined}
                  style={{ flex: 1, minWidth: 0 }}
                  hitSlop={4}>
                  {identity}
                </Pressable>
              ) : (
                identity
              )}
              {collapsible ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${open ? 'Collapse' : 'Expand'} ${name}`}
                  onPress={toggle}
                  testID={testID ? `${testID}-expand` : undefined}
                  hitSlop={8}
                  style={styles.chevronHit}>
                  <Animated.View style={[styles.chevron, { transform: [{ rotate: spin }] }]}>
                    <Icon name="chevron-down" color={INK} size={18} />
                  </Animated.View>
                </Pressable>
              ) : null}
            </View>
        </View>
        {body}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14, minWidth: 0 },
  tab: {
    position: 'absolute',
    top: 0,
    left: 16,
    height: 16,
    zIndex: 4,
  },
  tabFace: {
    height: 16,
    backgroundColor: BACK,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 3,
  },
  /** Short slope where the tab meets the top of the back. */
  tabShoulder: {
    position: 'absolute',
    top: 0,
    width: 0,
    height: 0,
    borderBottomWidth: 16,
    borderRightWidth: 18,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomColor: BACK,
    borderRightColor: 'transparent',
  },
  back: {
    marginTop: 15,
    backgroundColor: BACK,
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
  papers: {
    position: 'absolute',
    top: 3,
    left: 10,
    right: 10,
    zIndex: 1,
  },
  paperRear: {
    height: 7,
    marginRight: 8,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: PAPER_EDGE,
  },
  paperFront: {
    height: 12,
    marginTop: -3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 4,
    backgroundColor: PAPER,
  },
  cover: {
    marginTop: 18,
    backgroundColor: COVER,
    borderRadius: 18,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    zIndex: 2,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  iconBox: { borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chevronHit: { flexShrink: 0 },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: 6,
    marginHorizontal: 8,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: spacing.sm,
    gap: spacing.sm,
    minWidth: 0,
    zIndex: 2,
  },
});
