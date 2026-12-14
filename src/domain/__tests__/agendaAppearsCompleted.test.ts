import type { Agenda, Occurrence, SubtaskNode, Task } from '../models';
import { agendaAppearsCompleted, agendasAllAppearCompleted } from '../services/subtaskService';

function stub(opts: {
  status?: Occurrence['status'];
  subtasks?: SubtaskNode[];
}): Agenda {
  const occurrence: Occurrence = {
    id: 'o1',
    taskId: 't1',
    date: '2026-12-04',
    startTime: null,
    endTime: null,
    endDate: null,
    status: opts.status ?? 'pending',
    completedAt: null,
    isCarriedForward: false,
    carryForwardCount: 0,
    source: 'manual',
    recurrenceInstanceKey: null,
    originalDate: null,
    isException: false,
    titleOverride: null,
    notesOverride: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const task: Task = {
    id: 't1',
    kind: 'task',
    title: 'Ship',
    notes: '',
    categoryId: null,
    folderId: null,
    priority: 'medium',
    priorityExplicit: true,
    allDay: true,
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
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
  };
  return { occurrence, task, rule: null, category: null, subtasks: opts.subtasks ?? [], folder: null, history: [] };
}

function sub(title: string, completed: boolean, children: SubtaskNode[] = []): SubtaskNode {
  return {
    id: title,
    occurrenceId: 'o1',
    parentSubtaskId: null,
    title,
    notes: '',
    sortOrder: 0,
    completed,
    completedAt: completed ? '2026-01-01T00:00:00.000Z' : null,
    deadlineAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deletedAt: null,
    depth: 0,
    children,
  };
}

describe('agendaAppearsCompleted', () => {
  it('follows occurrence status when there are no subtasks', () => {
    expect(agendaAppearsCompleted(stub({ status: 'pending' }))).toBe(false);
    expect(agendaAppearsCompleted(stub({ status: 'completed' }))).toBe(true);
  });

  it('requires every subtask done even if the parent is pending', () => {
    const pending = stub({ status: 'pending', subtasks: [sub('A', true), sub('B', true)] });
    expect(agendaAppearsCompleted(pending)).toBe(true);
    const incomplete = stub({ status: 'completed', subtasks: [sub('A', true), sub('B', false)] });
    expect(agendaAppearsCompleted(incomplete)).toBe(false);
  });

  it('clears when a nested incomplete subtask exists', () => {
    const nested = stub({
      status: 'completed',
      subtasks: [sub('A', true, [{ ...sub('A1', false), depth: 1, parentSubtaskId: 'A' }])],
    });
    expect(agendaAppearsCompleted(nested)).toBe(false);
  });
});

describe('agendasAllAppearCompleted', () => {
  it('is false for an empty list and true when every item appears completed', () => {
    expect(agendasAllAppearCompleted([])).toBe(false);
    expect(
      agendasAllAppearCompleted([
        stub({ status: 'completed' }),
        stub({ status: 'pending', subtasks: [sub('X', true)] }),
      ]),
    ).toBe(true);
    expect(agendasAllAppearCompleted([stub({ status: 'pending' }), stub({ status: 'completed' })])).toBe(false);
  });
});
