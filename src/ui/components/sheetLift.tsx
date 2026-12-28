import { useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';

/** Drag the sheet handle up to reveal the rest of a quick-add form. Tap toggles the same lift. */
export function useSheetLift() {
  const [lifted, setLifted] = useState(false);
  const y = useRef(0);
  const panHandlers = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderGrant: (e: GestureResponderEvent) => {
      y.current = e.nativeEvent.pageY;
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const dy = y.current - e.nativeEvent.pageY;
      if (dy > 24) setLifted(true);
      else if (dy < -32) setLifted(false);
    },
  };
  return { lifted, setLifted, panHandlers };
}
