<script setup lang="ts">
import { computed, ref } from 'vue';
import { useFieldContext, type ControlSize } from './form';

/**
 * One-time code: one box per digit. A single real input sits over the boxes, so pasting the whole
 * code, the browser's code autofill (`one-time-code`) and screen readers all work as with any field.
 */
const model = defineModel<string>({ default: '' });

const props = withDefaults(
  defineProps<{
    /** How many digits the code has. */
    length?: number;
    size?: ControlSize;
    disabled?: boolean;
    /** Id override when used outside FormField. */
    id?: string;
    /** Stable field name, so the browser offers the code it read from a message. */
    name?: string;
    /** Accessible name when there is no visible label (FormField). */
    ariaLabel?: string;
  }>(),
  { length: 6, size: 'md', disabled: false, id: undefined, name: 'one-time-code', ariaLabel: undefined },
);

const emit = defineEmits<{
  /** Every digit is in. Carries the code: the model passed down is a tick behind this event. */
  complete: [code: string];
}>();

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
const input = ref<HTMLInputElement | null>(null);
const focused = ref(false);
const boxSize = computed(() => ({ sm: 'fd:h-10 fd:text-theme-md', md: 'fd:h-12 fd:text-theme-lg', lg: 'fd:h-14 fd:text-theme-xl' })[props.size]);
/** Box the next digit goes into (the last one once full). */
const current = computed(() => Math.min(model.value.length, props.length - 1));

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  const value = target.value.replace(/\D+/g, '').slice(0, props.length);

  target.value = value;
  model.value = value;

  if (value.length === props.length) {
    emit('complete', value);
  }
}

/** Keep the caret at the end: the boxes show the digits, so editing happens from the end only. */
function toEnd(): void {
  const end = input.value?.value.length ?? 0;

  input.value?.setSelectionRange(end, end);
}

defineExpose({
  /** Move the focus to the code. */
  focus: () => input.value?.focus(),
});
</script>

<template>
  <div class="fd:relative fd:w-full" data-fd-component="input" data-fd-variant="otp">
    <div aria-hidden="true" class="fd:grid fd:gap-2" :style="{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }">
      <div
        v-for="index in length"
        :key="index"
        :class="[
          boxSize,
          'fd:flex fd:items-center fd:justify-center fd:rounded-lg fd:border fd:bg-(--fd-ui-input-bg) fd:font-semibold fd:tabular-nums fd:text-(--fd-ui-input-text)',
          'fd:transition-colors fd:duration-(--fd-ui-duration)',
          field?.invalid.value
            ? 'fd:border-ui-danger'
            : focused && index - 1 === current
              ? 'fd:border-2 fd:border-(--fd-ui-input-focus-border)'
              : 'fd:border-(--fd-ui-input-border)',
          disabled ? 'fd:opacity-60' : '',
        ]"
      >
        <template v-if="model[index - 1]">{{ model[index - 1] }}</template>
        <span v-else-if="focused && index - 1 === current" class="fd:h-5 fd:w-px fd:animate-pulse fd:bg-(--fd-ui-input-text)" />
      </div>
    </div>
    <input
      :id="inputId"
      ref="input"
      :value="model"
      type="text"
      inputmode="numeric"
      autocomplete="one-time-code"
      enterkeyhint="done"
      :name="name"
      :pattern="`\\d{${length}}`"
      :maxlength="length"
      :disabled="disabled"
      :required="field?.required.value || undefined"
      :aria-invalid="field?.invalid.value || undefined"
      :aria-describedby="field?.describedBy.value"
      :aria-label="ariaLabel"
      class="fd:absolute fd:inset-0 fd:size-full fd:cursor-text fd:border-0 fd:bg-transparent fd:text-transparent fd:caret-transparent fd:opacity-0 fd:outline-none fd:disabled:cursor-not-allowed"
      @input="onInput"
      @focus="(focused = true), toEnd()"
      @blur="focused = false"
      @click="toEnd"
      @keyup="toEnd"
    />
  </div>
</template>
