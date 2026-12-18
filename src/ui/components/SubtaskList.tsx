import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { combineDateTime, deadlineHasClockTime, formatDateKey, formatDeadline, formatTime, toDateKey, todayKey } from '@/domain/dates';
import type { SubtaskNode } from '@/domain/models';
import { countSubtasks, flattenSubtaskTree } from '@/domain/services/subtaskService';
import { useServices } from '@/state/appStore';
import { confirm } from '@/ui/components/dialogs';
import { DatePickerModal, TimePickerModal } from '@/ui/components/Pickers';
import { AppText, Button, Icon, Input, SelectButton } from '@/ui/components/primitives';
import { useAction, useTheme } from '@/ui/hooks';
import { radius, spacing, TOUCH } from '@/ui/theme';

const INDENT = 18;

export function SubtaskProgressBadge({
  nodes,
  onPress,
  expanded,
  muted = false,
  testID = 'subtask-progress-pill',
}: {
  nodes: SubtaskNode[];
  /** When set, the pill toggles subtask expand/collapse (Day/Week/Month rows). */
  onPress?: () => void;
  expanded?: boolean;
  /** Completed section: grey pill and chevron, including unfinished counts. */
  muted?: boolean;
  testID?: string;
}) {
  const p = useTheme();
  const { total, completed } = countSubtasks(nodes);
  if (!total) return null;
  const done = completed === total;
  const grey = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  const greyBg = p.scheme === 'dark' ? '#3A4158' : '#E4E6EE';
  const color = muted ? grey : done ? p.success : p.primary;
  const bg = muted ? greyBg : done ? `${p.success}22` : `${p.primary}18`;
  const body = (
    <>
      <Icon name="list-outline" size={12} color={color} />
      <AppText variant="caption" color={color} style={{ fontWeight: '600' }}>
        {completed}/{total}
      </AppText>
    </>
  );
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: !!expanded }}
        accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} subtasks, ${completed} of ${total}`}
        onPress={(e) => {
          (e as { stopPropagation?: () => void }).stopPropagation?.();
          onPress();
        }}
        hitSlop={6}
        style={[styles.progressPill, { backgroundColor: bg, borderColor: `${color}44` }]}>
        {body}
      </Pressable>
    );
  }
  return (
    <View testID={testID} accessibilityLabel={`${completed} of ${total} subtasks`} style={[styles.progressPill, { backgroundColor: bg, borderColor: `${color}44` }]}>
      {body}
    </View>
  );
}

/** Lists longer than five rows scroll, with an up arrow once moved and a down arrow under the last visible row. */
export function SubtaskWindow({ count, children, testID }: { count: number; children: ReactNode; testID?: string }) {
  const p = useTheme();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [offset, setOffset] = useState(0);
  const [max, setMax] = useState(0);
  if (count <= 5) return <View testID={testID}>{children}</View>;
  const row = 34;
  return (
    <View testID={testID}>
      {offset > 6 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scroll subtasks up"
          onPress={() => ref.current?.scrollTo({ y: Math.max(0, offset - row * 2), animated: true })}
          style={{ alignItems: 'center', paddingVertical: 2 }}>
          <Icon name="chevron-up" size={16} color={p.textSecondary} />
        </Pressable>
      ) : null}
      <ScrollView
        ref={ref}
        style={{ maxHeight: row * 5 }}
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          const limit = e.nativeEvent.contentSize.height - e.nativeEvent.layoutMeasurement.height;
          setOffset(y);
          setMax(Math.max(0, limit));
        }}>
        {children}
      </ScrollView>
      {max <= 0 || offset < max - 6 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scroll subtasks down"
          onPress={() => ref.current?.scrollTo({ y: offset + row * 2, animated: true })}
          style={{ alignItems: 'center', paddingVertical: 2 }}>
          <Icon name="chevron-down" size={16} color={p.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function DragGrip({ label, onMove }: { label: string; onMove: (dir: -1 | 1) => void }) {
  const p = useTheme();
  const y = useRef(0);
  return (
    <View
      accessibilityLabel={`Reorder ${label}`}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e: GestureResponderEvent) => {
        y.current = e.nativeEvent.pageY;
      }}
      onResponderMove={(e: GestureResponderEvent) => {
        const dy = e.nativeEvent.pageY - y.current;
        if (dy > 16) {
          y.current = e.nativeEvent.pageY;
          onMove(1);
        } else if (dy < -16) {
          y.current = e.nativeEvent.pageY;
          onMove(-1);
        }
      }}
      style={{ width: 22, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="reorder-three" size={16} color={p.textSecondary} />
    </View>
  );
}

function subDueChip(iso: string, today: string): string {
  const d = new Date(iso);
  const key = toDateKey(d);
  const day = key === today ? 'Today' : formatDateKey(key, 'MMM d');
  if (!deadlineHasClockTime(iso)) return day;
  const time = formatTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  return `${day} · ${time}`;
}

/**
 * Compact nested checklist.
 * Ticked rows are grey and struck through.
 * `muted` (Completed section) greys unfinished rows too, without striking them.
 * `detail` (task quick view) uses a primary check on finished rows.
 */
export function AgendaSubtasks({
  nodes,
  testID,
  muted = false,
  detail = false,
}: {
  nodes: SubtaskNode[];
  testID?: string;
  muted?: boolean;
  detail?: boolean;
}) {
  const p = useTheme();
  const run = useAction();
  const services = useServices();
  const today = todayKey(services.clock);
  const flat = flattenSubtaskTree(nodes);
  const doneInk = p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4';
  if (!flat.length) return null;
  return (
    <SubtaskWindow count={flat.length} testID={testID ? `${testID}-window` : undefined}>
    <View style={styles.agendaNest} testID={testID} accessibilityLabel="Subtasks">
      {flat.map((n) => {
        const ink = muted || n.completed ? doneInk : p.text;
        const check = n.completed ? (detail && !muted ? p.primary : doneInk) : muted ? doneInk : p.textSecondary;
        return (
          <View
            key={n.id}
            style={[
              styles.agendaRow,
              {
                marginLeft: n.depth * INDENT,
                borderColor: 'transparent',
                backgroundColor: 'transparent',
              },
            ]}>
            <DragGrip label={n.title} onMove={(dir) => run((s) => s.subtasks.move(n.id, dir))} />
            <Pressable
              testID={testID ? `${testID}-toggle-${n.id}` : undefined}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: n.completed }}
              accessibilityLabel={n.completed ? `Mark ${n.title} not completed` : `Mark ${n.title} completed`}
              hitSlop={6}
              onPress={() => run((s) => s.subtasks.toggleComplete(n.id))}
              style={styles.miniCheck}>
              <Icon name={n.completed ? 'checkbox' : 'square-outline'} size={16} color={check} />
            </Pressable>
            <AppText
              variant={detail ? 'body' : 'caption'}
              numberOfLines={1}
              style={[{ flex: 1, minWidth: 0, fontSize: detail ? 15 : 13 }, n.completed ? { textDecorationLine: 'line-through' } : undefined]}
              color={ink}>
              {n.title}
            </AppText>
            {n.deadlineAt && !n.completed && !muted ? (
              <View style={[styles.dueChip, { backgroundColor: `${p.primary}18` }]}>
                <AppText variant="caption" color={p.primary} numberOfLines={1}>
                  {subDueChip(n.deadlineAt, today)}
                </AppText>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
    </SubtaskWindow>
  );
}

function deadlineParts(iso: string | null): { date: string | null; time: string | null } {
  if (!iso) return { date: null, time: null };
  const d = new Date(iso);
  return {
    date: toDateKey(d),
    // Midnight means “date only” — do not treat it as a set clock time.
    time: deadlineHasClockTime(iso)
      ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      : null,
  };
}

/**
 * Full subtask editor for detail / edit screens: add, nest, tick, edit title/notes/deadline, delete.
 */
export function SubtaskEditor({
  occurrenceId,
  nodes,
  readOnly,
  testID = 'subtasks',
  scrollRef,
  sheet = false,
}: {
  occurrenceId: string;
  nodes: SubtaskNode[];
  readOnly?: boolean;
  testID?: string;
  /** Parent scroll view. Focusing the new-subtask field scrolls it above the keyboard. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Edit-task popup: checklist with due chips and remove, not the full composer. */
  sheet?: boolean;
}) {
  const p = useTheme();
  const run = useAction();
  const services = useServices();
  const today = todayKey(services.clock);
  const [draft, setDraft] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftDeadline, setDraftDeadline] = useState<string | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDeadline, setEditDeadline] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'draftDate' | 'draftTime' | 'editDate' | 'editTime'>(null);
  const flat = flattenSubtaskTree(nodes);
  const { total, completed } = countSubtasks(nodes);
  const composerRef = useRef<ComponentRef<typeof View>>(null);
  const composerFocused = useRef(false);
  const skipPickerClose = useRef(false);
  const [listOpen, setListOpen] = useState(sheet);
  const [sheetAdding, setSheetAdding] = useState(false);
  const revealComposer = useCallback(() => {
    const scroll = scrollRef?.current;
    const anchor = composerRef.current;
    if (!scroll || !anchor) return;
    if (typeof scroll.scrollResponderScrollNativeHandleToKeyboard === 'function') {
      scroll.scrollResponderScrollNativeHandleToKeyboard(anchor, 160, true);
      return;
    }
    scroll.scrollToEnd({ animated: true });
  }, [scrollRef]);
  useEffect(() => {
    const event = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(event, () => {
      if (composerFocused.current) revealComposer();
    });
    return () => sub.remove();
  }, [revealComposer]);
  const parentLabel = parentId ? flat.find((n) => n.id === parentId)?.title : null;
  const draftParts = deadlineParts(draftDeadline);
  const editParts = deadlineParts(editDeadline);

  async function add() {
    const title = draft.trim();
    if (!title) return;
    const ok = await run(
      (s) =>
        s.subtasks.add(occurrenceId, {
          title,
          notes: draftNotes.trim() || undefined,
          parentSubtaskId: parentId,
          deadlineAt: draftDeadline,
        }),
      'Subtask added',
    );
    if (ok) {
      setDraft('');
      setDraftNotes('');
      setDraftDeadline(null);
      setParentId(null);
      setSheetAdding(false);
    }
  }

  async function saveEdit() {
    if (!editingId) return;
    const ok = await run(
      (s) => s.subtasks.update(editingId, { title: editTitle, notes: editNotes, deadlineAt: editDeadline }),
      'Subtask saved',
    );
    if (ok) setEditingId(null);
  }

  async function remove(id: string, title: string) {
    if (!(await confirm('Delete subtask?', `"${title}" and any nested subtasks will be removed.`, 'Delete', true))) return;
    await run((s) => s.subtasks.remove(id), 'Subtask deleted');
  }

  return (
    <View
      style={[styles.editor, { borderColor: p.border, backgroundColor: p.surface }]}
      testID={testID}
      accessibilityLabel="Subtask checklist under main task">
      {sheet ? (
        <View style={styles.editorHeader}>
          <AppText variant="label" muted>
            SUBTASKS{total ? ` (${completed}/${total})` : ''}
          </AppText>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: listOpen }}
          accessibilityLabel={listOpen ? 'Collapse subtasks' : 'Expand subtasks'}
          onPress={() => setListOpen((v) => !v)}
          style={styles.editorHeader}
          testID={`${testID}-toggle`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="label" muted>
              SUBTASKS{total ? ` · ${completed}/${total}` : ''}
            </AppText>
            <Icon name={listOpen ? 'chevron-up' : 'chevron-down'} size={18} color={p.textSecondary} />
          </View>
          <AppText variant="caption" muted>
            Nested under this main task
          </AppText>
        </Pressable>
      )}
      {sheet || listOpen ? (<>

      {!sheet && flat.length === 0 ? (
        <AppText muted style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm }}>
          Break this task into smaller steps. Nest under a subtask for a third layer.
        </AppText>
      ) : null}

      <SubtaskWindow count={flat.length} testID={`${testID}-window`}>
      {flat.map((n) => (
        <View
          key={n.id}
          style={[
            styles.editRow,
            {
              borderColor: p.border,
              marginLeft: spacing.md + n.depth * INDENT,
              marginRight: spacing.md,
              marginBottom: spacing.xs,
              alignItems: sheet ? 'center' : 'flex-start',
              borderWidth: sheet ? 0 : 1,
              borderRadius: radius.md,
              backgroundColor: sheet ? 'transparent' : n.completed ? (p.scheme === 'dark' ? '#3A4158' : '#E6E8EE') : p.surface,
            },
          ]}>
          {!sheet && editingId === n.id ? (
            <View style={{ flex: 1, gap: spacing.sm, paddingVertical: spacing.sm }}>
              <Input testID={`${testID}-edit-title`} value={editTitle} onChangeText={setEditTitle} placeholder="Title" maxLength={200} />
              <Input testID={`${testID}-edit-notes`} value={editNotes} onChangeText={setEditNotes} placeholder="Details / notes" multiline />
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <View style={{ flex: 3 }}>
                  <SelectButton
                    testID={`${testID}-edit-deadline-date`}
                    icon="hourglass-outline"
                    placeholder="No deadline"
                    value={editParts.date ? formatDateKey(editParts.date, 'MMM d, yyyy') : null}
                    onPress={() => setPicker('editDate')}
                    onClear={() => setEditDeadline(null)}
                  />
                </View>
                    {editParts.date ? (
                  <View style={{ flex: 2 }}>
                    <SelectButton
                      testID={`${testID}-edit-deadline-time`}
                      icon="time-outline"
                      placeholder="None"
                      value={editParts.time ? formatTime(editParts.time) : null}
                      onPress={() => setPicker('editTime')}
                      onClear={editParts.time ? () => editParts.date && setEditDeadline(combineDateTime(editParts.date, null).toISOString()) : undefined}
                    />
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label="Cancel" tone="secondary" compact onPress={() => setEditingId(null)} style={{ flex: 1 }} />
                <Button testID={`${testID}-save-edit`} label="Save" compact onPress={saveEdit} disabled={!editTitle.trim()} style={{ flex: 1 }} />
              </View>
            </View>
          ) : sheet ? (
            <>
              <DragGrip label={n.title} onMove={(dir) => run((s) => s.subtasks.move(n.id, dir))} />
              <Pressable
                testID={`${testID}-toggle-${n.id}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: n.completed }}
                accessibilityLabel={n.completed ? `Mark ${n.title} not completed` : `Mark ${n.title} completed`}
                onPress={() => run((s) => s.subtasks.toggleComplete(n.id))}
                style={styles.miniCheck}>
                <Icon
                  name={n.completed ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={n.completed ? (p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4') : p.primary}
                />
              </Pressable>
              <AppText
                numberOfLines={1}
                style={[{ flex: 1, minWidth: 0 }, n.completed ? { textDecorationLine: 'line-through' } : undefined]}
                color={n.completed ? (p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4') : p.text}>
                {n.title}
              </AppText>
              <Pressable
                testID={`${testID}-deadline-${n.id}`}
                accessibilityRole="button"
                accessibilityLabel={n.deadlineAt ? `Due ${subDueChip(n.deadlineAt, today)}` : `Set due date for ${n.title}`}
                onPress={() => {
                  setEditingId(n.id);
                  setEditTitle(n.title);
                  setEditNotes(n.notes);
                  setEditDeadline(n.deadlineAt);
                  setPicker('editDate');
                }}
                style={[styles.dueChip, { backgroundColor: n.deadlineAt ? `${p.primary}18` : p.surfaceVariant }]}>
                <AppText variant="caption" color={n.deadlineAt ? p.primary : p.textSecondary} numberOfLines={1}>
                  {n.deadlineAt ? subDueChip(n.deadlineAt, today) : 'Due'}
                </AppText>
              </Pressable>
              <Pressable
                testID={`${testID}-delete-${n.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${n.title}`}
                hitSlop={8}
                onPress={() => remove(n.id, n.title)}
                style={styles.iconHit}>
                <AppText color={p.textSecondary}>×</AppText>
              </Pressable>
            </>
          ) : (
            <>
              {readOnly ? null : <DragGrip label={n.title} onMove={(dir) => run((s) => s.subtasks.move(n.id, dir))} />}
              <Pressable
                testID={`${testID}-toggle-${n.id}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: n.completed }}
                accessibilityLabel={n.completed ? `Mark ${n.title} not completed` : `Mark ${n.title} completed`}
                onPress={() => run((s) => s.subtasks.toggleComplete(n.id))}
                style={styles.miniCheck}
                disabled={readOnly}>
                <Icon name={n.completed ? 'checkbox' : 'square-outline'} size={20} color={n.completed ? (p.scheme === 'dark' ? '#A8AEBE' : '#8A91A4') : p.textSecondary} />
              </Pressable>
              <View style={{ flex: 1, paddingVertical: spacing.sm, gap: 2 }}>
                <AppText style={n.completed ? { textDecorationLine: 'line-through' } : undefined} color={n.completed ? p.textSecondary : p.text}>
                  {n.title}
                </AppText>
                {n.notes ? (
                  <AppText variant="caption" muted numberOfLines={3}>
                    {n.notes}
                  </AppText>
                ) : null}
                {n.deadlineAt ? (
                  <AppText variant="caption" color={p.textSecondary} testID={`${testID}-deadline-${n.id}`}>
                    Due {formatDeadline(n.deadlineAt)}
                  </AppText>
                ) : null}
              </View>
              {!readOnly ? (
                <View style={styles.rowActions}>
                  <Pressable
                    testID={`${testID}-nest-${n.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Add nested under ${n.title}`}
                    hitSlop={8}
                    onPress={() => {
                      setParentId(n.id);
                      setEditingId(null);
                    }}
                    style={styles.iconHit}>
                    <Icon name="git-branch-outline" size={18} color={p.primary} />
                  </Pressable>
                  <Pressable
                    testID={`${testID}-edit-${n.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${n.title}`}
                    hitSlop={8}
                    onPress={() => {
                      setEditingId(n.id);
                      setEditTitle(n.title);
                      setEditNotes(n.notes);
                      setEditDeadline(n.deadlineAt);
                      setParentId(null);
                    }}
                    style={styles.iconHit}>
                    <Icon name="create-outline" size={18} color={p.textSecondary} />
                  </Pressable>
                  <Pressable
                    testID={`${testID}-delete-${n.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${n.title}`}
                    hitSlop={8}
                    onPress={() => remove(n.id, n.title)}
                    style={styles.iconHit}>
                    <Icon name="trash-outline" size={18} color={p.error} />
                  </Pressable>
                </View>
              ) : null}
            </>
          )}
        </View>
      ))}
      </SubtaskWindow>

      {!readOnly && sheet ? (
        <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm, gap: spacing.xs }}>
          {sheetAdding ? (
            <View style={styles.addRow}>
              <Input
                testID={`${testID}-new-title`}
                value={draft}
                onChangeText={setDraft}
                placeholder="Subtask title"
                maxLength={200}
                autoFocus
                onSubmitEditing={() => void add()}
                style={{ flex: 1 }}
              />
              <Button testID={`${testID}-add`} label="Add" compact onPress={() => void add()} disabled={!draft.trim()} />
            </View>
          ) : (
            <Pressable testID={`${testID}-add-open`} accessibilityRole="button" onPress={() => setSheetAdding(true)}>
              <AppText color={p.primary} style={{ fontWeight: '600' }}>
                + Add subtask
              </AppText>
            </Pressable>
          )}
        </View>
      ) : null}
      {!readOnly && !sheet ? (
        <View ref={composerRef} collapsable={false} style={[styles.addBlock, { borderTopColor: p.border }]}>
          {parentId ? (
            <View style={styles.nestBanner}>
              <AppText variant="caption" color={p.info} style={{ flex: 1 }}>
                Nesting under “{parentLabel}”
              </AppText>
              <Pressable onPress={() => setParentId(null)} accessibilityLabel="Cancel nesting">
                <AppText variant="caption" color={p.primary}>
                  Clear
                </AppText>
              </Pressable>
            </View>
          ) : null}
          <View style={styles.addRow}>
            <Input
              testID={`${testID}-new-title`}
              value={draft}
              onChangeText={setDraft}
              placeholder={parentId ? 'Nested subtask title' : 'Add a subtask'}
              maxLength={200}
              onSubmitEditing={add}
              onFocus={() => {
                composerFocused.current = true;
                setTimeout(revealComposer, Platform.OS === 'android' ? 280 : 80);
              }}
              onBlur={() => {
                composerFocused.current = false;
              }}
              style={{ flex: 1 }}
            />
            <Button testID={`${testID}-add`} label="Add" compact onPress={add} disabled={!draft.trim()} />
          </View>
          <Input
            testID={`${testID}-new-notes`}
            value={draftNotes}
            onChangeText={setDraftNotes}
            placeholder="Note (optional)"
            multiline
            onFocus={() => {
              composerFocused.current = true;
              setTimeout(revealComposer, Platform.OS === 'android' ? 280 : 80);
            }}
            onBlur={() => {
              composerFocused.current = false;
            }}
          />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 3 }}>
              <SelectButton
                testID={`${testID}-new-deadline-date`}
                icon="hourglass-outline"
                placeholder="No deadline"
                value={draftParts.date ? formatDateKey(draftParts.date, 'MMM d, yyyy') : null}
                onPress={() => setPicker('draftDate')}
                onClear={() => setDraftDeadline(null)}
              />
            </View>
            {draftParts.date ? (
              <View style={{ flex: 2 }}>
                <SelectButton
                  testID={`${testID}-new-deadline-time`}
                  icon="time-outline"
                  placeholder="None"
                  value={draftParts.time ? formatTime(draftParts.time) : null}
                  onPress={() => setPicker('draftTime')}
                  onClear={draftParts.time ? () => draftParts.date && setDraftDeadline(combineDateTime(draftParts.date, null).toISOString()) : undefined}
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      </>) : null}

      <DatePickerModal
        visible={picker === 'draftDate'}
        value={draftParts.date}
        today={today}
        title="Subtask deadline"
        onChange={(d) => setDraftDeadline(combineDateTime(d, draftParts.time).toISOString())}
        onClose={() => setPicker(null)}
      />
      <TimePickerModal
        visible={picker === 'draftTime'}
        value={draftParts.time}
        title="Deadline time"
        onChange={(t) => draftParts.date && setDraftDeadline(combineDateTime(draftParts.date, t).toISOString())}
        onClose={() => setPicker(null)}
      />
      <DatePickerModal
        visible={picker === 'editDate'}
        value={editParts.date}
        today={today}
        title="Subtask deadline"
        onChange={(d) => {
          const iso = combineDateTime(d, editParts.time).toISOString();
          setEditDeadline(iso);
          if (sheet && editingId) void run((s) => s.subtasks.update(editingId, { deadlineAt: iso }));
          if (sheet) {
            skipPickerClose.current = true;
            setPicker('editTime');
          }
        }}
        onClose={() => {
          if (skipPickerClose.current) {
            skipPickerClose.current = false;
            return;
          }
          setPicker(null);
        }}
      />
      <TimePickerModal
        visible={picker === 'editTime'}
        value={editParts.time}
        title="Deadline time"
        onChange={(t) => {
          if (!editParts.date) return;
          const iso = combineDateTime(editParts.date, t).toISOString();
          setEditDeadline(iso);
          if (sheet && editingId) void run((s) => s.subtasks.update(editingId, { deadlineAt: iso }));
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  progressPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  agendaNest: { paddingBottom: spacing.xs, gap: 2 },
  dueChip: {
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
    maxWidth: 140,
  },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    marginVertical: 1,
    borderWidth: 0,
  },
  miniCheck: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  editor: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  editorHeader: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 2 },
  editRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingRight: spacing.sm, paddingLeft: spacing.sm },
  rowActions: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.sm },
  iconHit: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  addBlock: { borderTopWidth: StyleSheet.hairlineWidth, padding: spacing.md, gap: spacing.sm },
  nestBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
