import { describe, expect, it } from 'vitest';
import { languageOf } from './languages';

describe('languageOf', () => {
  it('reads the language from the extension, whatever the folder or the case', () => {
    expect(languageOf('functions.php')).toBe('php');
    expect(languageOf('assets/css/editor-style.css')).toBe('css');
    expect(languageOf('assets/js/app.min.js')).toBe('javascript');
    expect(languageOf('src/Card.jsx')).toBe('jsx');
    expect(languageOf('src/Card.tsx')).toBe('tsx');
    expect(languageOf('src/App.vue')).toBe('vue');
    expect(languageOf('templates/INDEX.HTML')).toBe('html');
  });

  it('falls back to plain text for a text file and for what it does not know', () => {
    expect(languageOf('readme.txt')).toBe('plain');
    expect(languageOf('languages/theme.pot')).toBe('plain');
    expect(languageOf('LICENSE')).toBe('plain');
    expect(languageOf('folder.with.dots/LICENSE')).toBe('plain');
    expect(languageOf('')).toBe('plain');
  });
});
