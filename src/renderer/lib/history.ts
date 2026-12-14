/**
 * Stack Hoàn tác / Làm lại (Undo/Redo) thuần TypeScript, bất biến, tất định.
 */

export interface HistoryStack<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
  limit: number;
}

export function createHistoryStack<T>(initial: T, limit = 50): HistoryStack<T> {
  return {
    past: [],
    present: initial,
    future: [],
    limit: Math.max(1, limit),
  };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T): HistoryStack<T> {
  if (Object.is(stack.present, next)) return stack;
  const nextPast = [...stack.past, stack.present];
  const trimmedPast = nextPast.length > stack.limit ? nextPast.slice(nextPast.length - stack.limit) : nextPast;
  return {
    past: trimmedPast,
    present: next,
    future: [],
    limit: stack.limit,
  };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1]!;
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
    limit: stack.limit,
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0]!;
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
    limit: stack.limit,
  };
}

export function canUndo<T>(stack: HistoryStack<T>): boolean {
  return stack.past.length > 0;
}

export function canRedo<T>(stack: HistoryStack<T>): boolean {
  return stack.future.length > 0;
}
