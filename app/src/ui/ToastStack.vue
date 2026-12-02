<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from './IconButton.vue';
import type { NoticeTone } from './Notice.vue';
import { useToasts, type ToastPosition, type ToastStyle } from '@/composables/useToasts';
import { __ } from '@/core/i18n';

/**
 * Toasts of both panels (the MeuMouse toast of the settings screens: colored header with the icon,
 * the title and the close button, the message below and a bar counting down to the auto close).
 * Styled by the `toast` component tokens (`--fd-ui-toast-*`: the merchant's appearance on the customer
 * panel, `Appearance\Admin_Theme` on the admin) and, on the customer panel, placed by the layout
 * (`toast_position`, `toast_style`). Reads the shared queue (`useToasts()`).
 */
const props = withDefaults(
  defineProps<{
    position?: ToastPosition;
    variant?: ToastStyle;
    /** Bottom positions clear the phone bottom bar. */
    raised?: boolean;
    /** Header title of the toasts that bring none; the tone name when empty. */
    title?: string;
  }>(),
  { position: 'top-right', variant: 'header', raised: false, title: '' },
);

const { toasts, dismiss, hold } = useToasts();

const stack = ref<HTMLElement | null>(null);
/** Where the focus was before it entered the stack: it goes back there when the last focused toast closes. */
let returnTo: HTMLElement | null = null;

function onStackFocusIn(event: FocusEvent): void {
  const from = event.relatedTarget as HTMLElement | null;

  if (from && !stack.value?.contains(from)) {
    returnTo = from;
  }
}

/** A toast keeps itself open while the focus is inside it (a customer reading or reaching its button). */
function onToastFocusOut(event: FocusEvent, id: number): void {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
    hold(id, false);
  }
}

/** Close a toast by hand; when it had the focus, the focus moves to the next toast or back to where it came from. */
function close(id: number): void {
  const index = toasts.findIndex((toast) => toast.id === id);
  const focused = !!stack.value?.contains(document.activeElement);

  dismiss(id);

  if (!focused) {
    return;
  }

  const next = toasts[index] ?? toasts[index - 1];

  void nextTick(() => {
    const target = next ? stack.value?.querySelector<HTMLElement>(`[data-fd-toast-id="${next.id}"] [data-fd-action="toast-close"]`) : returnTo;

    target?.focus();
  });
}

/** Static class names only: Tailwind scans the source and can't see classes built at runtime. */
const top = 'top-[calc(var(--wp-admin--admin-bar--height,0px)_+_1rem)]';

const placement = computed(() => {
  const bottom = props.raised ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-4' : 'bottom-4';

  return {
    'top-right': `${top} right-4`,
    'top-center': `${top} left-1/2 -translate-x-1/2`,
    'top-left': `${top} left-4`,
    'bottom-right': `${bottom} right-4`,
    'bottom-center': `${bottom} left-1/2 -translate-x-1/2`,
    'bottom-left': `${bottom} left-4`,
  }[props.position] ?? `${top} right-4`;
});

const fromTop = computed(() => props.position.startsWith('top'));

const tones: Record<NoticeTone, { icon: string; title: string; fill: string; header: string; text: string; border: string }> = {
  success: { icon: 'check-circle', title: __('Success'), fill: 'bg-(--fd-ui-toast-success)', header: 'text-(--fd-ui-toast-header-text)', text: 'text-(--fd-ui-toast-success)', border: 'border-l-(--fd-ui-toast-success)' },
  error: { icon: 'alert-circle', title: __('Error'), fill: 'bg-(--fd-ui-toast-error)', header: 'text-(--fd-ui-toast-header-text)', text: 'text-(--fd-ui-toast-error)', border: 'border-l-(--fd-ui-toast-error)' },
  info: { icon: 'info-circle', title: __('Information'), fill: 'bg-(--fd-ui-toast-info)', header: 'text-(--fd-ui-toast-header-text)', text: 'text-(--fd-ui-toast-info)', border: 'border-l-(--fd-ui-toast-info)' },
  warning: { icon: 'alert-triangle', title: __('Warning'), fill: 'bg-(--fd-ui-toast-warning)', header: 'text-(--fd-ui-toast-warning-header-text)', text: 'text-(--fd-ui-toast-warning)', border: 'border-l-(--fd-ui-toast-warning)' },
};
</script>

<template>
  <!-- Fixed, but rendered inside the mount point so tokens and the reset still apply. A named region, so it can be found from the landmarks. -->
  <div
    ref="stack"
    :class="['pointer-events-none fixed z-[100000] w-[min(var(--fd-ui-toast-width),calc(100vw_-_2rem))]', placement]"
    role="region"
    :aria-label="__('Notifications')"
    aria-live="polite"
    aria-atomic="false"
    data-fd-component="toast-stack"
    :data-fd-variant="variant"
    @focusin="onStackFocusIn"
  >
    <TransitionGroup
      tag="div"
      class="flex flex-col gap-3"
      enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
      :enter-from-class="fromTop ? '-translate-y-2 opacity-0' : 'translate-y-2 opacity-0'"
      leave-active-class="transition duration-200 ease-in motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <article
        v-for="toast in toasts"
        :key="toast.id"
        :class="[
          'pointer-events-auto relative overflow-hidden rounded-xl bg-(--fd-ui-toast-bg) text-(--fd-ui-toast-text) shadow-(--fd-ui-toast-shadow)',
          variant === 'minimal' ? ['border border-l-4 border-(--fd-ui-card-border)', tones[toast.tone].border] : '',
        ]"
        :role="toast.tone === 'error' ? 'alert' : 'status'"
        data-fd-component="toast"
        :data-fd-variant="toast.tone"
        :data-fd-toast-id="toast.id"
        @focusin="hold(toast.id, true)"
        @focusout="onToastFocusOut($event, toast.id)"
      >
        <template v-if="variant === 'header'">
          <header :class="['flex items-center gap-2 px-4 py-2 font-bold', tones[toast.tone].fill, tones[toast.tone].header]">
            <Icon :icon="tones[toast.tone].icon" :size="20" />
            <span class="mr-auto min-w-0 truncate text-theme-sm">{{ toast.title || title || tones[toast.tone].title }}</span>
            <!-- Plain close button of the MeuMouse toast: the icon alone, brighter on hover and focus. -->
            <button
              type="button"
              class="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-current opacity-60 transition-opacity hover:opacity-90 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-current"
              :aria-label="__('Close')"
              data-fd-action="toast-close"
              @click="close(toast.id)"
            >
              <Icon icon="x" :size="18" />
            </button>
          </header>
          <div class="px-4 py-4 text-theme-sm leading-6">{{ toast.message }}</div>
        </template>

        <div v-else class="flex items-start gap-3 py-3 pl-3 pr-2">
          <Icon :icon="tones[toast.tone].icon" :size="20" :class="['mt-0.5 shrink-0', tones[toast.tone].text]" />
          <div class="min-w-0 flex-1 text-theme-sm leading-6">
            <p v-if="toast.title" class="font-semibold">{{ toast.title }}</p>
            <p>{{ toast.message }}</p>
          </div>
          <IconButton icon="x" :label="__('Close')" size="sm" class="-mt-0.5" data-fd-action="toast-close" @click="close(toast.id)" />
        </div>

        <div
          v-if="toast.timeout > 0"
          :class="[
            'h-[3px] w-full origin-left animate-fd-toast-progress motion-reduce:animate-none',
            variant === 'minimal' && 'absolute inset-x-0 bottom-0',
            tones[toast.tone].fill,
          ]"
          :style="{ animationDuration: `${toast.timeout}ms` }"
        />
      </article>
    </TransitionGroup>
  </div>
</template>
