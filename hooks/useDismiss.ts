'use client';

import { type RefObject, useEffect, useRef } from 'react';

let openMenus = 0;

export const hasOpenMenu = () => openMenus > 0;

/**
 * Closes an inline menu on Escape or a press outside of it.
 * Attach the returned ref to the element that wraps both the trigger and the panel,
 * so a press on the trigger is left to the trigger's own toggle.
 */
export function useDismiss<T extends HTMLElement = HTMLDivElement>(open: boolean, close: () => void): RefObject<T | null> {
  const root = useRef<T>(null);
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return undefined;
    openMenus += 1;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (root.current?.contains(document.activeElement)) {
        root.current.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
      }
      closeRef.current();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      openMenus -= 1;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return root;
}
