<script setup lang="ts">
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { isFieldVisible, type SettingsGroup, type SettingsValues } from '@/shared/settings/schema';
import { groupShowsFor, type PanelValues, type ProductDataPanel, type ProductDataPanelGroup } from '@/shared/woo/productPanels';
import Card from '@/ui/Card.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';

/**
 * The product data tabs of extensions, one card each: the extension's notices, then its groups of
 * fields, drawn by the same schema form as the store settings.
 */

const props = defineProps<{
	/** The panels that apply to the product's type. */
	panels: ProductDataPanel[];
	/** The product's type: a panel may keep a group to some of the types it shows for. */
	type: string;
	/** Where the fields the editor cannot draw are edited. */
	classicUrl: string;
}>();

/** Values of every panel, by panel and field. */
const values = defineModel<PanelValues>({ required: true });

/**
 * The groups of a panel that apply to the product's type, with the fields the current values show; a
 * group left empty is not drawn.
 */
function visibleGroups(groups: ProductDataPanelGroup[], panelValues: SettingsValues = {}): SettingsGroup[] {
	return groups
		.filter((group) => groupShowsFor(group, props.type))
		.map((group) => ({ ...group, fields: group.fields.filter((field) => isFieldVisible(field, panelValues)) }))
		.filter((group) => group.fields.length > 0);
}

function update(panel: string, field: string, value: unknown): void {
	values.value = { ...values.value, [panel]: { ...values.value[panel], [field]: value } };
}
</script>

<template>
	<Card v-for="panel in panels" :key="panel.id" :title="panel.title" :data-product-panel="panel.id">
		<div class="fd:flex fd:flex-col fd:gap-5 fd:@container">
			<Notice v-for="(notice, index) in panel.notices" :key="index" :tone="notice.tone">
				{{ notice.message }}
				<Link v-if="notice.link" :href="notice.link.url" :target="notice.link.new_tab ? '_blank' : undefined">{{ notice.link.label }}</Link>
			</Notice>
			<div class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border">
				<div v-for="group in visibleGroups(panel.groups, values[panel.id])" :key="group.id" class="fd:flex fd:flex-col fd:gap-5 fd:py-5 fd:first:pt-0 fd:last:pb-0">
					<h4 v-if="group.title" class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ group.title }}</h4>
					<p v-if="group.description" class="fd:-mt-3 fd:text-theme-xs fd:text-ui-muted">{{ group.description }}</p>
					<div class="fd:grid fd:gap-5" :class="panel.columns === 2 && 'fd:@xl:grid-cols-2'" data-testid="product-panel-fields">
						<SettingsField
							v-for="field in group.fields"
							:key="field.id"
							:model-value="values[panel.id]?.[field.id]"
							:field="field"
							:classic-url="classicUrl"
							@update:model-value="update(panel.id, field.id, $event)"
						/>
					</div>
				</div>
			</div>
		</div>
	</Card>
</template>
