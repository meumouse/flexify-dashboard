<script setup lang="ts">
import Button from './Button.vue';
import Modal from './Modal.vue';
import { __ } from '@/core/i18n';

const open = defineModel<boolean>('open', { default: false });

withDefaults(
  defineProps<{ title: string; message?: string; confirmLabel?: string; danger?: boolean; loading?: boolean }>(),
  { message: '', confirmLabel: '', danger: false, loading: false },
);

defineEmits<{ confirm: [] }>();
</script>

<template>
  <Modal v-model:open="open" :title="title" size="sm" :persistent="loading">
    <p v-if="message" class="fd:text-theme-sm fd:text-ui-muted">{{ message }}</p>
    <slot />
    <template #footer>
      <!-- In a destructive confirmation the safe action takes the focus (modern-web-guidance, dialog). -->
      <Button variant="ghost" :disabled="loading" :autofocus="danger" @click="open = false">{{ __('Cancel') }}</Button>
      <Button :variant="danger ? 'danger' : 'primary'" :loading="loading" :autofocus="!danger" @click="$emit('confirm')">
        {{ confirmLabel || __('Confirm') }}
      </Button>
    </template>
  </Modal>
</template>
