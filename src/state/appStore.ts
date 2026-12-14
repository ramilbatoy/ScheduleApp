import { create } from 'zustand';

import type { AppSettings, DateKey } from '../domain/models';
import type { AppServices } from '../domain/services/container';
import type { EditScope } from '../domain/services/taskService';

type Status = 'loading' | 'ready' | 'error';

/** Day tab Day|Week|Month segment. Footer Calendar is the separate `/calendar` route. */
export type DashMode = 'today' | 'week' | 'month';

interface AppState {
  status: Status;
  error: string | null;
  services: AppServices | null;
  settings: AppSettings | null;
  /** Bumped after every durable write so screens re-query. Cache only; never a source of truth. */
  dataVersion: number;
  drawerOpen: boolean;
  /** UI-only Day|Week|Month focus on the Day (`index`) route. */
  dashMode: DashMode;
  /** Bumped when the Day footer tab asks to reset to today's civil date. */
  dayFocusToken: number;
  /** Bumped when the drawer Back up row should scroll Settings to Backup & restore. */
  settingsBackupToken: number;
  /** NeoPlanner 2.0 event bottom sheet (occurrence id). */
  eventSheetOccurrenceId: string | null;
  /** NeoPlanner 2.0 task quick-view sheet (occurrence id). */
  taskSheetOccurrenceId: string | null;
  /** Quick-add edit popup (edit-task.jpeg / event-edit.jpeg). Not the full-page route. */
  editSheet: { occurrenceId: string; scope: EditScope } | null;
  /** Month/Week day items popup civil date. */
  dayItemsPopupDate: DateKey | null;
  /** Calendar tab: month label shown upper-right in AppHeader. */
  calendarMonthLabel: string | null;
  /** Bumped when header month title is pressed → Calendar opens Go To Date. */
  calendarGoToToken: number;
  /** Events tab drill-down replaces the NeoPlanner header. Null on the hub. */
  eventsDetail: EventsDetailChrome | null;
  /** Bumped by the detail header Back control. */
  eventsBackToken: number;
  /** Bumped by the detail header Search control. */
  eventsSearchToken: number;
  setReady(services: AppServices, settings: AppSettings): void;
  setError(message: string): void;
  setLoading(): void;
  setSettings(settings: AppSettings): void;
  invalidate(): void;
  openDrawer(): void;
  closeDrawer(): void;
  setDashMode(mode: DashMode): void;
  /** Footer Day tab: Month/Week → Day segment and jump the date strip to today. */
  requestDayFocus(): void;
  /** @deprecated Prefer navigating to `/calendar`. Kept for older call sites. */
  requestMonthFocus(): void;
  requestSettingsBackup(): void;
  openEventSheet(occurrenceId: string): void;
  closeEventSheet(): void;
  openTaskSheet(occurrenceId: string): void;
  closeTaskSheet(): void;
  openEditSheet(occurrenceId: string, scope: EditScope): void;
  closeEditSheet(): void;
  openDayItemsPopup(date: DateKey): void;
  closeDayItemsPopup(): void;
  setCalendarMonthLabel(label: string | null): void;
  requestCalendarGoToDate(): void;
  setEventsDetail(detail: EventsDetailChrome | null): void;
  requestEventsBack(): void;
  requestEventsSearch(): void;
}

/** Header chrome for an Events drill-down (Today, This Week, a category, …). */
export interface EventsDetailChrome {
  title: string;
  count: number;
  icon: 'calendar-outline' | 'repeat-outline';
  bubble: string;
  iconColor: string;
  /** Category pages show this color dot instead of the icon bubble. */
  dot: string | null;
  showSearch: boolean;
}

export const useAppStore = create<AppState>((set) => ({
  status: 'loading',
  error: null,
  services: null,
  settings: null,
  dataVersion: 0,
  drawerOpen: false,
  dashMode: 'today',
  dayFocusToken: 0,
  settingsBackupToken: 0,
  eventSheetOccurrenceId: null,
  taskSheetOccurrenceId: null,
  editSheet: null,
  dayItemsPopupDate: null,
  calendarMonthLabel: null,
  calendarGoToToken: 0,
  eventsDetail: null,
  eventsBackToken: 0,
  eventsSearchToken: 0,
  setReady: (services, settings) => set({ status: 'ready', services, settings, error: null }),
  setError: (message) => set({ status: 'error', error: message }),
  setLoading: () => set({ status: 'loading', error: null }),
  setSettings: (settings) =>
    set((s) => ({ settings, drawerOpen: settings.navigation.drawerEnabled ? s.drawerOpen : false })),
  invalidate: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
  openDrawer: () => set((s) => (s.settings?.navigation.drawerEnabled ? { drawerOpen: true } : { drawerOpen: false })),
  closeDrawer: () => set({ drawerOpen: false }),
  setDashMode: (dashMode) => set({ dashMode }),
  requestDayFocus: () => set((s) => ({ dashMode: 'today', dayFocusToken: s.dayFocusToken + 1 })),
  requestMonthFocus: () => set({ dashMode: 'month' }),
  requestSettingsBackup: () => set((s) => ({ settingsBackupToken: s.settingsBackupToken + 1 })),
  openEventSheet: (occurrenceId) =>
    set({ eventSheetOccurrenceId: occurrenceId, taskSheetOccurrenceId: null, dayItemsPopupDate: null, editSheet: null }),
  closeEventSheet: () => set({ eventSheetOccurrenceId: null }),
  openTaskSheet: (occurrenceId) =>
    set({ taskSheetOccurrenceId: occurrenceId, eventSheetOccurrenceId: null, dayItemsPopupDate: null, editSheet: null }),
  closeTaskSheet: () => set({ taskSheetOccurrenceId: null }),
  openEditSheet: (occurrenceId, scope) =>
    set({ editSheet: { occurrenceId, scope }, taskSheetOccurrenceId: null, eventSheetOccurrenceId: null, dayItemsPopupDate: null }),
  closeEditSheet: () => set({ editSheet: null }),
  openDayItemsPopup: (date) => set({ dayItemsPopupDate: date }),
  closeDayItemsPopup: () => set({ dayItemsPopupDate: null }),
  setCalendarMonthLabel: (calendarMonthLabel) => set({ calendarMonthLabel }),
  requestCalendarGoToDate: () => set((s) => ({ calendarGoToToken: s.calendarGoToToken + 1 })),
  setEventsDetail: (eventsDetail) => set({ eventsDetail }),
  requestEventsBack: () => set((s) => ({ eventsBackToken: s.eventsBackToken + 1 })),
  requestEventsSearch: () => set((s) => ({ eventsSearchToken: s.eventsSearchToken + 1 })),
}));

export function useServices(): AppServices {
  const services = useAppStore((s) => s.services);
  if (!services) throw new Error('Services used before the database finished opening.');
  return services;
}

export function useSettings(): AppSettings {
  const settings = useAppStore((s) => s.settings);
  if (!settings) throw new Error('Settings used before load.');
  return settings;
}
