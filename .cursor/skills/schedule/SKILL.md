---
name: schedule
description: >-
  Authoritative playbook for ScheduleApp (display name NeoPlanner, package
  com.dayplanner.app), the offline-first Android scheduling project (Expo +
  TypeScript). Use for every change, review, test,
  APK/web build, or follow-up in this Project. Read this skill before editing
  the app; update the Accomplishments section when a phase, PR, or acceptance
  item lands.
---

# Schedule / DayPlanner skill

## When to use

Use this skill for **any** work on `ramilbatoy/ScheduleApp` (display name NeoPlanner, package `com.dayplanner.app`): features, bugs, docs, APK/web, tests, audits, or reviews in the Scheduling App Project.

## Read first

1. This skill (source of truth for stack + shipped state)
2. `/cursor/stores/self/preferences.md`
3. `/cursor/stores/self/docs/project-context.md`
4. `/cursor/stores/self/docs/architecture-plan.md` (full design)
5. `/cursor/stores/self/internal/requirements-spec.md` (acceptance requirements)
6. Latest open PRs / tip of stack branch (do not reinvent against `main` alone while the stack is unmerged)

## Non-negotiables

- Offline-first; no Firebase/Supabase/backend/auth for core features
- Android is primary; Expo Web for development/testing
- Business logic never imports platform DB APIs; use the repository/`Database` abstraction
- Durable data in SQLite (Android) / IndexedDB-backed memory driver (web); never production-only Zustand/memory
- Carry-forward: **tasks only** (not events), idempotent, preserve `created_at` / deadline / history via occurrences + `completion_history`
- Do not bump dates in a way that destroys history
- Timezone-aware civil dates for `occurrence_date`; timestamps ISO UTC
- No mock data as a stand-in for real persistence; no dead UI controls
- Prefer Auto / included usage for long builds unless the user names a model

## Locked stack

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58 + TypeScript strict; package `com.dayplanner.app`; launcher and header display name **NeoPlanner** (was NeoOrganizer; was DayPlanner in 1.0.0) |
| Nav | Expo Router; tabs **Day** (route `index` / nav id `today`) / **Calendar** (`/calendar` full-month grid + selected-day list) / Tasks / Events (`/events`). Footer icons: Day sun, Calendar calendar, Tasks checkbox, Events **ticket** (`ticket-outline` / `ticket`). Footer Calendar navigates to `/calendar`. Day tab segments are Day / Week / Month; Month is a week accordion only. On `main` (through #52) the Calendar month title sits in AppHeader. On the open #53 branch the month title (`header-calendar-month`, `MMMM yyyy`) sits in the calendar filter row and opens Go to date; AppHeader stays the NeoPlanner brand. Statistics and Settings via drawer; Folders via drawer → `/projects` (hidden tab, `tabBarButton: () => null`) |
| State | Zustand (UI only) |
| Android DB | expo-sqlite |
| Web DB | MemoryDatabase + IndexedDB persistence (`idb`/atomic commit) behind same interface |
| Dates | date-fns |
| Notifications | expo-notifications (Android local; web best-effort while tab open) |
| Calendar UI | Custom month/week/day grids (themed); no `react-native-calendars` in tree |
| Charts | Plain RN `View` charts (no gifted-charts/Victory); themed |
| UI kit | react-native-paper MD3 via token bridge; App* wrappers; Ionicons (`AppIcon`) |
| Theme | `src/theme/` presets + custom HEX; appearance system/light/dark; `app_settings` |
| Backup | JSON export/import; Android folder picker/share; web download/upload |

## Layout (key paths)

- `src/db/` — drivers, migrations, types (schema through **v9** `reminder_modes`; v8 occurrence `end_date`; v7 end_count/reminder_offsets; v6 location/attendees; v5 folder priority `none`; v4 subtask deadlines). Migrations after the 1.4.2 schema (v5) only `ADD COLUMN`
- `src/domain/` — models, repos, services (Task, CarryForward, Recurrence, Reminder, Stats, Backup, Settings, Category, Folder, agenda, `plannerGroups`)
- `src/app/` — Expo Router (tabs, projects/folders, theme-settings, about, item edit, quick-add, categories)
- `src/theme/` — semantic tokens, presets, ThemeProvider, Paper bridge
- `src/ui/` — AppHeader, App* wrappers, DayAgendaSections, DashboardPlanner (Week list + Month accordion), primitives, screens/components. `PlannerFolderGroups.tsx` remains in the tree and is unused by the current Day / Week / Month screens
- `src/platform/` — notifications, backup file I/O adapters
- `docs/information.docx` — in-repo app details (from code); `Finalinstall/` — sideload APKs (gitignored)

## Data model (summary)

- Unified `tasks` + `task_occurrences` with `item_kind` = `task` | `event`
- Also: `recurring_rules`, `categories`, `folders`, `reminders`, `app_settings`, `completion_history`, `task_subtasks` (nested checklist per occurrence)
- Schema **v4**: optional `task_subtasks.deadline_at` (ISO UTC). Schema **v3**: optional `tasks.folder_id`; `tasks.priority_explicit` (existing rows stay explicit). A task has one folder or none. Categories stay separate.
- Unique: one active occurrence per task per day; unique recurrence instance key
- Soft-delete definitions (`deleted_at`); keep history
- Nested subtasks: keyed by `occurrence_id` (+ `parent_subtask_id`); ride with carry-forward; new recurrence instances start empty
- Completing a parent occurrence updates only that occurrence (`taskService.complete`). Subtask completed flags stay as they are. Duplicate copies the checklist and keeps each subtask’s own completed flag
- Multiple deadline reminders are stored as `dl:<minutes>` keys in `tasks.reminder_modes` (schema v9). No new column. Start reminders stay on the existing offset keys

## Product rules already implemented

- Recurrence: daily / weekdays / weekends / weekly days / monthly / yearly / interval / end date; edit/delete this | this-and-following | series
- Stale recurring pending → `missed` when a newer series instance exists (no duplicate day copies)
- Deadlines independent of assigned date
- Quick-add NL: dates, times, `!priority`, `#category`
- Backup: validate → safety copy → single-transaction restore → rebuild notifications; undo last restore
- Theme: system / light / dark + 10 presets + custom HEX + last-used snapshot in `app_settings`
- Header branding: default text **NeoPlanner**; optional local logo bytes in `app_settings` (not the Android launcher icon)
- Folders: explicit task priority always wins; otherwise inherit a named folder priority (`none` does not inherit). A folder **displays and sorts** as the highest incomplete explicit task priority (`effectivePriority`) without overwriting the saved folder priority. New folders store `none` when priority is off or unset (schema v5). Folder target date is a project deadline and never rewrites occurrence dates. Progress is computed. Cards use a classic file-folder shell whose colors follow Settings light/dark. Light: card `#EEF0FF`, tab `#DAD9FF`, icon `#4F46E5`, title `#171B2D`, progress muted lavender (`#D5D4F2` track, `#A7A4E6` fill). Dark: card `#222A44`, tab `#3A4274`, icon `#A5A6FF`, title `#EEF0FF`, progress `#343B62` / `#8E8AC8`. Priority and carried-over colors stay on their own. Tap still opens the folder. Day section headers (Events, Tasks, Completed) expand and collapse; Completed starts collapsed. Backup format 2 includes folders and `navigation` prefs; device notification prefs are not overwritten
- Day listing is `DayAgendaSections`: **Events**, then **Tasks**, then **Completed**. Day is not folder-card first. Week on the open #53 branch is a Monday–Sunday day list (not folder cards). Month is a week accordion and keeps a Completed section. Tasks tab home is search, priority chips, stats cards, a Folders list, and General Tasks (unassigned). Folder **icon and title** still open folder details. Occurrence dates stay authoritative
- Filters: Day and Month use a Filters sheet (4 rows) + `SearchFieldPopup` (tap outside closes; one circled clear) + **one** grid/list toggle. Week uses the same search and filters and is **list only** (no grid toggle, no This Week control). While search text is set the caption is `Search results: N` (including 0) and the empty sentence is hidden. The sheet shows `Filter result: N` and **Clear Filter** (resets status, priority, category, folder, and sort; it does not clear search text). Day and Week show no match-count line when search is empty. Status filter label **To-do** (stored `pending`). Day order is Events (by start time), then Tasks (by priority), then Completed. In **grid** mode those Day rows use the flex-wrap grid. Day order: Monday–Sunday date strip, then a ruled toolbar with the day heading on the left and search / filter / grid-list on the right. Day Month toolbar sits above the week accordion (no embedded month grid). `/calendar` is its own route: full-month grid, then the selected day’s list. On #53 the month title sits in that filter row. Folder page (`/projects`, title **Folder**) uses a search popup plus status and sort chips; the same single layout toggle sits on the overview row (default from `defaultFolderListView`). Tasks home uses search and priority chips. Events uses category chips and a Filter & Sort sheet. Neither screen has a kind filter or a Folder Target control. Empty Day/Week copy “Nothing is currently listed here.” sits in a lower-mid centered box (`minHeight` 280) only when the list is empty and neither search nor filters are active. Search or filter zeros hide that sentence. Statistics labels the carry tile **Carries Over**. Layout uses flex-wrap grids (not FlatList `numColumns`) so Android toggles stay reliable. Folder cards never show a “No target” label when unset.
- Day heading is **16px** (`title`) in the form `Nov 26 - Thurs` (`formatDayTitle`: `MMM d` plus Sun/Mon/Tues/Wed/Thurs/Fri/Sat, including today), on the left of the ruled toolbar below the date strip. Day uses the Monday–Sunday strip; footer Day resets that strip to today. `formatWeekTitle` still returns a hyphen range (`Nov 30 - Dec 6`, `Dec 1 - 7`). The Week segment on #53 titles the Monday–Sunday range with an en dash and the year (`Dec 14 – Dec 20, 2026`). That title is not a button; the arrows beside it move **one week**. Search and filter sit on the right. On `main` through #52 the Week segment is still Sunday–Saturday. Week rows on #53 use a stacked day label (weekday over day number) beside each day, including empty days (“No events or tasks scheduled”). Overdue tasks from before the week sit under an **EAR** mark. Event rows are light lavender cards: start over end, a vertical divider, a bold title, and for a multi-day event “• Day N of M” on that title line, then a category dot, category, and location. Task rows are a priority-colored radio, bold title, folder, due, and subtask count; a tap opens the Day task sheet. There is no grid and no expand. Month selected-day heading is `Fri, Dec 4` (`EEE, MMM d`). `/calendar` **double-tap** (double-click on web) a day cell opens the day items popup. Calendar cells on #53 show the first word of at most three items, plus a more mark. Footer adds extra bottom padding below tab icons for Android safe spacing. Scroll screens use `paddingBottom` 180 so the last row clears the footer
- Phone QA on #53: task and event quick views use a plain `pencil-outline` edit control, sit above `max(insets.bottom, 48)`, and the 3-dot menu closes on an outside tap and on Back (`useSheetMenu`). Overflow drops Edit and rules off Delete. The subtask drag grip sits **before** the checkbox everywhere. New-task subtasks are bordered rows. Subtask lists longer than five rows scroll. AM/PM is a two-stop column (`loop={false}`). Set Reminder allows multiple start and deadline reminders. Carry chips hug their text. Completed titles are regular weight. Daily progress does not show a percent. Stat cards are shorter with a border
- Quick-add When opens the same **Go to date** `DatePickerModal` calendar (not a separate options popup). **All Day** toggle sits next to Today; **Time** next to All Day (hidden when All Day is on; time picker defaults to current time). `allDay` is persisted on create. Folder, Priority, and Repeat on quick-add are **icon-only**
- User-facing status wording **Completed** (stored values still `completed`). Typography: display 18 / title 16; AppHeader brand stays 20. Go to date: month + year pickers (Month dashboard opens via the month/year title)
- Drawer: AppHeader hamburger. Default shortcuts **Folders, Statistics, Settings, Back up, About NeoPlanner**. Back up opens Settings and scrolls to Backup & restore. On read/migrate, any saved order without `orderRevision` **4** is forced to that canonical list and persisted (overrides revision-3 customs once). After migration, a user reorder in Settings stamps revision 4 and is kept. Brand → Day tab and closes drawer. App Branding, Navigation, and default folder list view live under Settings → **Advance Setting**. Folder view **Simple** (default) or **Advance** (`folderDetailView`). Collapse folders default ON. Folder create/edit uses separate Color (`color-palette-outline`) and Icon (`image-outline`) controls, each opening its own sheet. Priority is an icon only when `showFolderPriority` is on; otherwise store `none`. Target date stays hidden until `showFolderTargetDate` (default off). Folder detail Quick Add section stays hidden until `showFolderQuickAdd`. Android new-folder description uses a keyboard inset and scroll-into-view (`scrollEnabled={false}` on the multiline field)
- Timed items apply Settings default reminder offset; OS alarms use `alarmClock` when exact-alarm granted else `bestEffort`
- Subtask optional `deadline_at` (schema v4); rides with carry-forward on the occurrence
- Android button/chip/segment labels: `includeFontPadding: false` + vertical padding; EmptyState labels use `flexShrink: 0` + `textBreakStrategy: simple` (Phase 5 clipping fix)
- Web: never nest `<button>` (Pressable / Paper `accessibilityRole="button"`). Outer cards that wrap chips use non-button parents
- Sideload APKs: same `com.dayplanner.app` + debug keystore for upgrade path; versioned `Finalinstall/<ver>/NeoPlanner-<ver>-release.apk` from **1.3.1** (earlier builds keep `NeoOrganizer-` filenames). Latest built: **2.1.0** (versionCode 12) at `Finalinstall/2.1.0/NeoPlanner-2.1.0-release.apk`

## Accomplishments (keep current)

**Last skill refresh:** 2026-12-28 Asia/Manila — rechecked live. `main` is `6424de2` (PR #52 merged 2026-12-17 Asia/Manila): NeoPlanner **2.0.0** / versionCode **11**. Open PR #53 on `cursor/qa-phone-sheets-02ea` is still unmerged. The 2026-12-18 version bump was `217c12a`. On 2026-12-28 the skill refresh landed on that branch as `639350e`, and this tip correction follows it. Current tip: `7641136`. That branch is **2.1.0** / versionCode **12**. Schema stays v9 (v6–v9 remain `ADD COLUMN`). APKs on disk, not committed: `Finalinstall/2.0.0/NeoPlanner-2.0.0-release.apk` (versionCode 11) and `Finalinstall/2.1.0/NeoPlanner-2.1.0-release.apk` (versionCode 12), package `com.dayplanner.app`, debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. `adb devices` was empty on 2026-12-28, so install-over was not run. Always read this skill before any future ScheduleApp prompt.  
Update this section whenever a phase finishes, a PR merges, or acceptance status changes. Date entries in Asia/Manila.

### Done

| Item | Status | Evidence |
| --- | --- | --- |
| Phase 1 architecture | Done (approved 2026-11-22) | `/cursor/stores/self/docs/architecture-plan.md` |
| Phase 2 foundation | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/1 |
| Phase 3 core | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/2 |
| Phase 4 productivity | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/4 |
| Phase 5 Android + web | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/5 — APKs in `/cursor/stores/self/artifacts/` |
| Phase 6 QA + audit | Merged with #5 | `/cursor/stores/self/docs/acceptance-audit.md`; 149 tests |
| PR stack merge | Done | `#1` → `#2` → `#4` → `#5` merged into `main` (async stack merge) |
| Nested subtasks + Node ≥22.13 | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/6 — schema v2 `task_subtasks`; 157 tests |
| Dashboard Week/Month + safe back | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/7 — Today\|Week\|Month; `goBackOrDashboard` |
| Dashboard filters, goals, hierarchy | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/8 — Week/Month search·sort·filter; Today stats + near-due + weekly goals by urgency; main vs subtask visual hierarchy |
| Month table + in-cell edit + go-to-date | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/9 — month grid task titles; ItemForm modal; Go to date; Calendar month parity |
| Nested button + overdue on today | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/10 — month cell no nested `<button>`; unfinished overdue project onto Today / current-date month cell with Overdue badge (no duplicate rows); 179 tests |
| Overdue start and overdue-since | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/11 — “Started Mar 1” / “Overdue since Mar 2”; 199 tests |
| Week view opens on current week | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/12 — Today→Week and Calendar Week reset to the week containing today; 201 tests |
| Centralized theme + Paper UI | Merged to main (2026-11-22) | https://github.com/ramilbatoy/ScheduleApp/pull/13 — Paper MD3, 10 presets, Theme Settings, semantic tokens; audit `/cursor/stores/self/docs/theme-ui-audit.md`; **207** tests |
| App details Word doc | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/14 — `docs/information.docx` from live code (not Agent Store mirrors) |
| Folders / projects + navigation drawer | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/15 — schema v3, backup format 2, Projects + folder detail, customizable drawer; **230** tests |
| Shared header, NeoOrganizer branding, folder-first Tasks | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/16 — `AppHeader`; logo bytes in `app_settings`; Tasks folder cards; **238** tests |
| Nested buttons after header and folders | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/17 — AgendaRow folder chip + Projects reorder; no nested web `<button>`; **238** tests |
| Folder-first Today / Week / Month | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/18 — `plannerGroups` + `PlannerFolderGroups`; Tasks individual + optional Group by Folder; **241** tests |
| Main audit + sideload APK | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/19 — audit clean (**241** tests, typecheck). APK: `~/Desktop/git/ScheduleApp/Finalinstall/NeoOrganizer-1.0.0-release.apk` (~98 MB, `assembleRelease`, debug keystore, `com.dayplanner.app` 1.0.0). `Finalinstall/*.apk` gitignored |
| Today tab minimal redesign | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/21 — date strip + status dropdown + selected-date progress; ReadyScreen bootstrap gate; **245** tests |
| Drawer / forms / Week / Settings polish | Merged to main (2026-11-23) | https://github.com/ramilbatoy/ScheduleApp/pull/22 — drawer defaults, searchable folder + priority dropdowns, Week folder cards, Settings polish; **247** tests |
| NeoOrganizer 1.1.0 upgrade APK | Merged to main (2026-11-24 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/23 — `versionName` 1.1.0 / `versionCode` 2, launcher NeoOrganizer, Finalinstall/1.1.0 APK |
| Quick Add / Edit forms / Reminder / Day polish | Merged to main (2026-11-24 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/24 — Quick Add folder+priority row (Auto inherit); current-time picker seed; Event / Start·End Date/Time; Alert reminder modal; Day tab rename + 20px heading; Day Priority/Category/Folder filters; Week/Month responsive filters; empty “Nothing is currently listed here.” **248** tests. Report: `/cursor/stores/self/docs/quick-add-forms-today-report.md` |
| NeoOrganizer 1.2.0 sideload packages | Merged to main (2026-11-24 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/25 — `versionName` 1.2.0 / `versionCode` 3; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.2.0/NeoOrganizer-1.2.0-release.apk`. iOS under `Finalinstall/1.2.0/ios/` (simulator `.app`, unsigned xcarchive/IPA; device IPA needs Apple signing). Report: `/cursor/stores/self/docs/neoorganizer-1.2.0-build-report.md` |
| Tasks + Projects minimalist filters | Merged to main (2026-11-25 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/26 — `/tasks` and `/projects` compact wrapping dropdowns (WeekFilterBar pattern); Group by Folder kept; **248** tests. Report: `/cursor/stores/self/docs/tasks-filters-minimal-report.md` |
| Completed labels + UI polish | Merged to main (2026-11-25 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/27 — Done→Completed copy; Go to date month/year; folder icon opens details; display 18 / title 16 (brand 20); `/projects` under tabs with `tabBarButton` hide (not `href: null`); **248** tests. Report: `/cursor/stores/self/docs/completed-labels-ui-polish-report.md` |
| Day folders + subtask deadline + Settings menus | Merged to main (2026-11-25 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/28 — Day folder expand no longer overlaps (scoped `flex:1` to Week); schema v4 `task_subtasks.deadline_at`; Settings App Branding + Navigation restored; **248** tests. Report: `/cursor/stores/self/docs/day-folders-subtask-deadline-report.md` |
| NeoOrganizer 1.3.0 upgrade APK | Superseded (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/29 — closed; stale vs #30/#31; do not merge. Local APK may remain at `Finalinstall/1.3.0/`. Report: `/cursor/stores/self/docs/neoorganizer-1.3.0-build-report.md` |
| NeoPlanner UI overhaul | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/30 — display name NeoPlanner (package `com.dayplanner.app` unchanged); tabs Day / Calendar / Tasks / Events; drawer Folders, Statistics, Settings, About NeoPlanner; Advance Setting; folder/task/event lists; Day folder cards; Daily Progress collapsed until tap; warning pass (require cycle, web drawer driver, ReadyScreen); **248** tests. Report: `/cursor/stores/self/docs/neoplanner-layout-report.md` |
| Folder / Day / Event polish | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/31 — Folder list layout + Advance Setting default view; folder detail under tabs with options popup / Mark Completed / hidden Quick Add + FAB; Tasks/Events kind-locked quick-add + When dropdown; Day/Week/Month search popup + filters sheet + grid/list; Week date-tap + today dot; Month title go-to-date; **248** tests. Report: `/cursor/stores/self/docs/folder-day-event-polish-report.md` |
| NeoPlanner 1.3.1 upgrade APK | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/32 — `versionName` 1.3.1 / `versionCode` 5; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.3.1/NeoPlanner-1.3.1-release.apk`. Report: `/cursor/stores/self/docs/neoplanner-1.3.1-build-report.md` |
| Narrow layout + drawer order | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/33 — content-width folder columns (1 / 2 / 3); shared `FolderCardChrome`; Week Unassigned chrome removed; Month filters below calendar; drawer `orderRevision` 2; **250** tests. Report: `/cursor/stores/self/docs/narrow-layout-drawer-report.md` |
| Search popup + drawer revision 3 | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/35 — shared `SearchFieldPopup` uses transparent Modal (Day/Week/Month stacking); drawer `orderRevision` **3** re-forces Folders → Statistics → Settings → About; **250** tests. Report: `/cursor/stores/self/docs/search-popup-drawer-report.md` |
| NeoPlanner 1.3.2 upgrade APK | Merged to main (2026-11-26 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/36 — `versionName` 1.3.2 / `versionCode` 6; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.3.2/NeoPlanner-1.3.2-release.apk`. Report: `/cursor/stores/self/docs/neoplanner-1.3.2-build-report.md` |
| Grid/list + calendar footer | Merged to main (2026-11-27 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/37 — Android flex-wrap layout fix; Calendar footer→Month; Tasks accordion for subtasks; inline clearable search; item detail actions dropdown + footer; folder Priority copy + collapsed subtasks; edit/quick-add Add New Folder; date-only deadline default; **250** tests. Report: `/cursor/stores/self/docs/grid-list-calendar-footer-report.md` |
| Day/Week/Month + quick-add When | Merged to main (2026-11-27 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/38 — footer Android padding; Day 16px inline heading + today icon; Week same toolbar + per-week nav; Month double-tap → quick-add; When All Day + Time; filters below date strip; Schedule→Events; full-width search; grid for events/unassigned; Month Info caption removed; **250** tests. Report: `/cursor/stores/self/docs/day-week-month-quickadd-report.md` |
| NeoPlanner 1.3.3 upgrade APK | Merged (2026-11-27 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/39 — `versionName` 1.3.3 / `versionCode` 7; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.3.3/NeoPlanner-1.3.3-release.apk`. Report: `/cursor/stores/self/docs/neoplanner-1.3.3-build-report.md` |
| Folder search, Day, and Week layout | Merged (2026-11-29 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/40 — one search clear; drawer Back up; folder header, list meta, back, Tasks/Events split; separate Color and Icon controls; grey cards; derived priority; shared week strip; Day title `November 26 - Thursday`; To-do + Simple/Advance; urgent-first Day. Schema v5. APK stays 1.3.3. **258** tests. Report: `/cursor/stores/self/docs/folder-search-day-week.md` |
| 340px grid on every list | Merged (2026-11-29 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/41 — two columns from an inner row of 340px on Folders, Day, Week, Month, folder detail, Tasks, and Events; below that, list only and the grid toggle is hidden. Compact cards tightened. APK stays 1.3.3. **258** tests. Report: `/cursor/stores/self/docs/folder-search-day-week.md` |
| NeoPlanner 1.4.0 upgrade APK | Merged (2026-11-30 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/42 — `versionName` 1.4.0 / `versionCode` 8; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.4/NeoPlanner-1.4-release.apk`. Report: `/cursor/stores/self/docs/neoplanner-1.4-build-report.md` |
| Folder face accordion | Not continued (2026-11-30 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/43 — left as-is. Later folder chrome starts from `origin/main` instead of this branch. |
| Classic folder shell | Merged (2026-11-30 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/44 — from `origin/main`. Folder chrome follows Settings light/dark (light card `#EEF0FF`, tab `#DAD9FF`, icon `#4F46E5`, title `#171B2D`; dark card `#222A44`, tab `#3A4274`, icon `#A5A6FF`, title `#EEF0FF`). No accordion. Priority and carried-over colors stay independent. **258** tests. Report: `/cursor/stores/self/docs/folder-search-day-week.md` |
| NeoPlanner 1.4.1 upgrade APK | Merged (2026-12-01 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/45 — `versionName` 1.4.1 / `versionCode` 9; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25` (matches 1.4 and 1.3.3). Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.4.1/NeoPlanner-1.4.1-release.apk`. Schema stays v5; `schedule.db` is only opened. Report: `/cursor/stores/self/docs/neoplanner-1.4.1-build-report.md` |
| Folder, Day, search, and filter polish | Merged to main (2026-12-03 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/47 — branch `cursor/folder-day-search-filter-1093`. Subtasks start collapsed in their own bordered boxes (completed ones grey only). Folder **Quick edit** is the short sheet; **Full edit** opens `/item/edit?…` with Repeat (folder pre-filled). Back is the header `<` upper right. Advance priority is a lavender pill; folder rows hide the folder chip. Overdue/task/folder meta wraps 2–3 lines (no clip at 320). Day title `Dec 3 - Thurs`. Day/Week drop match counts; empty copy sits lower mid-center. Search caption `Search results: N` and outside click closes. Filter sheet shows `Filter result: N` plus Clear Filter. Statistics tile **Carries Over**. Item-detail info rows are 14px caption rows. Tasks/Events completed rows are grey and say Completed. APK stays 1.4.1 / versionCode 9. **258** tests. Report: `/cursor/stores/self/docs/folder-day-search-filter-polish.md` |
| Completed states + title abbreviate | Merged to main (2026-12-04 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/48 — branch `cursor/completed-states-title-abbrev-b0a5`. Week `Nov 30 - Dec 6`; Month selected day `Fri, Dec 4`. Folder cards show upper-right **Completed** when every task and subtask is done (`allWorkComplete` / `agendasAllAppearCompleted`). Agenda rows show Completed (not Overdue/Past deadline), grey background, and check when all subtasks are done; a new incomplete subtask clears that look. Quick-add Folder, Priority, and Repeat are icon-only (Repeat opens Never/Daily/…). No APK bump in that PR (stayed 1.4.1 / versionCode 9 until 1.4.2). **262** tests. Report: `/cursor/stores/self/docs/completed-states-title-abbreviate.md` |
| NeoPlanner 1.4.2 upgrade APK | Merged to main (2026-12-04 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/49 — branch `cursor/neoplanner-1.4.2-d244` from `origin/main` (includes #48). `versionName` 1.4.2 / `versionCode` 10; same package `com.dayplanner.app` + debug keystore SHA-1 `5E:8F:16:06:…:F6:25` (matches 1.4.1). Android APK: `~/Desktop/git/ScheduleApp/Finalinstall/1.4.2/NeoPlanner-1.4.2-release.apk`. Schema stays v5; `schedule.db` is only opened and migrated forward. Report: `/cursor/stores/self/docs/neoplanner-1.4.2-build-report.md` |
| NeoPlanner 2.0 Phase 1 audit | Done (2026-12-10 Asia/Manila) | Branch `cursor/neoplanner-2.0-ui-8c6a`. Architecture + all `changes/` mockups + schema plan + risks. Doc: `/cursor/stores/self/docs/neoplanner-2.0-phase1-audit.md`. `.gitignore` adds `changes/` and `Finalinstall/` (no deletes). |
| NeoPlanner 2.0 UI slice (Phases 2–12) | Merged to main (2026-12-14 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/50 — branch `cursor/neoplanner-2.0-ui-8c6a`. Schema v6–**v8** (`end_date`). Time wheel; FAB create modal; Month week accordion + grid ≤2; default list; Ends date picker; Day sections/checklist. Deliverables: `/cursor/stores/self/docs/neoplanner-2.0-deliverables.md`. **272** tests. No APK. |
| Day / Week / Month sheet refinement | Merged to main (2026-12-14 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/51 — branch `cursor/day-week-month-refine-02ea`. Task radio matches the left border; one meta line (folder, due, subtask pill at the far right), no priority; expanded subtasks have a top rule. Finished subtasks are grey and struck through; unfinished subtasks in the Completed section are grey too, and the carry badge plus subtask dropdown are grey there as well. Time wheel commits the scrolled or tapped time on Set (create event, edit task, edit event). New events open at 9:00–10:00. Event rows show time spent (end date/time minus start), with a grey card border and a divider beside the time (no time fill). Week tab is Sunday–Saturday, list only (no grid toggle, no This Week control), one block per day. Events tab is the hub: search, category chips, Today / This Week / Recurring / This Month cards, category list, and today’s events, plus drill-downs and a Filter & Sort sheet. No schema change. **278** tests. No APK. |
| Functional review + NeoPlanner 2.0.0 APK | Merged to main (2026-12-17 Asia/Manila) | https://github.com/ramilbatoy/ScheduleApp/pull/52 — branch `cursor/review-fixes-apk-2-0-0-02ea`, merge `6424de2`. Month weeks list Completed items instead of dropping them. Duplicate copies the checklist; each subtask keeps its own completed flag, so a done parent does not complete open steps. New Task and quick edit include Repeat. Completing a parent still only updates that occurrence. Schema stays v9; v6–v9 are `ADD COLUMN` only (upgrade from 1.4.2 / v5). **281** tests / typecheck green. APK `~/Desktop/git/ScheduleApp/Finalinstall/2.0.0/NeoPlanner-2.0.0-release.apk` (versionName 2.0.0, versionCode 11, `com.dayplanner.app`, debug keystore SHA-1 `5E:8F:16:06:…:F6:25`). Not committed. No device attached, so install-over was not run. |
| NeoPlanner 2.1.0 release APK | In review (2026-12-18 Asia/Manila; still open 2026-12-28) | https://github.com/ramilbatoy/ScheduleApp/pull/53 — branch `cursor/qa-phone-sheets-02ea`. `versionName` 2.1.0 / `versionCode` 12; package `com.dayplanner.app`; launcher NeoPlanner; debug keystore SHA-1 `5E:8F:16:06:…:F6:25` (same as 2.0.0). APK `~/Desktop/git/ScheduleApp/Finalinstall/2.1.0/NeoPlanner-2.1.0-release.apk` (~98 MB). Schema stays v9; no new migration. Not committed. No device attached, so fresh install and install-over of 2.0.0 were not run. |
| Phone QA sheets and week list | In review (2026-12-18 Asia/Manila; still open 2026-12-28) | https://github.com/ramilbatoy/ScheduleApp/pull/53 — branch `cursor/qa-phone-sheets-02ea`. The skill refresh landed on that branch as `639350e`; current tip `7641136`. Day toolbar rules; lavender event cards; subtask pill without a chevron; Events footer icon is a ticket. Carry chips hug their text. AM/PM is two options. Set Reminder allows multiple start and deadline reminders (`dl:` keys in `reminderModes`, no schema change). Task and event quick views use a plain pencil, sit above a 48px phone nav gap, and the 3-dot menu closes on an outside tap and on Back. Overflow drops Edit and rules off Delete. New-task subtasks are bordered rows with the drag grip before the radio. Quick-add sheets drag upward. Subtask lists over five rows scroll with up/down arrows, and the grip is before the checkbox everywhere. Notes and inputs scroll into view on focus. Calendar title is inline with search; cells show the first word of at most three items plus a more mark, and the grid leaves the selected day visible. Week is a Monday–Sunday list with a stacked day label, lavender event cards (divider, “Day N of M” on the title), and task rows that open the Day quick view. No grid and no expand. Stat cards are shorter with a border. Completed titles are regular weight, the completed radio is lighter grey, and Daily progress no longer shows a percent. Scroll content clears the footer. **281** tests / typecheck green. The 2.1.0 APK is the row above; this QA slice itself did not add a second APK. |

### In progress / remaining

| Item | Status | Notes |
| --- | --- | --- |
| NeoPlanner 2.0 mockup polish | Optional follow-up | Tasks-tab stats cards (`task.jpeg`); per-reminder push vs alarm delivery mode; Custom Recurrence sheet pixel chrome |
| Device re-verify | Not run (2026-12-28 Asia/Manila) | `adb devices` listed no emulator or device. 2.0.0 is versionCode 11 and 2.1.0 is versionCode 12, both package `com.dayplanner.app`, debug keystore SHA-1 `5E:8F:16:06:…:F6:25`. Install-over of 1.4.2 onto 2.0.0, and of 2.0.0 onto 2.1.0, was not executed. PR #53 is still unmerged. |
| iOS signed IPA | Blocked | Needs Apple Developer team / certificates; see `Finalinstall/1.2.0/ios/README.md` |
| Production signing | Optional | Replace debug-keystore release with Play/EAS credentials when publishing |
| Project templates | Optional | Spec mentioned Website Launch / etc.; not required for core folders |

### Known issues / limitations (live)

- Web reminders only while the tab is open
- Exact Android alarm delivery depends on OS / exact-alarm permission (`alarmClock` vs `bestEffort`)
- Local `assembleRelease` / Finalinstall APK uses the debug keystore until Play/EAS production credentials
- Expo Go is not acceptance; use EAS/dev/Gradle APK or `Finalinstall/`
- Package id remains `com.dayplanner.app`; launcher and in-app header display name **NeoPlanner** (was NeoOrganizer on 1.1.0–1.3.0 builds; 1.3.1+ APK filename is `NeoPlanner-`)
- Nested subtasks are per-occurrence (not series template); new recurring instances start with an empty checklist
- “Overdue since” is derived from stored dates (original occurrence date, assigned day, deadline local date, carry-forward and late reschedule history). There is no separate overdue timestamp
- Folder progress counts occurrences on or before today. Future recurring instances and events are excluded from the percent
- Day lists Events, Tasks, and Completed (`DayAgendaSections`), with search and filters on the ruled toolbar. Week on #53 is the Monday–Sunday day list. Month is the week accordion. Weekly goals list is gone from Week. Day heading is `formatDayTitle` (`Dec 4 - Fri`); bottom tab label is Day
- Tasks (`/tasks`) home is search, priority chips, stats cards, a Folders list, and General Tasks. Search is a popup. Events (`/events`) is the hub from `changes/fevent/`: search, category chips, Today / This Week / Recurring / This Month cards, a category list with New Category, and today’s events. Drill-downs cover Today (earlier / upcoming), a rolling 7-day week, the month grouped by Monday week, active series, and one category (All / Upcoming / Recurring / Past plus Filter & Sort). Counts come from stored events. The footer Events icon is a ticket
- Folder page (`/projects`, title **Folder**) stays under the tabs layout with `tabBarButton: () => null` (not `href: null` — that sets `hidden` and redirects away). Title left; search/status/sort right. Overview row holds one layout toggle (default grid from `defaultFolderListView`). Floating +, content-width grid. Folder cards use themed classic `FolderShell` (not a grey completed-only card). Priority and Target date on create/edit stay hidden until the Settings toggles are on. Folder icon **and title** open folder detail
- Folder detail (`/folder/[id]`) is also under tabs (bottom bar visible). Options ⋯ holds **Quick edit** (short sheet: name, color, icon) and **Full edit** (`/item/edit?kind=task&date=…&folderId=…` with Repeat) / Archive / Mark Completed / Delete. Back is the header `<` (`header-back`) on the upper right, inline with NeoPlanner; there is no in-card back. Inline Quick Add is off until `showFolderQuickAdd`; floating + still adds a task to that folder. Search popup + 4-filter sheet (`Filter result: N`, Clear Filter) + single grid/list toggle (default grid). Header shows `Priority High` (not “Folder priority”); Advance view paints that as a lavender pill (`#E4E2FF` / `#5B56C4`, dark `#C9CAFF`). Tasks inside a folder do not show a folder chip. Tasks with subtasks start **collapsed**. Each subtask is its own bordered box (no left rail); a completed subtask is grey only. Overdue and other meta wrap up to 3 lines (full-width overdue stacks; no clip at 320).
- Item detail (`/item/[id]`) shows the shared footer tabs. Actions are a ⋯ dropdown. Subtask composer includes note + deadline and starts **collapsed**. Info rows (Assigned / Started / Overdue / Time / Priority and the rest of that card) are caption-sized (~14px tall, icons 12, card `paddingVertical` 4). Assigned/Date and Deadline share date-only-vs-time formatting (`formatAssignedOrDate` / `formatDeadline`)
- Item edit / quick-add: folder picker lists **Add New Folder** after None; Repeat is a dropdown; End Date/Time defaults to none (no 5pm); deadline time omitted until set
- Bottom tabs: Day / Calendar / Tasks / Events. Footer Calendar navigates to `/calendar` (full-month grid and the selected day’s list). Day footer uses `requestDayFocus()` (Day segment + today date). On `main`, the Calendar month title is in AppHeader. On #53 it is `header-calendar-month` in the calendar filter row
- Tasks (`/tasks`) and Events (`/events`) quick-add lock kind (no Task/Event tab). Placeholders `Add task here` / `Add Event here`. When chip opens the Go-to-date calendar with All Day + Time (not Today/Tomorrow/Pick date/Add time options). Day FAB without `kind` still shows the segmented control
- Day/Week/Month: search (`Search: task, events, or folder`) is a `SearchFieldPopup` (tap outside closes). Caption `Search results: N` only while text is set. Filters show `Filter result: N` and Clear Filter. Day and Month keep one layout toggle. Week is list only: no grid icon and no This Week control. Day heading is `Dec 4 - Fri`. On #53 the Week heading is `Dec 14 – Dec 20, 2026` (en dash and year) and the week is Monday–Sunday. On `main` the Week segment is still Sunday–Saturday. Month title opens Go to date. Empty copy is lower-mid centered and hidden when search or filters are active. Folder/planner grid columns follow **content width**: 1 below 340px, 2 from 340–1023, 3 at ≥1024. Every Grid/List surface forces list and hides the grid toggle below 340px. Day date strip comes first, then the ruled toolbar with the heading on the left. Week prev/next move by week. The #53 week listing is a stacked day label beside lavender event cards and task rows, including empty days. **double-tap** a calendar day cell opens the day items popup. No Add to this day
- Agenda rows (Tasks, Events, folder lists, Day/Week/Month): when every subtask is completed, the row shows **Completed** instead of Overdue/Past deadline, a grey background, and a completed check. With no subtasks, appearance follows occurrence status. Adding an incomplete subtask clears Completed, check, and grey (`agendaAppearsCompleted`)
- Quick-add When uses `DatePickerModal` (same Go-to-date calendar). All Day toggle beside Today; Time beside All Day (hidden when All Day); time picker seeds current local time. Folder, Priority, and Repeat are **icon-only** (Repeat opens Never/Daily/Weekdays/Weekends/Weekly/Monthly/Yearly)
- Footer tab bar adds extra bottom padding beyond safe-area insets so icons/labels clear Android gesture bars
- User-facing status wording is **Completed** / **completed** (not Done/done); stored status values remain `completed`
- Typography: `display` 18, `title` 16 (Day heading uses `title`); AppHeader NeoPlanner brand stays 20 via `BRAND_TITLE`
- DatePickerModal Go to date exposes month + year pickers in addition to the day grid; optional All Day + Time row for quick-add When
- Settings main list has **Advance Setting** (App Branding, Navigation, default folder list view). Folder view prefs include **Folder view** Simple (default) / Advance and Quick Add on folder detail. `folderDetailView` persists via `app_settings`. Schema v5 allows folder priority `none`. Defaults: drawer Folders / Statistics / Settings / Back up / About; `collapseFoldersByDefault` true; `showFolderPriority` / `showFolderTargetDate` / `showFolderQuickAdd` false; `defaultFolderListView` grid; `folderDetailView` simple
- Folder cards on the Folder page size to content. Day and Week no longer render those folder cards. Daily Progress stays collapsed until tapped and does not show a percent on #53
- Optional subtask deadline (`deadline_at`) on create/edit; shown when set; rides with carry-forward on the same occurrence
- Drawer: any saved order missing `orderRevision` **4** (including revision-3 customs) is forced on read to Folders → Statistics → Settings → Back up → About NeoPlanner and persisted. After that migration, Settings reorders stamp revision 4 and stick until a future revision bump. Back up focuses Backup & restore
- `SearchFieldPopup` is a full-width field under the search icon (Modal) with one circled clear. Day, Week, Month, Folder, Tasks, and Events all use it. The backdrop is a faint `rgba(0,0,0,0.01)` so a tap outside closes the popup on web. No second close icon in that slot. Tasks and Events completed rows (`completedTone`) are grey (`#E6E8EE` light / `#2C3348` dark) and the status badge says **Completed**.
- `npm run lint` has no committed ESLint config; first `expo lint` can fail on pre-existing files
- Header branding is separate from the Android launcher. Custom logo is PNG/JPEG/WebP bytes in `app_settings` (max ~1.5 MB). Invalid/missing → NeoPlanner. `app.json` `name` is NeoPlanner; slug stays `dayplanner`
- Folder target dates and folder priorities never rewrite task dates or explicit task priorities
- Local-first: ship features on the Mac checkout at `~/Desktop/git/ScheduleApp`. `main` is through #52 (2.0.0 / versionCode 11). The latest unmerged work is PR #53 on `cursor/qa-phone-sheets-02ea` (2.1.0 / versionCode 12). Do not treat `main` alone as current while #53 is open

## How to work

0. **Always** open this skill (and any other relevant Project skills) before planning or coding a change; treat skill rules as binding for this thread.
1. Branch from updated `main` (through **#52**, merge `6424de2`; NeoPlanner **2.0.0** / versionCode **11**; #43 not continued; #29 superseded). While PR **#53** is open, continue that work on `cursor/qa-phone-sheets-02ea` (NeoPlanner **2.1.0** / versionCode **12**) instead of branching from `main` alone. Prefer the Mac local checkout for all new work.
2. Keep domain services pure of UI; add tests on **both** SQLite and IndexedDB drivers for storage-touching logic.
3. Run `npm test` and `npm run typecheck` before declaring a slice done. Avoid nested web buttons.
4. After each completed phase or merged PR: **update Accomplishments above** and `project-context.md`.
5. Kickoff workers with this skill path: `/cursor/stores/self/skills/schedule/SKILL.md`.
6. Mirror into the repo at `.cursor/skills/schedule/SKILL.md` so checkout-local agents see it; **Project store copy remains authoritative** until mirrors sync.

## Commands (typical)

```bash
npm install
npm test
npm run typecheck
npx expo start --web
# Android (after prebuild):
npx expo prebuild --platform android --no-install
cd android && ./gradlew assembleDebug assembleRelease
```

APK / iOS artifacts:  
- Sideload Android (preferred, versioned): `~/Desktop/git/ScheduleApp/Finalinstall/<version>/NeoPlanner-<version>-release.apk` (from 1.3.1)  
  - `…/Finalinstall/2.1.0/NeoPlanner-2.1.0-release.apk` (current; versionName 2.1.0, versionCode 12)  
  - `…/Finalinstall/2.0.0/NeoPlanner-2.0.0-release.apk` (versionName 2.0.0, versionCode 11)  
  - `…/Finalinstall/1.4.2/NeoPlanner-1.4.2-release.apk` (versionName 1.4.2, versionCode 10)  
  - `…/Finalinstall/1.4.1/NeoPlanner-1.4.1-release.apk` (versionName 1.4.1, versionCode 9)  
  - `…/Finalinstall/1.4/NeoPlanner-1.4-release.apk` (versionName 1.4.0, versionCode 8)  
  - `…/Finalinstall/1.3.3/NeoPlanner-1.3.3-release.apk` (versionCode 7)  
  - `…/Finalinstall/1.3.2/NeoPlanner-1.3.2-release.apk`  
  - `…/Finalinstall/1.3.1/NeoPlanner-1.3.1-release.apk`  
  - `…/Finalinstall/1.3.0/NeoOrganizer-1.3.0-release.apk` (historical; PR #29 superseded)  
  - `…/Finalinstall/1.2.0/NeoOrganizer-1.2.0-release.apk`  
  - `…/Finalinstall/1.1.0/NeoOrganizer-1.1.0-release.apk`  
  - Legacy flat: `…/Finalinstall/NeoOrganizer-1.0.0-release.apk`  
- iOS package (from 1.2.0): `~/Desktop/git/ScheduleApp/Finalinstall/<version>/ios/`  
- Earlier Project store copies: `/cursor/stores/self/artifacts/dayplanner-1.0.0-debug.apk`, `dayplanner-1.0.0-release.apk`  
Also under `/opt/cursor/artifacts/` on build VMs.

## Preference hooks

See `/cursor/stores/self/preferences.md` — auto-advance phases; tasks-only carry-forward; display name **NeoPlanner**; package `com.dayplanner.app`.
