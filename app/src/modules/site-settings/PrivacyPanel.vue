<script setup lang="ts">
import { computed } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { safeHtml } from '@/core/html';
import { __ } from '@/core/i18n';
import Accordion from '@/ui/Accordion.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import { useSiteSettings } from './store';

/**
 * What the privacy screen has besides its one field: the links to the chosen page, creating a page
 * from WordPress's template, and the policy texts WordPress and the plugins suggest.
 */

const settings = useSiteSettings();
const toasts = useToasts();
const confirm = useConfirm();

const page = computed(() => settings.boot.privacy_page ?? null);
const guide = computed(() => settings.boot.privacy_guide ?? []);

async function create(): Promise<void> {
	if (settings.dirty && !(await confirm({ title: __('Create the page now?'), message: __('The changes made here and not saved yet will be lost.'), confirmLabel: __('Create page') }))) {
		return;
	}

	try {
		await settings.createPrivacyPage();
		toasts.success(__('Privacy policy page created as a draft'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<Card :title="page ? page.title : __('No privacy policy page yet')" data-testid="privacy-page">
		<div class="fd:flex fd:flex-col fd:gap-4">
			<p v-if="page" class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:text-theme-sm fd:text-ui-muted">
				<Badge v-if="page.status !== 'publish'" tone="warning">{{ __('Not published') }}</Badge>
				{{ page.status === 'publish' ? __('This page is public and linked from the login screen.') : __('Visitors cannot see this page until it is published.') }}
			</p>
			<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('Choose a page above, or start from the template WordPress writes for you.') }}</p>

			<div class="fd:flex fd:flex-wrap fd:gap-3">
				<Button v-if="page?.edit_url" variant="outline" icon="edit" :href="page.edit_url">{{ __('Edit page') }}</Button>
				<Button v-if="page?.view_url" variant="outline" icon="arrow-up-right" :href="page.view_url">{{ page.status === 'publish' ? __('View page') : __('Preview page') }}</Button>
				<Button variant="outline" icon="plus" :loading="settings.saving" @click="create">{{ __('Create a new page') }}</Button>
			</div>
		</div>
	</Card>

	<Card v-if="guide.length" :title="__('Policy guide')" :description="__('Texts WordPress and your plugins suggest for the policy. Read them, adapt them, and paste what applies into the page.')" data-testid="privacy-guide">
		<Accordion v-for="(section, index) in guide" :key="index" :title="section.source || __('WordPress')">
			<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
			<div class="fd:text-theme-sm fd:text-ui-text fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_li]:ms-5 fd:[&_li]:list-disc fd:[&_p]:mb-3" v-html="safeHtml(section.content)" />
		</Accordion>
	</Card>
</template>
