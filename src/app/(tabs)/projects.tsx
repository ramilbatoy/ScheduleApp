import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutRectangle } from 'react-native';

import { formatDateKey } from '@/domain/dates';
import type { FolderCard, FolderListFilter, FolderSortKey } from '@/domain/folderProgress';
import { isNamedPriority } from '@/domain/models';
import { useServices, useSettings } from '@/state/appStore';
import { PRIORITY_LABEL } from '@/ui/components/AgendaRow';
import { FolderCardChrome } from '@/ui/components/FolderCardChrome';
import { FolderForm } from '@/ui/components/FolderForm';
import { OptionsModal } from '@/ui/components/Pickers';
import { ReadyScreen } from '@/ui/components/ReadyScreen';
import { SearchFieldPopup } from '@/ui/components/SearchFieldPopup';
import { ViewLayoutToggle, type ListLayout } from '@/ui/components/ViewLayoutToggle';
import { AppText, Button, Chip, EmptyState, ErrorState, Icon, IconButton, LoadingState } from '@/ui/components/primitives';
import { useFolderGridColumns } from '@/ui/hooks/useFolderGridColumns';
import { useQuery, useTheme } from '@/ui/hooks';
import { folderCardPaint } from '@/ui/folderCardPaint';
import { FOLDER_GRID_GUTTER, FOLDER_GRID_ROW_MIN, folderGridCellStyle, folderGridWrapStyle } from '@/ui/layout/folderGrid';
import { useSafeAndroidBack } from '@/ui/navigation';
import { radius, spacing } from '@/ui/theme';

const FOLDER_STATUS_LABEL: Record<FolderCard['status'], string> = {
  active: 'Active',
  archived: 'Archived',
  completed: 'Completed',
};

const FILTERS: { value: FolderListFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

const SORTS: { value: FolderSortKey; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'target', label: 'Target' },
  { value: 'priority', label: 'Priority' },
  { value: 'progress', label: 'Progress' },
  { value: 'created', label: 'Created' },
  { value: 'updated', label: 'Updated' },
  { value: 'manual', label: 'Custom' },
];

function targetLabel(card: FolderCard): string | null {
  if (card.target.remainingDays === null) return null;
  if (card.target.overdue && card.progress.percent < 100) {
    const n = Math.abs(card.target.remainingDays);
    return `${n} day${n === 1 ? '' : 's'} overdue`;
  }
  if (card.target.remainingDays === 0) return 'Due today';
  return `${card.target.remainingDays} day${card.target.remainingDays === 1 ? '' : 's'} left`;
}

export default function ProjectsScreen() {
  return (
    <ReadyScreen testID="projects-boot">
      <ProjectsScreenReady />
    </ReadyScreen>
  );
}

function ProjectsScreenReady() {
  const p = useTheme();
  const services = useServices();
  const settings = useSettings();
  useSafeAndroidBack();
  const [text, setText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState<FolderListFilter>('all');
  const [sort, setSort] = useState<FolderSortKey>('name');
  const [creating, setCreating] = useState(false);
  const [layout, setLayout] = useState<ListLayout>(settings.defaultFolderListView);
  const [picker, setPicker] = useState<null | 'filter' | 'sort'>(null);
  const searchBtnRef = useRef<ComponentRef<typeof View>>(null);
  const [searchAnchor, setSearchAnchor] = useState<LayoutRectangle | null>(null);

  function openSearch() {
    const node = searchBtnRef.current as (ComponentRef<typeof View> & { measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void }) | null;
    if (node?.measureInWindow) {
      node.measureInWindow((x, y, width, height) => {
        setSearchAnchor({ x, y, width, height });
        setSearchOpen(true);
      });
      return;
    }
    setSearchAnchor(null);
    setSearchOpen(true);
  }
  const { columns, onGridLayout, contentWidth, windowWidth } = useFolderGridColumns('grid');
  const gridAllowed = contentWidth >= FOLDER_GRID_ROW_MIN;
  const showGrid = gridAllowed && layout === 'grid';
  const compact = showGrid;
  const all = useQuery((s) => s.folders.cards(), []);
  const shown = useQuery((s) => s.folders.cards({ text, filter, sort }), [text, filter, sort]);
  const filterLabel = FILTERS.find((f) => f.value === filter)?.label ?? 'All';
  const sortLabel = SORTS.find((s) => s.value === sort)?.label ?? 'Name';

  useEffect(() => {
    setLayout(settings.defaultFolderListView);
  }, [settings.defaultFolderListView]);

  const counts = {
    active: (all.data ?? []).filter((c) => c.status === 'active').length,
    overdue: (all.data ?? []).filter((c) => c.status === 'active' && c.target.overdue && c.progress.percent < 100).length,
    completed: (all.data ?? []).filter((c) => c.status === 'completed').length,
  };

  async function move(id: string, dir: -1 | 1) {
    const ids = (shown.data ?? []).map((c) => c.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const next = [...ids];
    const [row] = next.splice(i, 1);
    next.splice(j, 0, row);
    await services.folders.reorder(next);
    shown.reload();
    all.reload();
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 120 }}>
        <View style={styles.titleRow}>
          <AppText variant="title" style={styles.title} numberOfLines={1} testID="projects-title">
            Folder
          </AppText>
          <View style={styles.titleControls}>
            <View ref={searchBtnRef} collapsable={false}>
              <IconButton testID="projects-search-open" icon="search" label="Search folders" onPress={openSearch} />
            </View>
            <Chip
              testID="projects-filter"
              icon="filter-outline"
              label={filterLabel}
              selected={filter !== 'all'}
              onPress={() => setPicker('filter')}
              flexible
            />
            <Chip
              testID="projects-sort"
              icon="swap-vertical"
              label={sortLabel}
              selected={sort !== 'name'}
              onPress={() => setPicker('sort')}
              flexible
            />
          </View>
        </View>
        <View style={styles.overviewRow}>
          <AppText variant="caption" muted style={{ flex: 1 }} testID="projects-overview">
            {counts.active} active · {counts.overdue} overdue · {counts.completed} completed
          </AppText>
          {gridAllowed ? <ViewLayoutToggle testID="projects-layout" layout={layout} onChange={setLayout} /> : null}
        </View>
        {shown.error ? <ErrorState message={shown.error} onRetry={shown.reload} /> : null}
        {!shown.data && !shown.error ? <LoadingState /> : null}
        {shown.data && shown.data.length === 0 ? (
          <EmptyState icon="folder-open-outline" title={text ? 'No matches' : 'No folders yet'} message="Folders group tasks into projects. Tap + to add one. Categories stay separate." />
        ) : null}
        <View
          key={windowWidth}
          onLayout={onGridLayout}
          style={
            showGrid
              ? folderGridWrapStyle()
              : { marginHorizontal: -FOLDER_GRID_GUTTER, paddingHorizontal: FOLDER_GRID_GUTTER, gap: spacing.sm }
          }>
          {shown.data?.map((card, index) => {
            const due = targetLabel(card);
            const open = () => router.push({ pathname: '/folder/[id]', params: { id: card.id } });
            const completed = card.status === 'completed';
            const summary = `${card.progress.completed}/${card.progress.total || 0} completed · ${card.progress.percent}%${
              card.progress.pending ? ` · ${card.progress.pending} to-do` : ''
            }${card.progress.overdue ? ` · ${card.progress.overdue} overdue` : ''}`;
            const paint = folderCardPaint(completed);
            const overdueText =
              card.target.overdue && card.progress.percent < 100
                ? due
                : card.progress.overdue
                  ? `${card.progress.overdue} overdue`
                  : null;
            return (
              <View key={card.id} style={showGrid ? folderGridCellStyle(columns) : { minWidth: 0 }}>
                <View
                  testID={`project-card-${index}`}
                  style={{
                    gap: compact ? spacing.xs : spacing.sm,
                    minWidth: 0,
                    overflow: 'hidden',
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: paint.borderColor,
                    borderRadius: radius.lg,
                    backgroundColor: paint.backgroundColor,
                    padding: compact ? spacing.sm : spacing.lg,
                  }}>
                  <View
                    style={{
                      height: 8,
                      marginTop: -(compact ? spacing.sm : spacing.lg),
                      marginHorizontal: -(compact ? spacing.sm : spacing.lg),
                      backgroundColor: paint.tab,
                    }}
                  />
                  <View style={{ flexDirection: 'row', gap: compact ? spacing.xs : spacing.sm, alignItems: 'flex-start', minWidth: 0 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open folder ${card.name}`}
                      onPress={open}
                      style={{ flex: 1, minWidth: 0 }}
                      testID={`project-card-${index}-open`}>
                      <FolderCardChrome
                        name={card.name}
                        color={card.color}
                        icon={card.icon}
                        percent={card.progress.percent}
                        summary={summary}
                        detail={settings.folderDetailView}
                        todoCount={card.progress.pending}
                        metaInline={!showGrid}
                        dateRangeText={card.target.date ? formatDateKey(card.target.date, 'MMM d, yyyy') : null}
                        overdueText={overdueText}
                        priorityLabel={isNamedPriority(card.effectivePriority) ? PRIORITY_LABEL[card.effectivePriority] : ''}
                        priorityColor={isNamedPriority(card.effectivePriority) ? p.priority[card.effectivePriority] : p.textSecondary}
                        targetText={showGrid ? due : null}
                        targetUrgent={!!(card.target.overdue && card.progress.percent < 100)}
                        statusLabel={card.status !== 'active' ? FOLDER_STATUS_LABEL[card.status] : null}
                        compact={compact}
                        titleLines={2}
                        ink={paint.ink}
                        testID={`project-card-${index}`}
                      />
                    </Pressable>
                    {sort === 'manual' ? (
                      <View style={{ flexShrink: 0 }}>
                        <Button label="Up" compact tone="ghost" onPress={() => move(card.id, -1)} />
                        <Button label="Down" compact tone="ghost" onPress={() => move(card.id, 1)} />
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <SearchFieldPopup
        visible={searchOpen}
        value={text}
        onChangeText={setText}
        onClose={() => setSearchOpen(false)}
        placeholder="Search folders"
        testID="projects-search"
        anchor={searchAnchor}
      />
      <Pressable
        testID="projects-add"
        accessibilityRole="button"
        accessibilityLabel="Add folder"
        onPress={() => setCreating(true)}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: p.primary, opacity: pressed ? 0.85 : 1, shadowColor: p.scheme === 'dark' ? '#000000' : p.text },
        ]}>
        <Icon name="add" size={30} color={p.onPrimary} />
      </Pressable>
      <FolderForm
        visible={creating}
        onClose={() => setCreating(false)}
        onSaved={() => {
          shown.reload();
          all.reload();
        }}
      />
      <OptionsModal<FolderListFilter>
        visible={picker === 'filter'}
        title="Filter folders"
        value={filter}
        options={FILTERS}
        onChange={setFilter}
        onClose={() => setPicker(null)}
      />
      <OptionsModal<FolderSortKey>
        visible={picker === 'sort'}
        title="Sort by"
        value={sort}
        options={SORTS}
        onChange={setSort}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, minWidth: 0 },
  title: { flexShrink: 1, minWidth: 48 },
  titleControls: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs },
  overviewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
