import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Overflow menu that closes on an outside tap (caller) and on system or browser Back.
 * Opening pushes one history entry on web so the browser Back button dismisses the menu.
 */
export function useSheetMenu() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pushed = useRef(false);

  function openMenu() {
    setMenuOpen(true);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.pushState({ sheetMenu: true }, '');
      pushed.current = true;
    }
  }

  function closeMenu() {
    setMenuOpen(false);
    if (Platform.OS === 'web' && pushed.current && typeof window !== 'undefined') {
      pushed.current = false;
      window.history.back();
    }
  }

  function toggleMenu() {
    if (menuOpen) closeMenu();
    else openMenu();
  }

  useEffect(() => {
    if (!menuOpen) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onPop = () => {
        pushed.current = false;
        setMenuOpen(false);
      };
      window.addEventListener('popstate', onPop);
      return () => window.removeEventListener('popstate', onPop);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [menuOpen]);

  return { menuOpen, toggleMenu, closeMenu };
}
