<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Iti } from 'intl-tel-input';
import type { Iso2 } from 'intl-tel-input/data';
import { __, sprintf } from '@/core/i18n';
import Icon from '@/ui/icons/Icon.vue';
import { controlBase, controlSizes, useFieldContext, type ControlSize } from './form';

/**
 * International phone number on intl-tel-input (the library Joinotify uses): country picker with
 * flags and search, dial code beside the number, formatting as you type and validation with Google's
 * libphonenumber. The model is the number in E.164 form (`+5511961234567`), empty while no digit is
 * typed.
 *
 * The library, its stylesheet (flags included) and the validation data load on demand, outside the
 * bundle of the screen that uses the field. Its stylesheet is not in a cascade layer, so it wins
 * over the kit's reset without help; the field itself still reads the input tokens. The flag's
 * size is set in `ui/styles/components.css`, which every screen loads: a `<style>` here would be
 * built into a stylesheet of its own that no page enqueues.
 */
const model = defineModel<string>({ default: '' });
/** Whether the number is valid — a mobile one unless `mobile-only` is off; null while unknown. */
const valid = defineModel<boolean | null>('valid', { default: null });

const props = withDefaults(
  defineProps<{
    /** Country shown first (ISO code); the site's country usually. */
    defaultCountry?: string;
    size?: ControlSize;
    disabled?: boolean;
    autocomplete?: string;
    /** Id override when used outside FormField. */
    id?: string;
    /** Stable field name, so the browser offers its saved number. */
    name?: string;
    /** Only mobile numbers are valid (WhatsApp); off, any valid number (landlines too). */
    mobileOnly?: boolean;
    /** Accessible name when there is no visible label (FormField). */
    ariaLabel?: string;
  }>(),
  { defaultCountry: '', size: 'md', disabled: false, autocomplete: 'tel', id: undefined, name: 'tel', mobileOnly: true, ariaLabel: undefined },
);

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
const input = ref<HTMLInputElement | null>(null);
const ready = ref(false);

let iti: Iti | null = null;
let destroyed = false;

/** Library strings and country names in the page language (others fall back to English). */
const translations = {
  pt: () => import('intl-tel-input/i18n/pt'),
  es: () => import('intl-tel-input/i18n/es'),
} as const;

/**
 * Accessible name of the country button, which shows only the dial code. The library's own puts the
 * code in brackets ("selected Brazil (+55)"), or leaves it out in some languages, and a name that
 * does not carry the visible text fails WCAG 2.5.3 (label in name).
 */
/* translators: 1: country name, 2: dial code, e.g. +55 */
const countryButtonLabel = sprintf(__('%1$s %2$s, change country'), '${countryName}', '${dialCode}');

/** The field's look without its horizontal padding: intl-tel-input sets the left one for the dial code. */
const inputClasses = computed(() => [controlBase.replace('fd:px-3', 'fd:pr-10'), controlSizes[props.size]]);

/** The library's colours from the input tokens. */
const tokens = {
  '--iti-border-color': 'var(--fd-ui-input-border)',
  '--iti-dropdown-bg': 'var(--fd-ui-input-bg)',
  '--iti-hover-color': 'color-mix(in srgb, var(--fd-ui-input-text) 8%, transparent)',
  '--iti-dialcode-color': 'var(--fd-ui-input-placeholder)',
  '--iti-arrow-color': 'var(--fd-ui-input-placeholder)',
  '--iti-search-icon-color': 'var(--fd-ui-input-placeholder)',
  '--iti-spacer-horizontal': '12px',
  color: 'var(--fd-ui-input-text)',
};

/** E.164 of what is typed: the library's answer once its data is in, digits with the dial code before. */
function current(): string {
  if (!iti || !input.value) {
    return '';
  }

  const digits = input.value.value.replace(/\D+/g, '');

  if (digits === '') {
    return '';
  }

  const number = iti.getNumber();

  return number !== '' ? number : `+${iti.getSelectedCountryData().dialCode ?? ''}${digits.replace(/^0+/, '')}`;
}

function sync(): void {
  if (!iti) {
    return;
  }

  const number = current();

  model.value = number;
  valid.value = number === '' ? null : iti.isValidNumber();
}

onMounted(async () => {
  const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
  const [{ default: intlTelInput }, i18n] = await Promise.all([
    import('intl-tel-input'),
    (lang in translations ? translations[lang as keyof typeof translations]() : Promise.resolve(null)).then((module) => module?.default).catch(() => undefined),
    import('intl-tel-input/build/css/intlTelInput.css'),
  ]);

  if (destroyed || !input.value) {
    return;
  }

  const instance = intlTelInput(input.value, {
    initialCountry: (props.defaultCountry || 'us').toLowerCase() as Iso2,
    separateDialCode: true,
    countrySearch: true,
    formatAsYouType: true,
    strictMode: true,
    useFullscreenPopup: false,
    fixDropdownWidth: true,
    autoPlaceholder: 'aggressive',
    validationNumberTypes: props.mobileOnly ? ['MOBILE'] : null,
    containerClass: 'fd:w-full',
    i18n: { ...(i18n ?? {}), selectedCountryAriaLabel: countryButtonLabel },
    loadUtils: () => import('intl-tel-input/utils'),
  });

  iti = instance;

  if (model.value !== '') {
    instance.setNumber(model.value);
  }

  input.value.addEventListener('countrychange', sync);
  ready.value = true;

  // Validation data arrives later: answer again with it.
  await instance.promise.catch(() => undefined);
  sync();
});

// A number set from outside (reset, prefill) shows in the field.
watch(model, (value) => {
  if (iti && value !== current()) {
    iti.setNumber(value);
    sync();
  }
});

watch(
  () => props.disabled,
  (value) => {
    if (input.value) {
      input.value.disabled = value;
    }
  },
);

onBeforeUnmount(() => {
  destroyed = true;
  input.value?.removeEventListener('countrychange', sync);
  iti?.destroy();
  iti = null;
});
</script>

<template>
  <div class="fd:relative fd:w-full" :style="tokens" data-fd-component="input" data-fd-variant="phone" :data-fd-ready="ready || undefined">
    <input
      :id="inputId"
      ref="input"
      type="tel"
      inputmode="tel"
      :autocomplete="autocomplete"
      :name="name"
      :disabled="disabled"
      :required="field?.required.value || undefined"
      :aria-invalid="field?.invalid.value || undefined"
      :aria-describedby="field?.describedBy.value"
      :aria-label="ariaLabel"
      :class="inputClasses"
      @input="sync"
    />
    <Icon icon="phone" :size="18" class="fd:pointer-events-none fd:absolute fd:right-3 fd:top-1/2 fd:z-[2] fd:-translate-y-1/2 fd:text-ui-muted" />
  </div>
</template>
