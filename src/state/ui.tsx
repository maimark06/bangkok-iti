import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { DayId } from '../lib/types';

export type Tab = 'plan' | 'places' | 'map';

interface UIState {
  tab: Tab;
  setTab: (t: Tab) => void;
  /** Place whose sheet is open, if any. */
  sheetId: string | null;
  openSheet: (id: string) => void;
  closeSheet: () => void;
  /** Day highlighted on the Plan tab; drives the numbered route overlay. */
  selectedDay: DayId;
  setSelectedDay: (d: DayId) => void;
}

const UIContext = createContext<UIState | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<Tab>('plan');
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayId>('fri');

  const openSheet = useCallback((id: string) => setSheetId(id), []);
  const closeSheet = useCallback(() => setSheetId(null), []);

  const value = useMemo(
    () => ({ tab, setTab, sheetId, openSheet, closeSheet, selectedDay, setSelectedDay }),
    [tab, sheetId, selectedDay, openSheet, closeSheet]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI(): UIState {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI outside UIProvider');
  return ctx;
}
