<script setup lang="ts">
import { ref, useId } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import Tooltip from './Tooltip.vue';
import { __, sprintf } from '@/core/i18n';

const props = withDefaults(
  defineProps<{
    accept?: string;
    /** Largest file in bytes; bigger files are refused before upload. */
    maxBytes?: number;
    disabled?: boolean;
    hint?: string;
    /** "bare": only the slot (e.g. an icon), styled by the parent; the default is a drop zone. */
    variant?: 'dropzone' | 'bare';
    /** Accessible name of a bare trigger. */
    label?: string;
    /** Accept several files at once; `select` is emitted once per file. */
    multiple?: boolean;
  }>(),
  { accept: undefined, maxBytes: 0, disabled: false, hint: '', variant: 'dropzone', label: undefined, multiple: false },
);

const emit = defineEmits<{ select: [file: File]; error: [message: string] }>();

const id = `fd-upload-${useId()}`;
const dragging = ref(false);

function take(files: FileList | null | undefined): void {
  const chosen = [...(files ?? [])].slice(0, props.multiple ? undefined : 1);

  for (const file of chosen) {
    if (props.maxBytes > 0 && file.size > props.maxBytes) {
      emit('error', sprintf(__('The file is larger than %s KB.'), Math.round(props.maxBytes / 1024)));
    } else {
      emit('select', file);
    }
  }
}

function onDrop(event: DragEvent): void {
  dragging.value = false;

  if (!props.disabled) {
    take(event.dataTransfer?.files);
  }
}
</script>

<template>
  <!-- The tooltip repeats the hidden label, so it isn't wired as a description. -->
  <Tooltip v-if="variant === 'bare'" :text="label" :describe="false">
    <label
      :for="id"
      :class="['fd:cursor-pointer', disabled ? 'fd:pointer-events-none fd:opacity-60' : '']"
      data-fd-component="file-upload"
    >
      <slot />
      <span v-if="label" class="fd:sr-only">{{ label }}</span>
      <input :id="id" type="file" class="fd:sr-only" :accept="accept" :multiple="multiple" :disabled="disabled" @change="take(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
    </label>
  </Tooltip>
  <label
    v-else
    :for="id"
    :class="[
      'fd:flex fd:cursor-pointer fd:flex-col fd:items-center fd:justify-center fd:gap-2 fd:rounded-2xl fd:border-2 fd:border-dashed fd:p-6 fd:text-center fd:transition-colors',
      dragging ? 'fd:border-ui-primary fd:bg-ui-primary/5' : 'fd:border-ui-border fd:hover:border-ui-primary',
      disabled ? 'fd:pointer-events-none fd:opacity-60' : '',
    ]"
    data-fd-component="file-upload"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="onDrop"
  >
    <Icon icon="arrow-out-up-square-half" :size="28" class="fd:text-ui-muted" />
    <span class="fd:text-theme-sm fd:font-medium fd:text-ui-text"><slot>{{ __('Choose a file or drag it here') }}</slot></span>
    <span v-if="hint" class="fd:text-theme-xs fd:text-ui-muted">{{ hint }}</span>
    <input :id="id" type="file" class="fd:sr-only" :accept="accept" :multiple="multiple" :disabled="disabled" @change="take(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
  </label>
</template>
