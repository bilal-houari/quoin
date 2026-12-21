import { expect, test } from 'bun:test';
import { EditorSelection, EditorState, type StateCommand } from '@codemirror/state';
import { insertCodeBlock, insertLink, insertTable, setHeading, toggleBold, toggleInlineCode, toggleList, toggleTaskList } from './formatting';
import { markdownSource } from './markdown';

function document(text: string, from: number, to = from) {
  return EditorState.create({
    doc: text,
    selection: EditorSelection.range(from, to),
    extensions: [markdownSource],
  });
}

function edit(state: EditorState, command: StateCommand) {
  command({ state, dispatch: (transaction) => { state = transaction.state; } });
  return state;
}

function selection(state: EditorState) {
  const { from, to } = state.selection.main;
  return state.sliceDoc(from, to);
}

test('bold toggles around selected text without consuming surrounding whitespace', () => {
  const original = 'A word next';
  const formatted = edit(document(original, 1, 7), toggleBold);
  expect(formatted.doc.toString()).toBe('A **word** next');
  expect(selection(formatted)).toBe('word');
  const unformatted = edit(formatted, toggleBold);
  expect(unformatted.doc.toString()).toBe(original);
  expect(selection(unformatted)).toBe('word');
});

test('links select the address when the label already exists', () => {
  const state = edit(document('Read the guide.', 9, 14), insertLink);
  expect(state.doc.toString()).toBe('Read the [guide](https://example.com).');
  expect(selection(state)).toBe('https://example.com');
});

test('heading changes replace ATX markers and remove the Setext underline', () => {
  expect(edit(document('## Heading\n\nNext', 5), setHeading(1)).doc.toString()).toBe('# Heading\n\nNext');
  expect(edit(document('Heading\n-------\n\nNext', 2), setHeading(3)).doc.toString()).toBe('### Heading\n\nNext');
  expect(edit(document('Heading\n=======\n\nNext', 9), setHeading(0)).doc.toString()).toBe('Heading\n\nNext');
  expect(edit(document('### Heading ###', 8), setHeading(0)).doc.toString()).toBe('Heading');
});

test('formatting one list keeps unrelated rows and checked tasks intact', () => {
  const state = edit(document('- [x] finished\nnext\nKeep', 0, 20), toggleTaskList);
  expect(state.doc.toString()).toBe('- [x] finished\n- [ ] next\nKeep');
  expect(edit(document('  - one\n  - two', 0, 15), toggleList).doc.toString()).toBe('  one\n  two');
});

test('code delimiters do not break when the selection contains backticks', () => {
  expect(edit(document('`value`', 0, 7), toggleInlineCode).doc.toString()).toBe('value');
  const state = edit(document('Use `value`', 0, 11), toggleInlineCode);
  expect(state.doc.toString()).toBe('`` Use `value` ``');
  expect(edit(state, toggleInlineCode).doc.toString()).toBe('Use `value`');
  expect(edit(document('```\nvalue\n```', 0, 13), insertCodeBlock).doc.toString()).toBe('````\n```\nvalue\n```\n````');
});

test('a table inserts below the current line and selects its first header', () => {
  const state = edit(document('Paragraph\nNext', 4), insertTable);
  expect(state.doc.toString()).toBe('Paragraph\n\n| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |\n\nNext');
  expect(selection(state)).toBe('Column 1');
});

test('document syntax separates YAML metadata from Markdown headings', () => {
  const text = '---\ntitle: Draft\nlang: en\n---\n\n# Real heading\n\n- [x] Done\n';
  const headings: string[] = [];
  markdownSource.language.parser.parse(text).iterate({
    enter(node) {
      if (node.name.includes('Heading')) headings.push(text.slice(node.from, node.to));
    },
  });
  expect(headings).toEqual(['# Real heading']);
});
