import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { Bold, FileCode, Heading2, Italic, Link, List, Quote, Redo2, Search, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { EditorSettings } from '../workspace';

const markdownExtension = markdown();
const editorAttributes = EditorView.contentAttributes.of({ 'aria-label': 'Markdown source', spellcheck: 'false' });

interface EditorProps {
  value: string;
  onChange: (value: string) => void;
  onCursor: (offset: number) => void;
  settings: EditorSettings;
  dark: boolean;
}

export interface EditorHandle {
  jump: (offset: number) => void;
}

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor({ value, onChange, onCursor, settings, dark }, ref) {
  const editor = useRef<ReactCodeMirrorRef>(null);
  const extensions = useMemo(
    () => settings.wrap ? [markdownExtension, editorAttributes, EditorView.lineWrapping] : [markdownExtension, editorAttributes],
    [settings.wrap],
  );
  useImperativeHandle(ref, () => ({
    jump(offset) {
      const view = editor.current?.view;
      if (!view || offset > view.state.doc.length) return;
      view.dispatch({ selection: { anchor: offset }, effects: EditorView.scrollIntoView(offset, { y: 'center' }) });
      view.focus();
    },
  }), []);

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

  return (
    <section className="pane source-pane" aria-label="Editor">
      <div className="pane-head">
        <h2><FileCode size={15} aria-hidden /> Markdown</h2>
        <span className="pane-meta">GFM</span>
      </div>
      <div className="editor-tools" role="group" aria-label="Markdown formatting">
        <Button variant="ghost" size="icon-xs" title="Heading" aria-label="Insert heading" onClick={() => format('## ', '', 'Heading', true)}><Heading2 /></Button>
        <Button variant="ghost" size="icon-xs" title="Bold" aria-label="Bold" onClick={() => format('**', '**', 'bold text')}><Bold /></Button>
        <Button variant="ghost" size="icon-xs" title="Italic" aria-label="Italic" onClick={() => format('*', '*', 'italic text')}><Italic /></Button>
        <Button variant="ghost" size="icon-xs" title="Link" aria-label="Insert link" onClick={() => format('[', '](https://example.com)', 'link text')}><Link /></Button>
        <Button variant="ghost" size="icon-xs" title="List" aria-label="Insert list" onClick={() => format('- ', '', 'List item', true)}><List /></Button>
        <Button variant="ghost" size="icon-xs" title="Quote" aria-label="Insert quote" onClick={() => format('> ', '', 'Quote', true)}><Quote /></Button>
        <span className="tool-divider" aria-hidden />
        <Button variant="ghost" size="icon-xs" title="Undo" aria-label="Undo" onClick={() => run(undo)}><Undo2 /></Button>
        <Button variant="ghost" size="icon-xs" title="Redo" aria-label="Redo" onClick={() => run(redo)}><Redo2 /></Button>
        <Button variant="ghost" size="icon-xs" className="ml-auto" title="Find and replace" aria-label="Find and replace" onClick={() => run(openSearchPanel, false)}><Search /></Button>
      </div>
      <div className="editor-body" style={{ fontSize: settings.fontSize }}>
        <CodeMirror
          ref={editor}
          className="source-editor"
          value={value}
          onChange={onChange}
          onUpdate={(update) => {
            if (update.selectionSet || update.docChanged) onCursor(update.state.selection.main.head);
          }}
          theme={dark ? 'dark' : 'light'}
          height="100%"
          extensions={extensions}
          basicSetup={{ lineNumbers: settings.lineNumbers, foldGutter: false }}
        />
      </div>
    </section>
  );
});
