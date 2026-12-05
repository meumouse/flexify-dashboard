<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Progress from '@/ui/Progress.vue';
import { missingLabels, type Completion } from './profileFields';

/**
 * How complete a profile is: a ring with the percentage and, beside it, what is still missing. The
 * same drawing the customer sees in their account with Account Genius, over the same checks.
 */

const props = defineProps<{
	completion: Completion;
	/** The profile is the viewer's own: the text speaks to them. */
	self?: boolean;
}>();

const complete = computed(() => props.completion.percent >= 100);
const missing = computed(() => missingLabels(props.completion).join(', '));
const title = computed(() => {
	if (complete.value) {
		return __('Profile complete');
	}

	return props.self ? __('Complete your profile') : __('Profile incomplete');
});
</script>

<template>
	<div class="fd:flex fd:items-center fd:gap-3 fd:text-left" data-testid="profile-completion">
		<Progress variant="ring" :size="72" :value="completion.percent" :label="__('Profile completeness')" :tone="complete ? 'success' : 'primary'" />
		<div class="fd:min-w-0">
			<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ title }}</p>
			<p v-if="missing" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Missing: %s'), missing) }}</p>
		</div>
	</div>
</template>
