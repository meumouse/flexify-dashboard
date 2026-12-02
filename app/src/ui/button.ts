/**
 * Class maps of Button and IconButton. Every value reads a component token
 * (`--fd-ui-button-*`, see Appearance\Component_Schema), so the appearance settings restyle buttons by
 * changing variables only.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Shared by buttons and icon buttons; the corners are added apart (round icon buttons ignore the token). */
export const buttonBase =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap select-none ' +
  '[font-weight:var(--fd-ui-button-font-weight)] [text-transform:var(--fd-ui-button-text-transform)] leading-none ' +
  'transition-[color,background-color,border-color,opacity,scale] duration-(--fd-ui-duration) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary ' +
  // Pressed state: touch screens have no hover, so a tap needs its own feedback.
  'active:scale-[0.97] disabled:active:scale-100 ' +
  'disabled:opacity-50 disabled:cursor-not-allowed aria-busy:cursor-progress';

export const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-(--fd-ui-button-primary-bg) text-(--fd-ui-button-primary-text) hover:bg-(--fd-ui-button-primary-hover-bg)',
  secondary: 'bg-(--fd-ui-button-secondary-bg) text-(--fd-ui-button-secondary-text) hover:bg-(--fd-ui-button-secondary-hover-bg)',
  outline:
    'border border-(--fd-ui-button-outline-border) bg-transparent text-(--fd-ui-button-outline-text) hover:border-(--fd-ui-button-outline-hover-border) hover:text-(--fd-ui-button-outline-hover-border)',
  ghost: 'bg-transparent text-(--fd-ui-button-ghost-text) hover:bg-(--fd-ui-button-ghost-hover-bg)',
  danger: 'bg-(--fd-ui-button-danger-bg) text-(--fd-ui-button-danger-text) hover:opacity-90',
};

export const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-theme-sm',
  md: 'h-10 px-4 text-theme-sm',
  lg: 'h-12 px-6 text-theme-md',
};

export const iconButtonSizes: Record<ButtonSize, string> = {
  sm: 'size-8',
  md: 'size-11',
  lg: 'size-12',
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', block = false): string {
  return `${buttonBase} rounded-lg ${buttonVariants[variant]} ${buttonSizes[size]}${block ? ' w-full' : ''}`;
}

/** `round`: a circle whatever the button corners (the top bar actions). */
export function iconButtonClasses(variant: ButtonVariant = 'ghost', size: ButtonSize = 'md', round = false): string {
  return `${buttonBase} ${round ? 'rounded-full' : 'rounded-lg'} ${buttonVariants[variant]} ${iconButtonSizes[size]} p-0`;
}
