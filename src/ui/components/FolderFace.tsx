import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, LayoutAnimation, Platform, Pressable, StyleSheet, UIManager, View } from 'react-native';

import { spacing } from '@/ui/theme';

import { AppText, Icon, type IconName } from './primitives';

/** Lit manila, matched to a physical folder rather than flat amber blocks. */
const TAB_FACE = '#F8D15C';
const TAB_LIP = '#C98416';
const BOARD = '#E3A822';
const COVER = '#F6C94A';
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

/** Wider toward the base so the right edge slopes down into the board. */
const TAB_STEPS = [62, 72, 82, 92, 96];

function FolderTab() {
  return (
    <View style={styles.tab} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {TAB_STEPS.map((width, index) => {
        const lip = index === TAB_STEPS.length - 1;
        const crown = index === 0;
        return (
          <View
            key={width}
            style={{
              width,
              height: crown ? 6 : 4,
              backgroundColor: lip ? TAB_LIP : TAB_FACE,
              borderTopLeftRadius: crown ? 8 : 0,
              borderTopRightRadius: crown ? 7 : 1,
              borderTopWidth: crown ? 1 : 0,
              borderLeftWidth: crown ? 1 : 0,
              borderColor: 'rgba(255,255,255,0.75)',
            }}>
            {crown ? <View style={styles.tabSheen} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Manila folder face. A tab, rear board, stacked paper edges, and a beveled
 * cover. The circular chevron expands the white details card with a spring
 * layout animation. Icon and title stay a sibling button that opens the
 * folder, so web buttons are not nested.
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
    <View style={[styles.wrap, stretch ? { flex: 1 } : null]} testID={testID}>
      <FolderTab />
      <View style={styles.back}>
        <View pointerEvents="none" style={styles.boardRim} />
        <Animated.View pointerEvents="none" style={[styles.papers, { transform: [{ translateY: paperY }] }]}>
          <View style={[styles.paperEdge, styles.paperRear]} />
          <View style={[styles.paperEdge, styles.paperMid]} />
          <View style={[styles.paperEdge, styles.paperFront]} />
        </Animated.View>
        <View style={styles.coverShell}>
          <View style={styles.cover}>
            <View pointerEvents="none" style={styles.coverSheen} />
            <View pointerEvents="none" style={styles.coverCrease} />
            <View pointerEvents="none" style={styles.coverShade} />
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
        </View>
        {body}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 16, minWidth: 0 },
  tab: {
    position: 'absolute',
    top: 0,
    left: 14,
    width: 96,
    zIndex: 4,
  },
  tabSheen: {
    height: 5,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 6,
    backgroundColor: 'rgba(255,248,214,0.85)',
  },
  back: {
    marginTop: 18,
    backgroundColor: BOARD,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingBottom: 7,
    minWidth: 0,
    shadowColor: '#6B3E08',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 7,
  },
  boardRim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 5,
    backgroundColor: '#C98416',
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
  },
  papers: {
    position: 'absolute',
    top: 4,
    left: 18,
    right: 14,
    zIndex: 1,
  },
  paperEdge: { height: 6, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  paperRear: { backgroundColor: '#C5D69A', marginRight: 10 },
  paperMid: { marginTop: -1, marginLeft: 5, marginRight: 4, backgroundColor: '#E3EEC4' },
  paperFront: { marginTop: -1, marginLeft: 10, backgroundColor: '#F8F3E2', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.8)' },
  coverShell: {
    marginTop: 18,
    marginLeft: 5,
    marginRight: 4,
    backgroundColor: '#C88912',
    borderRadius: 16,
    paddingRight: 5,
    paddingBottom: 5,
    zIndex: 2,
    shadowColor: '#8A5A08',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 3,
  },
  cover: {
    backgroundColor: COVER,
    borderRadius: 15,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.72)',
    borderLeftColor: 'rgba(255,255,255,0.4)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  coverSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: 'rgba(255,236,170,0.85)',
  },
  coverCrease: {
    position: 'absolute',
    top: 15,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(140, 78, 8, 0.22)',
  },
  coverShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 14,
    backgroundColor: 'rgba(140, 78, 8, 0.2)',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0, zIndex: 1 },
  iconBox: { borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chevronHit: { flexShrink: 0 },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,248,230,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8A5A08',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 1,
  },
  sheet: {
    marginTop: 8,
    marginHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3E6C4',
    padding: spacing.sm,
    gap: spacing.sm,
    minWidth: 0,
    zIndex: 2,
    shadowColor: '#8A5A10',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 2,
    elevation: 1,
  },
});
