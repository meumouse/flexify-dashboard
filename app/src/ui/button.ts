/**
 * Class maps of Button and IconButton. Every value reads a component token
 * (`--fd-ui-button-*`, see Appearance\Component_Schema), so the appearance settings restyle buttons by
 * changing variables only.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Shared by buttons and icon buttons; the corners are added apart (round icon buttons ignore the token). */
export const buttonBase =
  'fd:inline-flex fd:items-center fd:justify-center fd:gap-2 fd:whitespace-nowrap fd:select-none ' +
  'fd:[font-weight:var(--fd-ui-button-font-weight)] fd:[text-transform:var(--fd-ui-button-text-transform)] fd:leading-none ' +
  'fd:transition-[color,background-color,border-color,opacity,scale] fd:duration-(--fd-ui-duration) fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary ' +
  // Pressed state: touch screens have no hover, so a tap needs its own feedback.
  'fd:active:scale-[0.97] fd:disabled:active:scale-100 ' +
  'fd:disabled:opacity-50 fd:disabled:cursor-not-allowed fd:aria-busy:cursor-progress';

export const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'fd:bg-(--fd-ui-button-primary-bg) fd:text-(--fd-ui-button-primary-text) fd:hover:bg-(--fd-ui-button-primary-hover-bg)',
  secondary: 'fd:bg-(--fd-ui-button-secondary-bg) fd:text-(--fd-ui-button-secondary-text) fd:hover:bg-(--fd-ui-button-secondary-hover-bg)',
  outline:
    'fd:border fd:border-(--fd-ui-button-outline-border) fd:bg-transparent fd:text-(--fd-ui-button-outline-text) fd:hover:border-(--fd-ui-button-outline-hover-border) fd:hover:text-(--fd-ui-button-outline-hover-border)',
  ghost: 'fd:bg-transparent fd:text-(--fd-ui-button-ghost-text) fd:hover:bg-(--fd-ui-button-ghost-hover-bg)',
  danger: 'fd:bg-(--fd-ui-button-danger-bg) fd:text-(--fd-ui-button-danger-text) fd:hover:opacity-90',
};

export const buttonSizes: Record<ButtonSize, string> = {
  sm: 'fd:h-8 fd:px-3 fd:text-theme-sm',
  md: 'fd:h-10 fd:px-4 fd:text-theme-sm',
  lg: 'fd:h-12 fd:px-6 fd:text-theme-md',
};

export const iconButtonSizes: Record<ButtonSize, string> = {
  sm: 'fd:size-8',
  md: 'fd:size-11',
  lg: 'fd:size-12',
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', block = false): string {
  return `${buttonBase} fd:rounded-lg ${buttonVariants[variant]} ${buttonSizes[size]}${block ? ' fd:w-full' : ''}`;
}

/** `round`: a circle whatever the button corners (the top bar actions). */
export function iconButtonClasses(variant: ButtonVariant = 'ghost', size: ButtonSize = 'md', round = false): string {
  return `${buttonBase} ${round ? 'fd:rounded-full' : 'fd:rounded-lg'} ${buttonVariants[variant]} ${iconButtonSizes[size]} fd:p-0`;
}
