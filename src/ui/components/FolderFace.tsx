import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, LayoutAnimation, Platform, Pressable, StyleSheet, UIManager, View } from 'react-native';

import { spacing } from '@/ui/theme';

import { AppText, Icon, type IconName } from './primitives';

const TAB = '#D97706';
const COVER = '#FBBF24';
const PAPER = '#FFFBEB';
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

/**
 * 3D folder face. The circular chevron expands the white details card with a
 * spring layout animation. Icon and title stay a sibling button that opens
 * the folder, so web buttons are not nested.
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
      <View style={styles.tab} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
      <View style={styles.back}>
        <Animated.View pointerEvents="none" style={[styles.paper, { transform: [{ translateY: paperY }] }]} />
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
  wrap: { marginTop: 12, minWidth: 0 },
  tab: {
    position: 'absolute',
    top: 0,
    left: 12,
    width: 96,
    height: 18,
    backgroundColor: TAB,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomRightRadius: 4,
    zIndex: 3,
  },
  back: {
    marginTop: 12,
    backgroundColor: TAB,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingBottom: 8,
    minWidth: 0,
    shadowColor: '#7C4A03',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
  },
  paper: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    height: 16,
    borderRadius: 8,
    backgroundColor: PAPER,
    zIndex: 0,
  },
  cover: {
    marginTop: 10,
    marginHorizontal: 6,
    backgroundColor: COVER,
    borderRadius: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.55)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    zIndex: 1,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
  iconBox: { borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chevronHit: { flexShrink: 0 },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: 8,
    marginHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: spacing.sm,
    gap: spacing.sm,
    minWidth: 0,
    zIndex: 1,
  },
});
