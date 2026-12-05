<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import type { NoticeTone } from './Notice.vue';
import { useToasts, type ToastAction } from '@/composables/useToasts';
import { __ } from '@/core/i18n';

/**
 * Toasts of the panel, laid out like Sonner: a pile in the bottom right corner where the newest
 * toast is in front and up to two older ones peek from behind it, scaled down. Pointing at the pile
 * (or moving the focus into it) fans it out into a list and stops the countdowns; on a touch screen a
 * toast is dismissed by swiping it right or down. Styled by the `toast` component tokens
 * (`--fd-ui-toast-*`): the icon takes the color of the tone, and a toast may bring actions under its
 * message. Reads the shared queue (`useToasts()`); takes no props.
 */
const { toasts, dismiss, pause, resume } = useToasts();

/** Toasts drawn at once; older ones wait, invisible, for a place. */
const VISIBLE = 3;
/** Pixels between two toasts of the open list, and how much of each older toast peeks out of the pile. */
const GAP = 14;
/** Pixels a toast has to be dragged before letting go dismisses it. */
const SWIPE_THRESHOLD = 45;

const stack = ref<HTMLElement | null>(null);
const hovered = ref(false);
const focused = ref(false);
const hidden = ref(false);
/** Where the focus was before it entered the stack: it goes back there when the last focused toast closes. */
let returnTo: HTMLElement | null = null;

const expanded = computed(() => hovered.value || focused.value);

watch(
  () => expanded.value || hidden.value,
  (reading) => (reading ? pause() : resume()),
);

// A toast that closes under the pointer sends no `mouseleave`: without this the pile would stay open.
watch(
  () => toasts.length,
  (length) => {
    if (length <= 1) {
      hovered.value = false;
    }
  },
);

function onVisibilityChange(): void {
  hidden.value = document.hidden;
}

/**
 * Natural height of each toast, by id. The pile gives every toast the height of the front one, so the
 * real heights can't be read back from the boxes: they are measured on the content inside them.
 */
const heights = reactive<Record<number, number>>({});

const observer = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const content = target as HTMLElement;
    const box = content.parentElement;
    const id = Number(box?.dataset.fdToastId);

    if (!box || !content.isConnected) {
      observer.unobserve(content);
      delete heights[id];
    } else {
      heights[id] = content.offsetHeight + box.offsetHeight - box.clientHeight;
    }
  }
});

function observe(content: unknown): void {
  if (content instanceof HTMLElement) {
    observer.observe(content);
  }
}

onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange));

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange);
  observer.disconnect();
  resume();
});

/** Place of each toast, in queue order (oldest first): the pile when closed, a list when open. */
const layout = computed(() => {
  const last = toasts.length - 1;
  const frontHeight = heights[toasts[last]?.id];
  const px = (value: number | undefined) => (value ? `${value}px` : undefined);
  let offset = 0;

  return toasts
    .map((toast, index) => ({ toast, behind: last - index }))
    .reverse()
    .map(({ toast, behind }) => {
      const own = heights[toast.id];
      const style = expanded.value
        ? { transform: `translateY(${-offset}px)`, height: px(own) }
        : { transform: `translateY(${-behind * GAP}px) scale(${1 - behind * 0.05})`, height: px(frontHeight) };

      offset += (own ?? 0) + GAP;

      const waiting = behind >= VISIBLE;

      // Hidden by inline style, not by an `opacity-0` class: the enter transition removes its own
      // `opacity-0` from the element when it ends and would take this one with it.
      return { front: behind === 0, waiting, style: { ...style, opacity: waiting ? 0 : undefined } };
    })
    .reverse();
});

function onFocusIn(event: FocusEvent): void {
  const from = event.relatedTarget as HTMLElement | null;

  if (from && !stack.value?.contains(from)) {
    returnTo = from;
  }

  focused.value = true;
}

function onFocusOut(event: FocusEvent): void {
  focused.value = !!stack.value?.contains(event.relatedTarget as Node | null);
}

/** Close a toast by hand; when it had the focus, the focus moves to the next toast or back to where it came from. */
function close(id: number): void {
  const index = toasts.findIndex((toast) => toast.id === id);
  const hadFocus = !!stack.value?.contains(document.activeElement);

  dismiss(id);

  if (!hadFocus) {
    return;
  }

  const next = toasts[index] ?? toasts[index - 1];

  void nextTick(() => {
    const target = next ? stack.value?.querySelector<HTMLElement>(`[data-fd-toast-id="${next.id}"] [data-fd-action="toast-close"]`) : returnTo;

    focused.value = !!next;
    target?.focus();
  });
}

let swipe: { box: HTMLElement; x: number; y: number; axis: 'x' | 'y' | null; amount: number } | null = null;

/**
 * Swiping is for touch and pen only: with a mouse the same drag selects the text, and an admin has
 * to be able to copy an error message out of a toast.
 */
function onPointerDown(event: PointerEvent): void {
  const box = event.currentTarget as HTMLElement;

  if (event.pointerType === 'mouse' || (event.target as HTMLElement).closest('button')) {
    return;
  }

  box.setPointerCapture(event.pointerId);
  // The toast follows the finger: the transition would make it lag behind.
  box.style.transition = 'none';
  swipe = { box, x: event.clientX, y: event.clientY, axis: null, amount: 0 };
}

function onPointerMove(event: PointerEvent): void {
  if (!swipe) {
    return;
  }

  const x = event.clientX - swipe.x;
  const y = event.clientY - swipe.y;

  swipe.axis ??= Math.abs(x) > Math.abs(y) ? 'x' : 'y';
  // Only towards the corner the toasts come from: right or down.
  swipe.amount = Math.max(0, swipe.axis === 'x' ? x : y);
  swipe.box.style.translate = swipe.axis === 'x' ? `${swipe.amount}px 0` : `0 ${swipe.amount}px`;
}

function onPointerUp(id: number): void {
  if (!swipe) {
    return;
  }

  const { box, amount } = swipe;

  swipe = null;
  box.style.transition = '';
  box.style.translate = '';

  if (amount >= SWIPE_THRESHOLD) {
    dismiss(id);
  }
}

/** An action answers the toast: it runs, and the toast has nothing left to say. */
function run(id: number, action: Readonly<ToastAction>): void {
  action.onClick();
  close(id);
}

/** Static class names only: Tailwind scans the source and can't see classes built at runtime. */
const tones: Record<NoticeTone, { icon: string; color: string }> = {
  success: { icon: 'check-circle', color: 'fd:text-(--fd-ui-toast-success)' },
  error: { icon: 'alert-circle', color: 'fd:text-(--fd-ui-toast-error)' },
  info: { icon: 'info-circle', color: 'fd:text-(--fd-ui-toast-info)' },
  warning: { icon: 'alert-triangle', color: 'fd:text-(--fd-ui-toast-warning)' },
};
</script>

<template>
  <!--
    Fixed, but rendered inside the mount point so tokens and the reset still apply. A named region, so
    it can be found from the landmarks. It has no height of its own (the toasts are absolute), so it
    never covers the page. On a phone it sits above the tab bar.
  -->
  <div
    ref="stack"
    class="fd:fixed fd:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] fd:right-4 fd:z-[100000] fd:w-[min(var(--fd-ui-toast-width),calc(100vw_-_2rem))] fd:sm:bottom-6 fd:sm:right-6"
    role="region"
    :aria-label="__('Notifications')"
    aria-live="polite"
    aria-atomic="false"
    data-fd-component="toast-stack"
    :data-fd-expanded="expanded"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
    @mouseenter="hovered = true"
    @mousemove="hovered = true"
    @mouseleave="hovered = false"
  >
    <TransitionGroup enter-from-class="fd:translate-y-full fd:opacity-0" leave-to-class="fd:translate-y-full fd:opacity-0">
      <!--
        The place in the pile is the inline `transform`; entering, leaving and swiping use the separate
        `translate` property, so the two never overwrite each other. The `after` strip fills the gap
        above each toast of the open list, so the pointer crossing it doesn't close the list.
      -->
      <article
        v-for="(toast, index) in toasts"
        :key="toast.id"
        :class="[
          'fd:absolute fd:inset-x-0 fd:bottom-0 fd:touch-none fd:rounded-xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-toast-bg) fd:text-(--fd-ui-toast-text) fd:shadow-(--fd-ui-toast-shadow)',
          'fd:transition-[transform,translate,opacity,height] fd:duration-400 fd:ease-out fd:motion-reduce:transition-none',
          'fd:after:absolute fd:after:inset-x-0 fd:after:bottom-full fd:after:h-4',
          layout[index].waiting && 'fd:pointer-events-none',
        ]"
        :style="layout[index].style"
        :role="toast.tone === 'error' ? 'alert' : 'status'"
        data-fd-component="toast"
        :data-fd-variant="toast.tone"
        :data-fd-toast-id="toast.id"
        :data-fd-front="layout[index].front"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp(toast.id)"
        @pointercancel="onPointerUp(toast.id)"
      >
        <!-- In the pile only the front toast shows its content: the ones behind it are just edges. -->
        <div
          :ref="observe"
          :class="[
            'fd:flex fd:items-start fd:gap-3 fd:p-4 fd:transition-opacity fd:duration-400 fd:motion-reduce:transition-none',
            !expanded && !layout[index].front && 'fd:pointer-events-none fd:opacity-0',
          ]"
        >
          <Icon :icon="tones[toast.tone].icon" :size="20" :class="['fd:shrink-0', tones[toast.tone].color]" />
          <div class="fd:min-w-0 fd:flex-1 fd:text-theme-sm fd:break-words">
            <p class="fd:font-semibold">{{ toast.title || toast.message }}</p>
            <p v-if="toast.title && toast.message" class="fd:mt-1 fd:text-(--fd-ui-color-muted)">{{ toast.message }}</p>
            <div v-if="toast.actions.length" class="fd:mt-2 fd:flex fd:flex-wrap fd:gap-x-4">
              <button
                v-for="action in toast.actions"
                :key="action.label"
                type="button"
                :class="[
                  'fd:inline-flex fd:cursor-pointer fd:items-center fd:gap-1 fd:rounded-sm fd:border-0 fd:bg-transparent fd:px-0 fd:py-1 fd:text-theme-sm fd:font-semibold fd:hover:underline fd:focus-visible:outline-2 fd:focus-visible:outline-current',
                  action.primary ? 'fd:text-(--fd-ui-toast-text)' : 'fd:text-(--fd-ui-color-muted)',
                ]"
                data-fd-action="toast-action"
                @click="run(toast.id, action)"
              >
                {{ action.label }}
                <Icon v-if="action.primary" icon="chevron-right" :size="16" />
              </button>
            </div>
          </div>
          <!-- The icon alone, on the right. The `before` box makes it a 44px touch target. -->
          <button
            type="button"
            class="fd:relative fd:flex fd:size-5 fd:shrink-0 fd:cursor-pointer fd:items-center fd:justify-center fd:rounded-sm fd:border-0 fd:bg-transparent fd:p-0 fd:text-(--fd-ui-color-muted) fd:before:absolute fd:before:-inset-3 fd:hover:text-(--fd-ui-toast-text) fd:focus-visible:text-(--fd-ui-toast-text) fd:focus-visible:outline-2 fd:focus-visible:outline-current"
            :aria-label="__('Close')"
            data-fd-action="toast-close"
            @click="close(toast.id)"
          >
            <Icon icon="x" :size="20" />
          </button>
        </div>
      </article>
    </TransitionGroup>
  </div>
</template>
