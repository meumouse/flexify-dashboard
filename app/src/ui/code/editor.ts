import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { languageOf, loadLanguage } from './languages';

/**
 * CodeMirror, set up for the kit. This module is the heavy one: `CodeEditor.vue` reaches it by
 * `import()`, so the library is outside the first load of the screen that uses the editor.
 */

/** What `createCodeEditor` needs to draw an editor. */
export interface CodeEditorOptions {
  /** The text the editor opens with. */
  value: string;
  /** Name of the file being edited; its extension picks the language. */
  filename: string;
  /** Shown, and not editable. */
  disabled: boolean;
  /** Height the editor opens with (any CSS length); the person can drag it taller or shorter. */
  height: string;
  /** Attributes of the writing area: its accessible name and description. */
  attributes: Record<string, string>;
  /** Called with the whole text after every change made in the editor. */
  onChange: (value: string) => void;
}

/** The editor on screen, as the component drives it. */
export interface CodeEditorHandle {
  /** Replaces the text when it differs from what is shown; the change can be undone. */
  setValue: (value: string) => void;
  /** Highlights as the language of this file name. */
  setFilename: (filename: string) => void;
  setDisabled: (disabled: boolean) => void;
  destroy: () => void;
}

const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

/*
 * The editor is dark in both schemes of the panel, as a code editor is expected to be, so its colours
 * are its own and not the field tokens (which turn light with the panel). Only the focus ring reads a
 * token: it is the accent colour. Every text colour passes AA (4.5:1) on SURFACE; the e2e runs axe
 * over the editor.
 */
const SURFACE = '#101828';
const GUTTER = '#0c111d';
const BORDER = '#344054';
const TEXT = '#e4e7ec';
const MUTED = '#98a2b3';

const SYNTAX = {
  '--fd-code-keyword': '#ff7b72',
  '--fd-code-string': '#a5d6ff',
  '--fd-code-comment': '#9da7b3',
  '--fd-code-number': '#79c0ff',
  '--fd-code-function': '#d2a8ff',
  '--fd-code-tag': '#7ee787',
  '--fd-code-variable': '#ffa657',
};

function theme(height: string) {
  return EditorView.theme(
    {
      '&': {
        ...SYNTAX,
        color: TEXT,
        backgroundColor: SURFACE,
        border: `1px solid ${BORDER}`,
        borderRadius: '0.5rem',
        // `resize` needs a box that clips; the text scrolls in `.cm-scroller`, inside it.
        overflow: 'hidden',
        resize: 'vertical',
        height,
        minHeight: '12rem',
        fontSize: 'var(--fd-text-xs)',
      },
      '&.cm-focused': { outline: '1px solid var(--fd-ui-input-focus-border)', borderColor: 'var(--fd-ui-input-focus-border)' },
      '.cm-scroller': { lineHeight: '1.6', overflow: 'auto' },
      // On every element, not inherited: the panel sets its own font on everything inside a screen.
      '.cm-scroller, .cm-scroller *': { fontFamily: MONO },
      '.cm-content': { caretColor: TEXT },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: TEXT },
      '.cm-gutters': { backgroundColor: GUTTER, color: MUTED, borderRight: `1px solid ${BORDER}` },
      '.cm-activeLine': { backgroundColor: 'rgb(255 255 255 / 0.04)' },
      '.cm-activeLineGutter': { backgroundColor: 'rgb(255 255 255 / 0.08)', color: TEXT },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: 'rgb(121 192 255 / 0.3)',
      },
      '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'rgb(121 192 255 / 0.25)', outline: 'none' },
      '.cm-foldPlaceholder': { backgroundColor: GUTTER, border: `1px solid ${BORDER}`, color: TEXT },
      '.cm-panels, .cm-tooltip': { backgroundColor: GUTTER, color: TEXT, border: `1px solid ${BORDER}` },
      '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: '#1d4ed8', color: '#ffffff' },
      '.cm-textfield, .cm-button': { backgroundColor: SURFACE, backgroundImage: 'none', color: TEXT, border: `1px solid ${BORDER}`, borderRadius: '0.5rem' },
    },
    // Tells CodeMirror's own defaults (search matches, tooltips) to use their dark variants.
    { dark: true },
  );
}

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.modifier, tags.processingInstruction], color: 'var(--fd-code-keyword)' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp, tags.attributeValue], color: 'var(--fd-code-string)' },
  { tag: [tags.comment, tags.meta], color: 'var(--fd-code-comment)', fontStyle: 'italic' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom, tags.unit, tags.color, tags.constant(tags.name), tags.typeName, tags.className], color: 'var(--fd-code-number)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.function(tags.variableName)), tags.attributeName], color: 'var(--fd-code-function)' },
  { tag: [tags.tagName, tags.angleBracket], color: 'var(--fd-code-tag)' },
  { tag: [tags.propertyName, tags.special(tags.variableName), tags.labelName], color: 'var(--fd-code-variable)' },
  { tag: tags.heading, fontWeight: '600' },
  { tag: tags.link, textDecoration: 'underline' },
  { tag: tags.invalid, color: 'var(--fd-code-keyword)' },
]);

/**
 * Draws a code editor inside `parent`.
 *
 * @returns The handle the component keeps to follow its props and to tear the editor down.
 */
export function createCodeEditor(parent: HTMLElement, options: CodeEditorOptions): CodeEditorHandle {
  const language = new Compartment();
  const editable = new Compartment();
  const access = (disabled: boolean) => [EditorState.readOnly.of(disabled), EditorView.editable.of(!disabled)];

  let filename = '';
  let destroyed = false;

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: options.value,
      extensions: [
        basicSetup,
        // Tab indents, as in any code editor; Esc and then Tab leaves the field (the component says so).
        keymap.of([indentWithTab]),
        // WordPress code is indented with tabs.
        indentUnit.of('\t'),
        EditorState.tabSize.of(4),
        theme(options.height),
        syntaxHighlighting(highlight),
        language.of([]),
        editable.of(access(options.disabled)),
        // The writing area is in the tab order already; said out loud, a long file's scroll region is one
        // that checkers (axe) can see is reachable by keyboard.
        EditorView.contentAttributes.of({ ...options.attributes, tabindex: '0' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            options.onChange(update.state.doc.toString());
          }
        }),
      ],
    }),
  });

  function setFilename(name: string): void {
    filename = name;

    void loadLanguage(languageOf(name))
      // A grammar that fails to download leaves the file as plain text, which is still editable.
      .catch(() => null)
      .then((extension) => {
        // A slower download of the file opened before must not repaint this one.
        if (!destroyed && filename === name) {
          view.dispatch({ effects: language.reconfigure(extension ?? []) });
        }
      });
  }

  setFilename(options.filename);

  return {
    setValue(value) {
      if (value !== view.state.doc.toString()) {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
      }
    },
    setFilename,
    setDisabled(disabled) {
      view.dispatch({ effects: editable.reconfigure(access(disabled)) });
    },
    destroy() {
      destroyed = true;
      view.destroy();
    },
  };
}
