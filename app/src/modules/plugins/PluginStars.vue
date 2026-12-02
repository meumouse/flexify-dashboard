<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Icon from '@/ui/icons/Icon.vue';
import { starsOf } from './plugins';

/** A directory rating as five stars; read as "4 out of 5". */
const props = defineProps<{ rating?: number | null }>();

const stars = computed(() => starsOf(props.rating));
</script>

<template>
	<span class="flex items-center gap-0.5" role="img" :aria-label="sprintf(__('%s out of 5'), String(stars))">
		<Icon v-for="index in 5" :key="index" icon="star" :size="16" :class="index <= stars ? 'text-ui-warning' : 'text-ui-border'" />
	</span>
</template>
