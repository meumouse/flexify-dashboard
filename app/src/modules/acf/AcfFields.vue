<script setup lang="ts">
import { computed, reactive } from 'vue';
import Accordion from '@/ui/Accordion.vue';
import Tabs from '@/ui/Tabs.vue';
import AcfFieldRun from './AcfFieldRun.vue';
import { lookupIn } from './conditionalLogic';
import { arrange, type AccordionBlock, type FieldsBlock } from './layout';
import type { AcfField, AcfValue, AcfValues } from './types';

/**
 * The fields of a field group of Advanced Custom Fields (or of a group field), as a form: runs of
 * fields, with the tabs and the accordions ACF's `tab` and `accordion` fields ask for.
 *
 * The form holds no request of its own. The screen it is in owns the values and decides when they
 * are validated and saved (`api.ts`), since each screen saves its object at a moment of its own.
 */

const model = defineModel<AcfValues>({ required: true });

const props = withDefaults(
	defineProps<{
		fields: AcfField[];
		/** Messages by field key, from the route that refused the values. */
		errors?: Record<string, string>;
		/** What a field outside this list holds, for conditional logic that looks outside it. */
		outer?: (key: string) => AcfValue | undefined;
	}>(),
	{ errors: () => ({}), outer: undefined },
);

const blocks = computed(() => arrange(props.fields));
const lookup = computed(() => lookupIn(model.value, props.outer));

/** The tab each set of tabs is on, and the accordions the user opened or closed, by field key. */
const activeTab = reactive<Record<number, string>>({});
const opened = reactive<Record<string, boolean>>({});

const isOpen = (block: AccordionBlock) => opened[block.field.key] ?? Boolean(Number(block.field.open));

/** How many refused values a run holds: a tab that is not showing says so beside its label. */
function errorsIn(runs: (FieldsBlock | AccordionBlock)[]): number {
	const count = (fields: AcfField[]): number => fields.reduce((sum, field) => sum + (props.errors[field.key] ? 1 : 0) + count(field.sub_fields ?? []), 0);

	return runs.reduce((sum, run) => sum + count(run.fields), 0);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-4" data-fd-component="acf-fields">
		<template v-for="(block, index) in blocks" :key="index">
			<AcfFieldRun v-if="block.kind === 'fields'" v-model="model" :fields="block.fields" :errors="errors" :lookup="lookup" />

			<Accordion v-else-if="block.kind === 'accordion'" :open="isOpen(block)" :title="block.field.label" @update:open="opened[block.field.key] = $event">
				<AcfFieldRun v-model="model" :fields="block.fields" :errors="errors" :lookup="lookup" />
			</Accordion>

			<Tabs
				v-else
				:model-value="activeTab[index] ?? block.tabs[0]?.field.key ?? ''"
				:tabs="block.tabs.map((tab) => ({ value: tab.field.key, label: tab.field.label, badge: errorsIn(tab.blocks) || undefined }))"
				@update:model-value="activeTab[index] = $event"
			>
				<template #default="{ active }">
					<template v-for="tab in block.tabs" :key="tab.field.key">
						<div v-if="tab.field.key === active" class="fd:flex fd:flex-col fd:gap-4">
							<template v-for="(run, position) in tab.blocks" :key="position">
								<AcfFieldRun v-if="run.kind === 'fields'" v-model="model" :fields="run.fields" :errors="errors" :lookup="lookup" />
								<Accordion v-else :open="isOpen(run)" :title="run.field.label" @update:open="opened[run.field.key] = $event">
									<AcfFieldRun v-model="model" :fields="run.fields" :errors="errors" :lookup="lookup" />
								</Accordion>
							</template>
						</div>
					</template>
				</template>
			</Tabs>
		</template>
	</div>
</template>
