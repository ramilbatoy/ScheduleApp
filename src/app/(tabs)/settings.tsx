import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { APP_HEADER_NAME } from '@/domain/branding';
import { DEFAULT_NAVIGATION, NAV_ITEM_IDS, type NavItemId } from '@/domain/navigationPrefs';
import type { AppSettings, ThemePreference } from '@/domain/models';
import type { PermissionState } from '@/domain/ports';
import { pickBrandingLogo } from '@/platform/brandingFiles';
import { useAppStore, useServices, useSettings } from '@/state/appStore';
import { HeaderBrand } from '@/ui/components/AppHeader';
import { ReadyScreen } from '@/ui/components/ReadyScreen';
import { AppText, Button, Card, Divider, ErrorState, IconButton, ListRow, Screen, Segmented, SwitchRow } from '@/ui/components/primitives';
import { exportBackupFlow, latestSafetyCopyDate, restoreBackupFlow, undoRestoreFlow, type FlowResult } from '@/ui/backupActions';
import { errorMessage, useAction, useQuery, useToast } from '@/ui/hooks';
import { spacing } from '@/ui/theme';

const NAV_LABEL: Record<NavItemId, string> = {
  today: 'Today',
  tasks: 'Tasks',
  projects: 'Folders',
  statistics: 'Statistics',
  categories: 'Categories',
  theme: 'Theme',
  backup: 'Back up',
  settings: 'Settings',
  about: `About ${APP_HEADER_NAME}`,
};

const PERMISSION_LABEL: Record<PermissionState, string> = {
  granted: 'Allowed',
  denied: 'Blocked — tap to retry',
  undetermined: 'Not asked — tap to allow',
  unsupported: 'Not supported here',
};

/** Placeholder while AppProvider finishes opening storage (tabs stay mounted). */
export default function SettingsScreen() {
  return (
    <ReadyScreen testID="settings-boot">
      <SettingsScreenReady />
    </ReadyScreen>
  );
}

function SettingsScreenReady() {
  const settings = useSettings();
  const services = useServices();
  const setSettings = useAppStore((s) => s.setSettings);
  const toast = useToast((s) => s.show);
  const categories = useQuery((s) => s.categories.list(), []);
  const info = useQuery(async (s) => ({ kind: s.db.kind, version: await s.db.schemaVersion() }), []);
  const permission = useQuery((s) => s.reminders.permission(), []);
  const exact = useQuery((s) => s.reminders.exactAlarmPermission(), []);
  const safety = useQuery(() => latestSafetyCopyDate(), []);
  const invalidate = useAppStore((s) => s.invalidate);
  const [busy, setBusy] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const run = useAction();
  const backupToken = useAppStore((s) => s.settingsBackupToken);
  const scrollRef = useRef<{ scrollTo: (opts: { y?: number; animated?: boolean }) => void } | null>(null);
  const backupY = useRef(0);
  const scrolledFor = useRef(0);

  const scrollToBackup = useCallback(() => {
    if (!backupToken || scrolledFor.current === backupToken) return;
    const y = backupY.current;
    if (!scrollRef.current || y < 40) return;
    scrollRef.current.scrollTo({ y: Math.max(0, y - 12), animated: true });
    scrolledFor.current = backupToken;
  }, [backupToken]);

  // The drawer can request this before Settings is the focused tab, so scroll once it is visible and laid out.
  useFocusEffect(
    useCallback(() => {
      if (!backupToken || scrolledFor.current === backupToken) return undefined;
      setAdvanced(false);
      const id = setInterval(scrollToBackup, 80);
      const stop = setTimeout(() => clearInterval(id), 1600);
      return () => {
        clearInterval(id);
        clearTimeout(stop);
      };
    }, [backupToken, scrollToBackup]),
  );

  function moveNav(id: NavItemId, dir: -1 | 1) {
    const order = [...settings.navigation.order];
    const index = order.indexOf(id);
    const next = index + dir;
    if (index < 0 || next < 0 || next >= order.length) return;
    const copy = [...order];
    const [row] = copy.splice(index, 1);
    copy.splice(next, 0, row);
    update('navigation', { ...settings.navigation, order: copy });
  }

  async function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    try {
      setSettings(await services.settings.set(key, value));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function backupAction(flow: (s: typeof services) => Promise<FlowResult>) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await flow(services);
      if (r) {
        setSettings(await services.settings.get());
        invalidate();
        toast(r.message, r.ok ? 'success' : 'error');
      }
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
      safety.reload();
    }
  }

  async function chooseLogo() {
    try {
      const logo = await pickBrandingLogo();
      if (!logo) return;
      await update('branding', { mode: 'logo', logo });
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  }

  async function requestPermission() {
    const state = await run((s) => s.reminders.requestPermission());
    if (state === 'denied') toast('Notifications are blocked. Enable them in system settings.', 'error');
    permission.reload();
  }

  const advancedSections = (
    <>
      <AppText variant="label" muted>
        APP BRANDING
      </AppText>
      <Card>
        <AppText>Header</AppText>
        <AppText variant="caption" muted>
          Shows either {APP_HEADER_NAME} or a logo you choose. The Android launcher icon is unchanged.
        </AppText>
        <View style={{ height: 56, justifyContent: 'center' }}>
          <HeaderBrand testID="branding-preview" />
        </View>
        <ListRow
          testID="branding-name"
          icon={settings.branding.mode === 'name' ? 'checkmark-circle' : 'ellipse-outline'}
          label="Use Default App Name"
          onPress={() => update('branding', { mode: 'name', logo: settings.branding.logo })}
        />
        <Divider />
        <ListRow
          testID="branding-logo"
          icon={settings.branding.mode === 'logo' ? 'checkmark-circle' : 'ellipse-outline'}
          label="Use Custom Logo"
          onPress={() => update('branding', { mode: 'logo', logo: settings.branding.logo })}
        />
        {settings.branding.mode === 'logo' ? (
          <>
            <Divider />
            <AppText variant="caption" muted>
              PNG, JPG, JPEG, or WebP. The image is saved on this device and stays available offline.
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Button
                testID="branding-pick"
                label={settings.branding.logo ? 'Replace' : 'Choose image'}
                icon="image-outline"
                compact
                onPress={() => chooseLogo()}
              />
              <Button
                testID="branding-remove"
                label="Remove"
                icon="trash-outline"
                tone="ghost"
                compact
                disabled={!settings.branding.logo}
                onPress={() => update('branding', { mode: 'name', logo: null })}
              />
            </View>
            {!settings.branding.logo ? (
              <AppText variant="caption" muted>
                No logo yet. The header shows {APP_HEADER_NAME} until you pick one.
              </AppText>
            ) : null}
          </>
        ) : null}
      </Card>

      <AppText variant="label" muted>
        NAVIGATION
      </AppText>
      <Card>
        <SwitchRow
          testID="toggle-drawer"
          label="Show menu button"
          description="Opens a drawer of shortcuts. The bottom tabs stay either way."
          value={settings.navigation.drawerEnabled}
          onChange={(drawerEnabled) => update('navigation', { ...settings.navigation, drawerEnabled })}
        />
        <Divider />
        <AppText variant="caption" muted>
          Shown in the drawer
        </AppText>
        {settings.navigation.order.map((id, index) => (
          <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText style={{ flex: 1 }}>{NAV_LABEL[id]}</AppText>
            <Button label="Up" compact tone="ghost" disabled={index === 0} onPress={() => moveNav(id, -1)} />
            <Button label="Down" compact tone="ghost" disabled={index === settings.navigation.order.length - 1} onPress={() => moveNav(id, 1)} />
            <Button label="Hide" compact tone="ghost" onPress={() => update('navigation', { ...settings.navigation, order: settings.navigation.order.filter((x) => x !== id) })} />
          </View>
        ))}
        {NAV_ITEM_IDS.filter((id) => !settings.navigation.order.includes(id)).length ? (
          <>
            <Divider />
            <AppText variant="caption" muted>
              Hidden shortcuts
            </AppText>
            {NAV_ITEM_IDS.filter((id) => !settings.navigation.order.includes(id)).map((id) => (
              <ListRow key={id} label={NAV_LABEL[id]} value="Show" onPress={() => update('navigation', { ...settings.navigation, order: [...settings.navigation.order, id] })} />
            ))}
          </>
        ) : null}
        <Divider />
        <ListRow testID="nav-reset" icon="refresh" label="Reset menu" onPress={() => update('navigation', { ...DEFAULT_NAVIGATION, order: [...DEFAULT_NAVIGATION.order] })} />
        <AppText variant="caption" muted>
          Hiding a shortcut does not remove the screen. Day, Calendar (Month on Day), Tasks, and Events stay on the bottom tabs.
        </AppText>
      </Card>

      <AppText variant="label" muted>
        FOLDER LIST
      </AppText>
      <Card>
        <AppText>Default folder list view</AppText>
        <AppText variant="caption" muted>
          Opens the Folder page in grid or list. You can still switch on the page.
        </AppText>
        <Segmented<'grid' | 'list'>
          testID="default-folder-list-view"
          value={settings.defaultFolderListView}
          onChange={(v) => update('defaultFolderListView', v)}
          options={[
            { value: 'grid', label: 'Grid' },
            { value: 'list', label: 'List' },
          ]}
        />
      </Card>
    </>
  );

  if (advanced) {
    return (
      <Screen
        title="Advance Setting"
        leading={<IconButton testID="advance-back" icon="chevron-back" label="Back to Settings" onPress={() => setAdvanced(false)} />}>
        {advancedSections}
      </Screen>
    );
  }

  return (
    <Screen title="Settings" scrollRef={scrollRef}>
      <AppText variant="label" muted>
        APPEARANCE
      </AppText>
      <Card>
        <AppText>Theme</AppText>
        <Segmented<ThemePreference>
          testID="theme-segmented"
          value={settings.theme}
          onChange={(v) => update('theme', v)}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
        <AppText variant="caption" muted>
          Preset: {settings.themePreset.replace(/-/g, ' ')}
          {settings.themeCustomColors ? ' · customized' : ''}
        </AppText>
        <Divider />
        <ListRow
          testID="open-theme-settings"
          icon="color-palette-outline"
          label="Theme settings"
          value="Presets & colors"
          onPress={() => router.push('/theme-settings')}
        />
      </Card>

      <Card>
        <ListRow
          testID="open-advance-setting"
          icon="options-outline"
          label="Advance Setting"
          value="Branding and menu"
          onPress={() => setAdvanced(true)}
        />
      </Card>

      <AppText variant="label" muted>
        FOLDER VIEW PREFERENCES
      </AppText>
      <Card>
        <SwitchRow
          testID="toggle-collapse-folders"
          label="Collapse folders by default"
          description="Day, Week, and Month folder cards start collapsed. You can still expand or collapse any card."
          value={settings.collapseFoldersByDefault}
          onChange={(v) => update('collapseFoldersByDefault', v)}
        />
        <Divider />
        <AppText>Folder view</AppText>
        <AppText variant="caption" muted>
          Under each folder progress bar on Day, Week, and Month. Simple is a to-do count and priority. Advance keeps the full details.
        </AppText>
        <Segmented<'simple' | 'advance'>
          testID="folder-detail-view"
          value={settings.folderDetailView}
          onChange={(v) => update('folderDetailView', v)}
          options={[
            { value: 'simple', label: 'Simple' },
            { value: 'advance', label: 'Advance' },
          ]}
        />
        <Divider />
        <SwitchRow
          testID="toggle-folder-priority"
          label="Show priority on folders"
          description="Shows Priority when you create or edit a folder. Hidden until this is on."
          value={settings.showFolderPriority}
          onChange={(v) => update('showFolderPriority', v)}
        />
        <Divider />
        <SwitchRow
          testID="toggle-folder-target"
          label="Show target date on folders"
          description="Shows Target date when you create or edit a folder. Hidden until this is on."
          value={settings.showFolderTargetDate}
          onChange={(v) => update('showFolderTargetDate', v)}
        />
        <Divider />
        <SwitchRow
          testID="toggle-empty-folders"
          label="Show empty folders on Tasks"
          description="Folders with no tasks stay on the Folders page. Turn this on to list them on Tasks and on Today, Week, and Month when nothing in that view matches."
          value={settings.showEmptyFoldersOnTasks}
          onChange={(v) => update('showEmptyFoldersOnTasks', v)}
        />
        <Divider />
        <SwitchRow
          testID="toggle-folder-quick-add"
          label="Show Quick Add on folder detail"
          description="Shows the inline Quick Add section on a folder page. The floating + still adds a task to that folder either way."
          value={settings.showFolderQuickAdd}
          onChange={(v) => update('showFolderQuickAdd', v)}
        />
      </Card>

      <AppText variant="label" muted>
        TASKS
      </AppText>
      <Card>
        <SwitchRow
          testID="toggle-carry-forward"
          label="Automatic carry-forward"
          description="Unfinished tasks move to the next day until completed or deleted. Events never carry over."
          value={settings.autoCarryForward}
          onChange={(v) => update('autoCarryForward', v)}
        />
        <Divider />
        <ListRow testID="open-projects" icon="folder-outline" label="Folders" onPress={() => router.push('/projects')} />
        <Divider />
        <ListRow
          testID="carry-now"
          icon="return-down-forward"
          label="Carry overdue tasks to today now"
          onPress={() => run((s) => s.carryForward.run().then((r) => r.moved), undefined).then((n) => n !== undefined && toast(n ? `Moved ${n} task${n === 1 ? '' : 's'} to today` : 'Nothing to carry forward', 'success'))}
        />
      </Card>

      <AppText variant="label" muted>
        REMINDERS
      </AppText>
      <Card>
        <SwitchRow
          testID="toggle-notifications"
          label="Reminder notifications"
          description="Local notifications on this device. No internet needed."
          value={settings.notificationsEnabled}
          onChange={async (v) => {
            await update('notificationsEnabled', v);
            if (v && permission.data !== 'granted') await requestPermission();
            run((s) => s.reminders.syncAll());
          }}
        />
        <Divider />
        <ListRow
          icon="shield-checkmark-outline"
          label="Permission"
          value={PERMISSION_LABEL[permission.data ?? 'undetermined']}
          onPress={permission.data !== 'granted' && permission.data !== 'unsupported' ? requestPermission : undefined}
        />
        {exact.data && exact.data !== 'unsupported' ? (
          <>
            <Divider />
            <ListRow
              icon="alarm-outline"
              label="Precise timing (exact alarms)"
              value={exact.data === 'granted' ? 'Allowed' : 'Approximate'}
              onPress={exact.data !== 'granted' ? () => run((s) => s.reminders.requestExactAlarmPermission()).then(() => exact.reload()) : undefined}
            />
          </>
        ) : null}
        <AppText variant="caption" muted>
          {services.reminders.platform === 'web'
            ? 'In the browser, reminders only fire while this tab stays open. Install the Android app for real notifications.'
            : 'Android may delay reminders by a few minutes to save battery unless precise timing is allowed.'}
        </AppText>
      </Card>

      <AppText variant="label" muted>
        CATEGORIES
      </AppText>
      <Card>
        {categories.error ? <ErrorState message={categories.error} onRetry={categories.reload} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {(categories.data ?? []).map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
              <AppText variant="caption" muted>
                {c.name}
              </AppText>
            </View>
          ))}
        </View>
        <Divider />
        <ListRow testID="manage-categories" icon="pricetags-outline" label="Manage categories" onPress={() => router.push('/categories')} />
      </Card>

      <View
        testID="backup-section"
        style={{ gap: spacing.md }}
        onLayout={(e) => {
          backupY.current = e.nativeEvent.layout.y;
        }}>
      <AppText variant="label" muted>
        BACKUP & RESTORE
      </AppText>
      <Card>
        <AppText variant="caption" muted testID="last-backup">
          {settings.lastBackupAt ? `Last backup: ${new Date(settings.lastBackupAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : 'No backup yet. Export one to keep a copy outside the app.'}
        </AppText>
        <ListRow testID="backup-export" icon="download-outline" label="Export backup" onPress={() => backupAction(exportBackupFlow)} />
        <Divider />
        <ListRow testID="backup-restore" icon="cloud-upload-outline" label="Restore from file" onPress={() => backupAction(restoreBackupFlow)} />
        {safety.data !== undefined && safety.data !== null ? (
          <>
            <Divider />
            <ListRow
              testID="backup-undo"
              icon="arrow-undo-outline"
              label="Undo last restore"
              value={safety.data ? new Date(safety.data).toLocaleDateString() : undefined}
              onPress={() => backupAction(undoRestoreFlow)}
            />
          </>
        ) : null}
        <AppText variant="caption" muted>
          Backups are plain JSON files that stay on your device. Restoring replaces all current data after you confirm.
        </AppText>
      </Card>
      </View>

      <AppText variant="label" muted>
        ABOUT
      </AppText>
      <Card>
        <AppText muted>
          Storage: {info.data?.kind === 'sqlite' ? 'SQLite (on device)' : 'IndexedDB (browser)'} · schema v
          {info.data?.version ?? '…'}
        </AppText>
        <AppText variant="caption" muted>
          All data stays on this device. No account, no cloud.
        </AppText>
        <Divider />
        <ListRow testID="open-about" icon="information-circle-outline" label={`About ${APP_HEADER_NAME}`} onPress={() => router.push('/about')} />
      </Card>
    </Screen>
  );
}
