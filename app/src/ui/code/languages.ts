import type { Extension } from '@codemirror/state';

/**
 * The languages the code editor highlights. `plain` is the fallback: a file of any other kind is
 * still edited in the same editor, with the same theme, only without colours.
 */
export type CodeLanguage = 'php' | 'css' | 'javascript' | 'jsx' | 'typescript' | 'tsx' | 'vue' | 'html' | 'plain';

const BY_EXTENSION: Record<string, CodeLanguage> = {
  php: 'php',
  // What WordPress's own editors also treat as PHP.
  php3: 'php',
  php4: 'php',
  php5: 'php',
  php7: 'php',
  php8: 'php',
  phtml: 'php',
  inc: 'php',
  include: 'php',
  css: 'css',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  ts: 'typescript',
  tsx: 'tsx',
  vue: 'vue',
  html: 'html',
  htm: 'html',
  txt: 'plain',
};

/**
 * The language of a file, from its extension.
 *
 * @param filename Name or path of the file (`inc/setup.php`).
 * @returns The language, or `plain` when the extension is not one the editor knows.
 */
export function languageOf(filename: string): CodeLanguage {
  const name = filename.slice(filename.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');

  return dot < 0 ? 'plain' : (BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? 'plain');
}

/**
 * The CodeMirror extension of a language. Each grammar is a chunk of its own: a stylesheet does not
 * download the PHP parser.
 *
 * @returns The extension, or null for `plain`.
 */
export async function loadLanguage(language: CodeLanguage): Promise<Extension | null> {
  switch (language) {
    case 'php':
      // Its base language is HTML, so a template that mixes markup and `<?php` blocks is read whole.
      return (await import('@codemirror/lang-php')).php();
    case 'css':
      return (await import('@codemirror/lang-css')).css();
    case 'javascript':
    case 'jsx':
    case 'typescript':
    case 'tsx':
      return (await import('@codemirror/lang-javascript')).javascript({ jsx: language === 'jsx' || language === 'tsx', typescript: language === 'typescript' || language === 'tsx' });
    case 'vue':
      return (await import('@codemirror/lang-vue')).vue();
    case 'html':
      return (await import('@codemirror/lang-html')).html();
    default:
      return null;
  }
}
