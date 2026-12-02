<script setup lang="ts">
import Avatar from './Avatar.vue';

/**
 * Who is signed in: avatar, name and e-mail. `stacked` centers a large avatar above the text (the
 * customer card of the Classic panel), with an `avatar-actions` slot laid over the avatar's corners.
 */
withDefaults(defineProps<{ name: string; email?: string; avatar?: string; compact?: boolean; stacked?: boolean; size?: number; avatarOnly?: boolean }>(), {
  email: '',
  avatar: '',
  compact: false,
  stacked: false,
  size: 0,
  avatarOnly: false,
});
</script>

<template>
  <div v-if="stacked" class="flex min-w-0 flex-col items-center gap-3 text-center" data-fd-component="user-card">
    <div class="relative">
      <Avatar :src="avatar" :name="name" :size="size || 104" class="ring-4 ring-(--fd-ui-card-bg)" />
      <slot name="avatar-actions" />
    </div>
    <div v-if="!avatarOnly" class="w-full min-w-0">
      <p class="truncate text-theme-md font-semibold text-ui-text">{{ name }}</p>
      <p v-if="email" class="truncate text-theme-sm text-ui-muted">{{ email }}</p>
    </div>
  </div>
  <div v-else class="flex min-w-0 items-center gap-3" data-fd-component="user-card">
    <Avatar :src="avatar" :name="name" :size="size || (compact ? 32 : 44)" />
    <div v-if="!compact" class="min-w-0">
      <p class="truncate text-theme-sm font-semibold text-ui-text">{{ name }}</p>
      <p v-if="email" class="truncate text-theme-xs text-ui-muted">{{ email }}</p>
    </div>
  </div>
</template>
