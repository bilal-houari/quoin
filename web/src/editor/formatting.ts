import { isolateHistory } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import { EditorSelection, type ChangeSpec, type EditorState, type StateCommand, type Transaction } from '@codemirror/state';

function surrounding(state: EditorState, position: number, name: string) {
  let node = syntaxTree(state).resolveInner(position, 1);
  while (node.name !== name && node.parent) node = node.parent;
  return node.name === name ? node : null;
}

function longestBacktickRun(text: string) {
  let longest = 0;
  for (const [run] of text.matchAll(/`+/g)) longest = Math.max(longest, run.length);
  return longest;
}

function inline(kind: 'StrongEmphasis' | 'Emphasis' | 'InlineCode', marker: string, placeholder: string): StateCommand {
  return ({ state, dispatch }) => {
    const changes = state.changeByRange((range) => {
      const node = state.selection.ranges.length === 1 ? surrounding(state, range.from, kind) : null;
      const open = node?.firstChild;
      const close = node?.lastChild;
      const selectsMarkup = !range.empty && range.from === node?.from && range.to === node?.to;
      if (open && close && open.to <= close.from && (selectsMarkup || (range.from >= open.to && range.to <= close.from))) {
        const code = kind === 'InlineCode' ? state.sliceDoc(open.to, close.from) : '';
        const padding = code.startsWith(' ') && code.endsWith(' ') && code.trim() ? 1 : 0;
        const cuts = state.changes([{ from: open.from, to: open.to + padding }, { from: close.from - padding, to: close.to }]);
        return { changes: cuts, range: range.map(cuts) };
      }

      const selected = state.sliceDoc(range.from, range.to);
      const content = range.empty ? placeholder : selected.trim();
      if (!content) return { range };
      const leading = selected.length - selected.trimStart().length;
      const from = range.from + leading;
      const to = from + (range.empty ? 0 : content.length);
      const delimiter = kind === 'InlineCode' ? '`'.repeat(longestBacktickRun(content) + 1) : marker;
      const padding = kind === 'InlineCode' && (content.startsWith('`') || content.endsWith('`')) ? ' ' : '';
      const insert = `${delimiter}${padding}${content}${padding}${delimiter}`;
      const start = from + delimiter.length + padding.length;
      const end = start + content.length;
      return {
        changes: { from, to, insert },
        range: range.anchor <= range.head ? EditorSelection.range(start, end) : EditorSelection.range(end, start),
      };
    });
    dispatch(state.update({ ...changes, userEvent: 'input.format', annotations: isolateHistory.of('full') }));
    return true;
  };
}

export const toggleBold = inline('StrongEmphasis', '**', 'bold text');
export const toggleItalic = inline('Emphasis', '*', 'italic text');
export const toggleInlineCode = inline('InlineCode', '`', 'code');

export const insertLink: StateCommand = ({ state, dispatch }) => {
  const changes = state.changeByRange((range) => {
    const label = state.sliceDoc(range.from, range.to) || 'link text';
    const address = 'https://example.com';
    const insert = `[${label}](${address})`;
    const start = range.empty ? range.from + 1 : range.from + label.length + 3;
    const end = start + (range.empty ? label.length : address.length);
    return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.range(start, end) };
  });
  dispatch(state.update({ ...changes, userEvent: 'input.format', annotations: isolateHistory.of('full') }));
  return true;
};

function selectedLines(state: EditorState) {
  const numbers = new Set<number>();
  for (const { from, to } of state.selection.ranges) {
    const start = state.doc.lineAt(from).number;
    const end = state.doc.lineAt(Math.max(from, to - 1)).number;
    for (let number = start; number <= end; number++) numbers.add(number);
  }
  return [...numbers].map((number) => state.doc.line(number));
}

function changePrefixes(state: EditorState, dispatch: (transaction: Transaction) => void, specs: ChangeSpec[]) {
  if (specs.length) {
    const changes = state.changes(specs);
    dispatch(state.update({ changes, selection: state.selection.map(changes, 1), userEvent: 'input.format', annotations: isolateHistory.of('full') }));
  }
  return true;
}

export function setHeading(level: number): StateCommand {
  return ({ state, dispatch }) => {
    const lines = selectedLines(state);
    const changes: ChangeSpec[] = [];
    const visited = new Set<number>();
    for (const line of lines) {
      const setext = surrounding(state, line.from, 'SetextHeading1') ?? surrounding(state, line.from, 'SetextHeading2');
      const start = setext ? state.doc.lineAt(setext.from) : line;
      if (visited.has(start.from)) continue;
      visited.add(start.from);

      const match = /^( {0,3})(?![ \t])(#{1,6}(?:[ \t]+|$))?/.exec(start.text);
      if (!match) continue;
      if (!start.text.trim() && lines.length > 1) continue;
      if (setext) {
        const underline = state.doc.lineAt(setext.to);
        // Converting a multiline Setext heading to ATX would also reflow its text.
        if (underline.number !== start.number + 1) continue;
        changes.push({ from: underline.from - 1, to: underline.to });
      }
      const existing = match[2] ?? '';
      const next = level > 0 ? '#'.repeat(level) + ' ' : '';
      const at = start.from + match[1].length;
      if (existing !== next) changes.push({ from: at, to: at + existing.length, insert: next });
      const closing = !next && existing ? /[ \t]+#+[ \t]*$/.exec(start.text.slice(match[0].length)) : null;
      if (closing) changes.push({ from: start.to - closing[0].length, to: start.to });
    }
    return changePrefixes(state, dispatch, changes);
  };
}

function togglePrefix(match: RegExp, same: RegExp, prefix: (index: number) => string): StateCommand {
  return ({ state, dispatch }) => {
    const selection = selectedLines(state);
    const lines = selection.filter(({ text }) => text.trim() || selection.length === 1);
    const remove = lines.length > 0 && lines.every(({ text }) => same.test(text.trimStart()));
    const changes: ChangeSpec[] = [];
    for (const [index, line] of lines.entries()) {
      const indentation = line.text.length - line.text.trimStart().length;
      const content = line.text.slice(indentation);
      if (!remove && same.test(content)) continue;
      const existing = match.exec(content)?.[0] ?? '';
      const from = line.from + indentation;
      changes.push({ from, to: from + existing.length, insert: remove ? '' : prefix(index) });
    }
    return changePrefixes(state, dispatch, changes);
  };
}

const listMarker = /^(?:[-+*]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/;
export const toggleList = togglePrefix(listMarker, /^[-+*][ \t]+(?![ \t]*\[[ xX]\])/, () => '- ');
export const toggleNumberedList = togglePrefix(listMarker, /^\d+[.)][ \t]+/, (index) => `${index + 1}. `);
export const toggleTaskList = togglePrefix(listMarker, /^[-+*][ \t]+\[[ xX]\][ \t]+/, () => '- [ ] ');
export const toggleQuote = togglePrefix(/^>[ \t]?/, /^>/, () => '> ');

export const insertCodeBlock: StateCommand = ({ state, dispatch }) => {
  const { from, to } = state.selection.main;
  const start = state.doc.lineAt(from).from;
  const end = state.doc.lineAt(Math.max(from, to - 1)).to;
  const content = state.sliceDoc(start, end);
  const fence = '`'.repeat(Math.max(3, longestBacktickRun(content) + 1));
  dispatch(state.update({
    changes: { from: start, to: end, insert: `${fence}\n${content}\n${fence}` },
    selection: EditorSelection.range(start + fence.length + 1, start + fence.length + 1 + content.length),
    userEvent: 'input.format',
    annotations: isolateHistory.of('full'),
  }));
  return true;
};

export const insertTable: StateCommand = ({ state, dispatch }) => {
  const range = state.selection.main;
  const line = state.doc.lineAt(Math.max(range.from, range.to - 1));
  const header = 'Column 1';
  const before = line.text ? '\n\n' : '';
  const table = `| ${header} | Column 2 |\n| --- | --- |\n| Value | Value |`;
  const after = line.to < state.doc.length ? '\n' : '';
  const start = line.to + before.length + 2;
  dispatch(state.update({
    changes: { from: line.to, insert: `${before}${table}${after}` },
    selection: EditorSelection.range(start, start + header.length),
    userEvent: 'input.format',
    annotations: isolateHistory.of('full'),
  }));
  return true;
};
