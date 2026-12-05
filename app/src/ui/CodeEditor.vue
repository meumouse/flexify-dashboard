<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { __ } from '@/core/i18n';
import Textarea from './Textarea.vue';
import type { CodeEditorHandle } from './code/editor';
import { useFieldContext } from './form';

/**
 * Code of a file, on CodeMirror: line numbers, folding, search (Ctrl+F), a corner to drag the editor
 * taller or shorter, and syntax colours picked by the extension of `filename` — PHP, CSS, JavaScript,
 * JSX/TSX, TypeScript, Vue and HTML. Any other file, `.txt` included, is edited as plain text in the
 * same editor.
 *
 * The library loads on demand, with one chunk per language. Until it arrives, and if it never does,
 * the code is in a plain `Textarea`: the file can be edited either way.
 *
 * Inside a FormField the writing area takes the field's label; alone, pass `ariaLabel`.
 */
const model = defineModel<string>({ default: '' });

const props = withDefaults(
  defineProps<{
    /** Name of the file being edited; its extension picks the language. */
    filename?: string;
    disabled?: boolean;
    /** Least height the editor opens with (any CSS length). It opens at 60% of the window when that is more. */
    minHeight?: string;
    /** Accessible name when there is no visible label (FormField). */
    ariaLabel?: string;
  }>(),
  { filename: '', disabled: false, minHeight: '24rem', ariaLabel: undefined },
);

const field = useFieldContext();
const hintId = useId();
const host = ref<HTMLElement | null>(null);
const ready = ref(false);
const height = computed(() => `max(${props.minHeight}, 60dvh)`);

let handle: CodeEditorHandle | null = null;
let unmounted = false;

onMounted(async () => {
  try {
    const { createCodeEditor } = await import('./code/editor');

    if (unmounted || !host.value) {
      return;
    }

    handle = createCodeEditor(host.value, {
      value: model.value,
      filename: props.filename,
      disabled: props.disabled,
      height: height.value,
      attributes: {
        // A contenteditable area is not labelable by <label for>: it points at the label instead.
        ...(field ? { 'aria-labelledby': `${field.id}-label` } : { 'aria-label': props.ariaLabel ?? __('Code') }),
        'aria-describedby': [field?.describedBy.value, hintId].filter(Boolean).join(' '),
      },
      onChange: (value) => (model.value = value),
    });
    ready.value = true;
  } catch {
    // The chunk did not download, or the browser cannot run it: the textarea stays.
  }
});

// Text set from outside (another file, changes discarded) shows in the editor.
watch(model, (value) => handle?.setValue(value));
watch(
  () => props.filename,
  (value) => handle?.setFilename(value),
);
watch(
  () => props.disabled,
  (value) => handle?.setDisabled(value),
);

onBeforeUnmount(() => {
  unmounted = true;
  handle?.destroy();
});
</script>

<template>
  <div class="fd:flex fd:flex-col fd:gap-2" data-fd-component="code-editor">
    <div v-show="ready" ref="host" />
    <Textarea v-if="!ready" v-model="model" monospace spellcheck="false" autocapitalize="off" :aria-label="ariaLabel" :disabled="disabled" :style="{ height }" />
    <!-- Tab indents inside the editor, so the way out by keyboard has to be said (WCAG 2.1.2). -->
    <p v-if="ready" :id="hintId" class="fd:text-theme-xs fd:text-(--fd-ui-color-muted)">{{ __('Tab indents the code. To leave the editor with the keyboard, press Esc and then Tab.') }}</p>
  </div>
</template>
