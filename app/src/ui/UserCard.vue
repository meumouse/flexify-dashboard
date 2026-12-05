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
  <div v-if="stacked" class="fd:flex fd:min-w-0 fd:flex-col fd:items-center fd:gap-3 fd:text-center" data-fd-component="user-card">
    <div class="fd:relative">
      <Avatar :src="avatar" :name="name" :size="size || 104" class="fd:ring-4 fd:ring-(--fd-ui-card-bg)" />
      <slot name="avatar-actions" />
    </div>
    <div v-if="!avatarOnly" class="fd:w-full fd:min-w-0">
      <p class="fd:truncate fd:text-theme-md fd:font-semibold fd:text-ui-text">{{ name }}</p>
      <p v-if="email" class="fd:truncate fd:text-theme-sm fd:text-ui-muted">{{ email }}</p>
    </div>
  </div>
  <div v-else class="fd:flex fd:min-w-0 fd:items-center fd:gap-3" data-fd-component="user-card">
    <Avatar :src="avatar" :name="name" :size="size || (compact ? 32 : 44)" />
    <div v-if="!compact" class="fd:min-w-0">
      <p class="fd:truncate fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ name }}</p>
      <p v-if="email" class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ email }}</p>
    </div>
  </div>
</template>
