/**
 * Thin wrapper around the WordPress `wp.i18n` runtime (loaded as a script dependency), bound to the
 * plugin text domain: call sites pass the text only, never the domain.
 * Falls back to the untranslated text when the runtime is unavailable.
 *
 * The .pot extractor (languages/generate-pot-cli.js) reads these calls with literal strings; a call
 * without a domain belongs to the plugin's.
 */
export const textDomain = 'flexify-dashboard';

export function __(text: string): string {
  return window.wp?.i18n?.__(text, textDomain) ?? text;
}

export function _n(single: string, plural: string, number: number): string {
  return window.wp?.i18n?._n(single, plural, number, textDomain) ?? (number === 1 ? single : plural);
}

export function sprintf(format: string, ...args: unknown[]): string {
  const formatter = window.wp?.i18n?.sprintf;

  if (formatter) {
    return formatter(format, ...args);
  }

  let index = 0;

  return format.replace(/%(\d+\$)?[sd]/g, () => String(args[index++] ?? ''));
}
