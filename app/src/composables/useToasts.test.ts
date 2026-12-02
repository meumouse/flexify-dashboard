import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToasts } from './useToasts';

describe('useToasts', () => {
  const toasts = useToasts();

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => {
    toasts.resume();
    [...toasts.toasts].forEach((toast) => toasts.dismiss(toast.id));
    vi.useRealTimers();
  });

  it('closes a toast when its time runs out, and keeps an error until dismissed', () => {
    toasts.success('Saved.', { timeout: 1000 });
    const error = toasts.error('Failed.');

    vi.advanceTimersByTime(1000);

    expect(toasts.toasts.map((toast) => toast.id)).toEqual([error]);
  });

  it('stops the countdown while paused and picks it up where it stopped', () => {
    toasts.info('Reading.', { timeout: 1000 });

    vi.advanceTimersByTime(600);
    toasts.pause();
    vi.advanceTimersByTime(5000);
    expect(toasts.toasts).toHaveLength(1);

    toasts.resume();
    vi.advanceTimersByTime(399);
    expect(toasts.toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(toasts.toasts).toHaveLength(0);
  });

  it('carries its actions, and none when it only informs', () => {
    const undo = { label: 'Undo', onClick: vi.fn() };

    toasts.success('Deleted.', { actions: [undo] });
    toasts.info('Saved.');

    expect(toasts.toasts.map((toast) => toast.actions.map((action) => action.label))).toEqual([['Undo'], []]);
  });

  it('does not start the countdown of a toast shown while paused', () => {
    toasts.pause();
    toasts.info('Later.', { timeout: 1000 });

    vi.advanceTimersByTime(5000);
    expect(toasts.toasts).toHaveLength(1);

    toasts.resume();
    vi.advanceTimersByTime(1000);
    expect(toasts.toasts).toHaveLength(0);
  });
});
