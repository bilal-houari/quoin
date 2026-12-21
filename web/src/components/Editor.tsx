import { useMemo, useRef, useState } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { Bold, Braces, Heading2, Italic, Link, List, ListTree, Quote, Redo2, Search, Undo2 } from 'lucide-react';
import type { EditorSettings } from '../workspace';

const markdownExtension = markdown();
const editorAttributes = EditorView.contentAttributes.of({ 'aria-label': 'Markdown source', spellcheck: 'false' });

interface EditorProps {
  value: string;
  onChange: (value: string) => void;
  settings: EditorSettings;
  dark: boolean;
}

export function Editor({ value, onChange, settings, dark }: EditorProps) {
  const editor = useRef<ReactCodeMirrorRef>(null);
  const [showOutline, setShowOutline] = useState(false);
  const extensions = useMemo(
    () => settings.wrap ? [markdownExtension, editorAttributes, EditorView.lineWrapping] : [markdownExtension, editorAttributes],
    [settings.wrap],
  );
  const headings = useMemo(() => {
    const entries: { offset: number; depth: number; label: string }[] = [];
    if (!showOutline) return entries;
    markdownLanguage.parser.parse(value).iterate({
      enter({ name, from, to }) {
        const match = /^(ATX|Setext)Heading([1-6])$/.exec(name);
        if (!match) return;
        const label = value.slice(from, to)
          .replace(/^#{1,6}(?:\s+|$)|[ \t]+#+[ \t]*$/g, '')
          .replace(/\n[ \t]*[=-]+[ \t]*$/, '').trim();
        entries.push({ offset: from, depth: Number(match[2]), label: label || 'Untitled heading' });
      },
    });
    return entries;
  }, [showOutline, value]);

  function run(command: (view: EditorView) => boolean, focus = true) {
    const view = editor.current?.view;
    if (!view) return;
    command(view);
    if (focus) view.focus();
  }

  function format(before: string, after: string, placeholder: string, wholeLines = false) {
    run((view) => {
      view.dispatch(view.state.changeByRange((range) => {
        const doc = view.state.doc;
        const from = wholeLines ? doc.lineAt(range.from).from : range.from;
        const to = wholeLines ? doc.lineAt(Math.max(from, range.to - 1)).to : range.to;
        let text = doc.sliceString(from, to) || placeholder;
        if (wholeLines) text = text.replace(/\n/g, `\n${before}`);
        return {
          changes: { from, to, insert: before + text + after },
          range: EditorSelection.range(from + before.length, from + before.length + text.length),
        };
      }));
      return true;
    });
  }

  function jump(offset: number) {
    run((view) => {
      view.dispatch({ selection: { anchor: offset }, effects: EditorView.scrollIntoView(offset, { y: 'center' }) });
      return true;
    });
  }

  const words = value.trim().match(/\S+/g)?.length ?? 0;

  return (
    <section className="pane source-pane" aria-label="Editor">
      <div className="pane-head">
        <h2><Braces size={16} /> Markdown</h2>
        <button className="button quiet compact" aria-pressed={showOutline} onClick={() => setShowOutline(!showOutline)}>
          <ListTree size={15} /> Outline
        </button>
      </div>
      <div className="editor-tools" role="group" aria-label="Markdown formatting">
        <button className="icon-button" title="Heading" aria-label="Insert heading" onClick={() => format('## ', '', 'Heading', true)}><Heading2 size={17} /></button>
        <button className="icon-button" title="Bold" aria-label="Bold" onClick={() => format('**', '**', 'bold text')}><Bold size={16} /></button>
        <button className="icon-button" title="Italic" aria-label="Italic" onClick={() => format('*', '*', 'italic text')}><Italic size={16} /></button>
        <button className="icon-button" title="Link" aria-label="Insert link" onClick={() => format('[', '](https://example.com)', 'link text')}><Link size={16} /></button>
        <button className="icon-button" title="List" aria-label="Insert list" onClick={() => format('- ', '', 'List item', true)}><List size={17} /></button>
        <button className="icon-button" title="Quote" aria-label="Insert quote" onClick={() => format('> ', '', 'Quote', true)}><Quote size={16} /></button>
        <span className="tool-divider" />
        <button className="icon-button" title="Undo" aria-label="Undo" onClick={() => run(undo)}><Undo2 size={17} /></button>
        <button className="icon-button" title="Redo" aria-label="Redo" onClick={() => run(redo)}><Redo2 size={17} /></button>
        <button className="icon-button find-tool" title="Find and replace" aria-label="Find and replace" onClick={() => run(openSearchPanel, false)}><Search size={17} /></button>
      </div>
      {showOutline && <nav className="outline" aria-label="Document outline">
        {headings.length === 0
          ? <p>Add a Markdown heading to navigate from here.</p>
          : headings.map(({ offset, depth, label }) => (
            <button key={offset} onClick={() => jump(offset)} style={{ paddingInlineStart: 10 + (depth - 1) * 12 }}>{label}</button>
          ))}
      </nav>}
      <div className="editor-body" style={{ fontSize: settings.fontSize }}>
        <CodeMirror
          ref={editor}
          value={value}
          onChange={onChange}
          theme={dark ? 'dark' : 'light'}
          height="100%"
          extensions={extensions}
          basicSetup={{ lineNumbers: settings.lineNumbers, foldGutter: false }}
        />
      </div>
      <footer className="pane-foot"><span>{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</span><span>{value.split('\n').length.toLocaleString()} lines</span></footer>
    </section>
  );
}
