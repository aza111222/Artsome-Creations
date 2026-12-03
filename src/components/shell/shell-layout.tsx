"use client";

import { createContext, useContext, useEffect } from "react";

/** A page with its own side panel asks the shell to shrink the main menu to icons. */
export const ShellLayoutContext = createContext<(compact: boolean) => void>(() => {});

export function useCompactMenu(active: boolean) {
  const setCompact = useContext(ShellLayoutContext);
  useEffect(() => {
    setCompact(active);
    return () => setCompact(false);
  }, [active, setCompact]);
}
