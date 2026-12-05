<script setup lang="ts">
import SchemaView from '../SchemaView.vue';
import TaxClasses from './TaxClasses.vue';

/** Tax options from WooCommerce's schema, with the tax classes, which it keeps apart, beneath. */
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<SchemaView />
		<TaxClasses />
	</div>
</template>
