<script setup lang="ts">
import { __, sprintf } from '@/core/i18n';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import AcfFields from './AcfFields.vue';
import type { AcfGroup, AcfValues } from './types';

/**
 * The field groups of an object inside the form that edits it: each group under its title, and a
 * notice naming the fields the panel does not draw. The values and the messages are the form's
 * (`useAcfSection`), which decides when they are validated and saved.
 */

const draft = defineModel<AcfValues>({ required: true });

withDefaults(
	defineProps<{
		groups: AcfGroup[];
		/** Messages by field key. */
		errors?: Record<string, string>;
		/** Labels of the fields the panel does not draw. */
		undrawn?: string[];
		/** Address of the native screen, where those fields are edited. */
		classicUrl?: string;
		/** A group's title is a heading of the form; `false` where the group is the whole form. */
		titles?: boolean;
	}>(),
	{ errors: () => ({}), undrawn: () => [], classicUrl: '', titles: true },
);
</script>

<template>
	<section v-for="group in groups" :key="group.key" class="fd:flex fd:flex-col fd:gap-4" data-fd-component="acf-group" :data-acf-group="group.key">
		<div v-if="titles" class="fd:border-t fd:border-ui-border fd:pt-4">
			<h3 class="fd:text-theme-md fd:font-semibold fd:text-ui-text">{{ group.title }}</h3>
			<p v-if="group.description" class="fd:text-theme-sm fd:text-ui-muted">{{ group.description }}</p>
		</div>
		<AcfFields v-model="draft" :fields="group.fields" :errors="errors" />
	</section>

	<Notice v-if="undrawn.length" tone="info" :title="__('Edited on the classic screen')" data-testid="acf-undrawn">
		{{ sprintf(/* translators: %s: list of field names */ __('These custom fields are not drawn here yet: %s.'), undrawn.join(', ')) }}
		<Link v-if="classicUrl" :href="classicUrl">{{ __('Open the classic screen') }}</Link>
	</Notice>
</template>
