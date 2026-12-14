import type { Agenda, Occurrence, SubtaskNode, Task } from '@/domain/models';
import { splitDayAgendaSections } from '@/ui/components/DayAgendaSections';

function stub(opts: {
  id: string;
  kind?: 'task' | 'event';
  status?: Occurrence['status'];
  priority?: Task['priority'];
  startTime?: string | null;
  subtasks?: SubtaskNode[];
}): Agenda {
  const occurrence: Occurrence = {
    id: opts.id,
    taskId: `t-${opts.id}`,
    date: '2026-12-08',
    startTime: opts.startTime !== undefined ? opts.startTime : opts.kind === 'event' ? '10:00' : null,
    endTime: opts.kind === 'event' ? '11:00' : null,
    endDate: null,
    status: opts.status ?? 'pending',
    completedAt: opts.status === 'completed' ? '2026-12-08T12:00:00.000Z' : null,
    isCarriedForward: false,
    carryForwardCount: 0,
    source: 'manual',
    recurrenceInstanceKey: null,
    originalDate: '2026-12-08',
    isException: false,
    titleOverride: null,
    notesOverride: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const task: Task = {
    id: `t-${opts.id}`,
    kind: opts.kind ?? 'task',
    title: opts.id,
    notes: '',
    categoryId: null,
    folderId: null,
    priority: opts.priority ?? 'medium',
    priorityExplicit: true,
    allDay: opts.kind !== 'event',
    defaultStartTime: null,
    defaultEndTime: null,
    deadlineAt: null,
    recurringRuleId: null,
    seriesId: null,
    reminderOffsetMinutes: null,
    deadlineReminderOffsetMinutes: null,
    reminderOffsets: null,
    reminderModes: null,
    location: null,
    attendees: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
  };
  return {
    occurrence,
    task,
    rule: null,
    category: null,
    subtasks: opts.subtasks ?? [],
    folder: null,
    history: [],
  };
}

describe('splitDayAgendaSections', () => {
  it('orders Events, pending Tasks, and Completed separately', () => {
    const items = [
      stub({ id: 'done-task', status: 'completed' }),
      stub({ id: 'open-task' }),
      stub({ id: 'meet', kind: 'event' }),
      stub({ id: 'past-event', kind: 'event', status: 'completed' }),
    ];
    const split = splitDayAgendaSections(items);
    expect(split.events.map((a) => a.occurrence.id)).toEqual(['meet']);
    expect(split.tasks.map((a) => a.occurrence.id)).toEqual(['open-task']);
    expect(split.completed.map((a) => a.occurrence.id)).toEqual(['done-task', 'past-event']);
  });

  it('sorts Events by start time and Tasks by priority', () => {
    const split = splitDayAgendaSections([
      stub({ id: 'late', kind: 'event', startTime: '15:00' }),
      stub({ id: 'early', kind: 'event', startTime: '09:00' }),
      stub({ id: 'low', priority: 'low' }),
      stub({ id: 'urgent', priority: 'urgent' }),
    ]);
    expect(split.events.map((a) => a.occurrence.id)).toEqual(['early', 'late']);
    expect(split.tasks.map((a) => a.occurrence.id)).toEqual(['urgent', 'low']);
  });

  it('treats all-subtasks-complete as Completed even when the parent is pending', () => {
    const sub: SubtaskNode = {
      id: 's1',
      occurrenceId: 'o',
      parentSubtaskId: null,
      title: 'Done step',
      notes: '',
      sortOrder: 0,
      completed: true,
      completedAt: '2026-12-08T10:00:00.000Z',
      deadlineAt: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-08T10:00:00.000Z',
      deletedAt: null,
      depth: 0,
      children: [],
    };
    const split = splitDayAgendaSections([stub({ id: 'checklist', subtasks: [sub] })]);
    expect(split.tasks).toHaveLength(0);
    expect(split.completed.map((a) => a.occurrence.id)).toEqual(['checklist']);
  });
});
