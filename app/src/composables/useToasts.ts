import { reactive, readonly } from 'vue';
import type { NoticeTone } from '@/ui/Notice.vue';

/** A button under the message of a toast. */
export interface ToastAction {
  label: string;
  /** Runs on the click; the toast closes right after it. */
  onClick: () => void;
  /** The action the toast is there for: drawn stronger, with an arrow. The others are muted. */
  primary?: boolean;
}

export interface Toast {
  id: number;
  tone: NoticeTone;
  message: string;
  title?: string;
  /** Milliseconds before it closes on its own; 0 stays until dismissed. */
  timeout: number;
  /** Buttons under the message; empty for a toast that only informs. */
  actions: ToastAction[];
}

export interface ToastOptions {
  title?: string;
  timeout?: number;
  actions?: ToastAction[];
}

const state = reactive<{ toasts: Toast[] }>({ toasts: [] });
const defaults = { timeout: 4000 };
let next = 1;
/** Countdown of each toast that closes on its own; `handle` is unset while the queue is paused. */
const timers = new Map<number, { handle?: number; startedAt: number; remaining: number }>();
let paused = false;

/**
 * Default lifetime of the toasts shown from now on (the customer panel follows the appearance
 * layout). Errors still stay until dismissed unless a toast sets its own timeout.
 *
 * @param timeout Milliseconds; 0 keeps every toast until dismissed.
 */
export function setToastTimeout(timeout: number): void {
  defaults.timeout = Number.isFinite(timeout) && timeout >= 0 ? timeout : 4000;
}

/**
 * App-wide toast queue (one per app instance on the page). Toasts disappear after `timeout` ms, and
 * the countdown stops while the queue is paused (`pause()`: someone is reading it); errors stay
 * until dismissed.
 */
export function useToasts() {
  function dismiss(id: number): void {
    const index = state.toasts.findIndex((toast) => toast.id === id);

    window.clearTimeout(timers.get(id)?.handle);
    timers.delete(id);

    if (index !== -1) {
      state.toasts.splice(index, 1);
    }
  }

  function start(id: number): void {
    const timer = timers.get(id);

    if (timer) {
      timer.startedAt = Date.now();
      timer.handle = window.setTimeout(() => dismiss(id), timer.remaining);
    }
  }

  /** Stop every countdown where it is (the pointer or the focus is on the toasts, or the tab is hidden). */
  function pause(): void {
    if (paused) {
      return;
    }

    paused = true;

    for (const timer of timers.values()) {
      window.clearTimeout(timer.handle);
      timer.handle = undefined;
      timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt));
    }
  }

  /** Pick the countdowns up from where `pause()` left them. */
  function resume(): void {
    if (!paused) {
      return;
    }

    paused = false;

    for (const id of timers.keys()) {
      start(id);
    }
  }

  function show(tone: NoticeTone, message: string, options: ToastOptions = {}): number {
    const id = next++;
    const timeout = options.timeout ?? (tone === 'error' ? 0 : defaults.timeout);

    state.toasts.push({ id, tone, message, title: options.title, timeout, actions: options.actions ?? [] });

    if (timeout > 0) {
      timers.set(id, { startedAt: 0, remaining: timeout });

      if (!paused) {
        start(id);
      }
    }

    return id;
  }

  return {
    toasts: readonly(state).toasts,
    show,
    dismiss,
    pause,
    resume,
    success: (message: string, options?: ToastOptions) => show('success', message, options),
    error: (message: string, options?: ToastOptions) => show('error', message, options),
    info: (message: string, options?: ToastOptions) => show('info', message, options),
    warning: (message: string, options?: ToastOptions) => show('warning', message, options),
  };
}
