import { inject, nextTick, type ComputedRef, type InjectionKey } from 'vue';

/**
 * Context FormField gives its control: ids for the label, hint and error, and the field state.
 */
export interface FieldContext {
  id: string;
  describedBy: ComputedRef<string | undefined>;
  invalid: ComputedRef<boolean>;
  required: ComputedRef<boolean>;
}

export const fieldKey: InjectionKey<FieldContext> = Symbol('fd-field');

export function useFieldContext(): FieldContext | null {
  return inject(fieldKey, null);
}

/**
 * After a failed submission, moves the focus to the first field marked invalid inside `root` once the
 * messages have rendered: the field's description (FormField's error) is read as it gets the focus,
 * so the messages themselves are not live regions.
 */
export async function focusFirstInvalid(root: HTMLElement | null | undefined): Promise<void> {
  await nextTick();

  const invalid = root?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)');

  // A group (radio group, star rating) is marked as a whole: its first control takes the focus, and
  // entering the group reads its description.
  const target = invalid?.matches(FOCUSABLE) ? invalid : invalid?.querySelector<HTMLElement>(FOCUSABLE);

  target?.focus();
}

const FOCUSABLE = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Enter pressed to pick a suggestion or a command. `false` while an IME composes text (Chinese,
 * Japanese, Korean keyboards): that Enter confirms the composition. Safari doesn't flag it with
 * `isComposing`, only with keyCode 229.
 */
export function isCommitEnter(event: KeyboardEvent): boolean {
  return event.key === 'Enter' && !event.isComposing && event.keyCode !== 229;
}

/** Shared look of text-like controls; every value reads an input token (`--fd-ui-input-*`). */
export const controlBase =
  'fd:block fd:w-full fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:text-(--fd-ui-input-text) ' +
  'fd:px-3 fd:text-theme-sm fd:transition-colors fd:duration-(--fd-ui-duration) fd:placeholder:text-(--fd-ui-input-placeholder) ' +
  'fd:focus:outline-none fd:focus:border-2 fd:focus:border-(--fd-ui-input-focus-border) fd:focus:shadow-none ' +
  'fd:disabled:cursor-not-allowed fd:disabled:opacity-60 fd:aria-invalid:border-ui-danger';

export const controlSizes = {
  sm: 'fd:h-8',
  md: 'fd:h-10',
  lg: 'fd:h-12',
} as const;

export type ControlSize = keyof typeof controlSizes;
