<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { bootJson } from '@/core/boot';
import { __ } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import { SeoFields } from '@/modules/seo/lazy';
import { useSeoSection } from '@/modules/seo/useSeoSection';
import { useExtensionFields } from '@/composables/useExtensionFields';
import ExtensionFields from '@/ui/ExtensionFields.vue';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import { parentChoices, type Term } from '@/shared/wp/termTree';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Textarea from '@/ui/Textarea.vue';
import { useTermMutations } from './api';
import { taxonomyScreen } from './screen';

/**
 * Adding a term, or changing one: name, slug, the term it sits under (in a taxonomy with levels) and
 * description. What the server refuses is said under the field it is about.
 */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
	/** The term being changed, or null for a new one. */
	term: Term | null;
	/** Every term, for the parent choices. Empty in a taxonomy without levels. */
	terms: Term[];
}>();

const screen = taxonomyScreen();
const { save } = useTermMutations();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;
// The fields Advanced Custom Fields adds to the terms of this taxonomy; asked while the dialog is open.
const acf = useAcfSection(() => (open.value ? { object: 'term', id: props.term?.id ?? 0, context: { taxonomy: screen.name } } : null));

// The fields other plugins describe for the terms of this taxonomy (`flexify-dashboard/fields/term`).
const extra = useExtensionFields(() => (open.value ? { scope: 'term', id: props.term?.id ?? 0, type: screen.name } : null));

const name = ref('');
const slug = ref('');
const parent = ref('0');
const description = ref('');

// What the site's SEO plugin stores for the term, when there is one; asked while the dialog is open.
// Its variables read the name and the description as the form holds them.
const seo = useSeoSection(
	() => (open.value ? { object: 'term', id: props.term?.id ?? 0, type: screen.name } : null),
	() => ({ title: name.value, content: description.value, slug: slug.value }),
);
const nameError = ref('');
const failure = ref('');

// The form starts over each time it opens, on the term it was opened for.
watch(
	() => [open.value, props.term?.id] as const,
	([isOpen]) => {
		if (!isOpen) {
			return;
		}

		name.value = props.term?.name ?? '';
		slug.value = props.term?.slug ?? '';
		parent.value = String(props.term?.parent ?? 0);
		description.value = props.term?.description ?? '';
		nameError.value = '';
		failure.value = '';
		acf.reset();
		extra.reset();
	},
	{ immediate: true },
);

const parents = computed(() => [{ value: '0', label: __('None') }, ...parentChoices(props.terms, props.term?.id ?? 0)]);
const title = computed(() => (props.term ? screen.labels.edit_item || __('Edit term') : screen.labels.add_new_item || __('Add term')));

async function submit(): Promise<void> {
	nameError.value = '';
	failure.value = '';

	try {
		// A custom field that is not valid stops here, before the term is saved without it.
		if (!(await acf.validate())) {
			return;
		}

		const term = await save.mutateAsync({ id: props.term?.id ?? 0, draft: { name: name.value.trim(), slug: slug.value.trim(), description: description.value, parent: Number(parent.value) || 0 } });

		if ((await acf.save(term.id)) && (await extra.save(term.id)) && (await seo.save(term.id))) {
			open.value = false;
		}
	} catch (error) {
		const field = error instanceof ApiError ? error.fields.name : undefined;

		// `wp/v2` names no field; a term that already exists is about the name either way.
		if (field || (error instanceof ApiError && error.code === 'term_exists')) {
			nameError.value = field || errorMessage(error);
		} else {
			failure.value = errorMessage(error);
		}
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="title">
		<form id="fd-term-form" class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="name.trim() && submit()">
			<Notice v-if="failure" tone="error">{{ failure }}</Notice>

			<FormField :label="__('Name')" :hint="__('The name is how it appears on your site.')" :error="nameError" required>
				<Input v-model="name" autofocus />
			</FormField>
			<FormField :label="__('Slug')" :hint="__('The part of the address that names it. Left empty, it is made from the name.')">
				<Input v-model="slug" :spellcheck="false" autocapitalize="none" />
			</FormField>
			<FormField v-if="screen.hierarchical" :label="screen.labels.parent_item || __('Parent')">
				<Select v-model="parent" :options="parents" />
			</FormField>
			<FormField :label="__('Description')" :hint="__('Not shown by default; some themes show it.')">
				<Textarea v-model="description" :rows="4" />
			</FormField>

			<ExtensionFields v-model="extra.draft.value" :groups="extra.groups.value" :classic-url="classicUrl" />

			<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" :classic-url="classicUrl" />

			<SeoFields v-if="seo.state.value !== 'none'" :seo="seo" :heading="__('Search engines')" :classic-url="classicUrl" data-testid="term-seo" />
		</form>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-term-form" :loading="save.isLoading.value || acf.busy.value || extra.busy.value || seo.busy.value" :disabled="!name.trim()">{{ term ? __('Save changes') : __('Add') }}</Button>
		</template>
	</Modal>
</template>
