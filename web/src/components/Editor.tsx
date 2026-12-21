import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { Prec } from '@codemirror/state';
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view';
import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { gotoLine, openSearchPanel } from '@codemirror/search';
import { Bold, Braces, ChevronDown, Code, FileCode, Heading, Italic, Link, List, ListChecks, ListOrdered, Plus, Quote, Redo2, Search, Table, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { insertCodeBlock, insertLink, insertTable, setHeading, toggleBold, toggleInlineCode, toggleItalic, toggleList, toggleNumberedList, toggleQuote, toggleTaskList } from '@/editor/formatting';
import { markdownHighlight, markdownSource } from '@/editor/markdown';
import type { EditorSettings } from '../workspace';

const shortcuts = Prec.highest(keymap.of([
  { key: 'Mod-b', run: toggleBold },
  { key: 'Mod-i', run: toggleItalic },
  { key: 'Mod-k', run: insertLink },
  { key: 'Mod-e', run: toggleInlineCode },
]));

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
  const [position, setPosition] = useState({ line: 1, column: 1 });
  const extensions = useMemo(() => [
    markdownSource,
    markdownHighlight,
    shortcuts,
    EditorView.contentAttributes.of({ 'aria-label': 'Markdown source', spellcheck: String(settings.spellcheck) }),
    ...(settings.wrap ? [EditorView.lineWrapping] : []),
  ], [settings.wrap, settings.spellcheck]);
  const basicSetup = useMemo(() => ({ lineNumbers: settings.lineNumbers, foldGutter: false }), [settings.lineNumbers]);
  const updateCursor = useCallback((update: ViewUpdate) => {
    if (!update.selectionSet && !update.docChanged) return;
    const offset = update.state.selection.main.head;
    const line = update.state.doc.lineAt(offset);
    setPosition({ line: line.number, column: offset - line.from + 1 });
    onCursor(offset);
  }, [onCursor]);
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

  function fromMenu(command: (view: EditorView) => boolean) {
    // Give the menu time to return focus to its trigger before restoring the editor.
    window.requestAnimationFrame(() => run(command));
  }

  const state = editor.current?.view?.state;

  return (
    <section className="pane source-pane" aria-label="Editor">
      <div className="pane-head">
        <h2><FileCode size={15} aria-hidden /> Markdown</h2>
        <Button variant="ghost" size="xs" className="line-position" title="Go to line" aria-label="Go to line" onClick={() => run(gotoLine, false)}>
          Ln {position.line}, Col {position.column}
        </Button>
      </div>
      <div className="editor-tools" role="group" aria-label="Markdown formatting">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />} aria-label="Heading level" title="Heading level">
            <Heading aria-hidden /><ChevronDown className="size-3" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-36">
            <DropdownMenuItem onClick={() => fromMenu(setHeading(0))}>Paragraph</DropdownMenuItem>
            {[1, 2, 3, 4, 5, 6].map((level) => (
              <DropdownMenuItem key={level} onClick={() => fromMenu(setHeading(level))}>Heading {level}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon-xs" title="Bold (Ctrl/⌘+B)" aria-label="Bold" aria-keyshortcuts="Control+B Meta+B" onClick={() => run(toggleBold)}><Bold /></Button>
        <Button variant="ghost" size="icon-xs" title="Italic (Ctrl/⌘+I)" aria-label="Italic" aria-keyshortcuts="Control+I Meta+I" onClick={() => run(toggleItalic)}><Italic /></Button>
        <Button variant="ghost" size="icon-xs" title="Insert link (Ctrl/⌘+K)" aria-label="Insert link" aria-keyshortcuts="Control+K Meta+K" onClick={() => run(insertLink)}><Link /></Button>
        <Button variant="ghost" size="icon-xs" title="Bulleted list" aria-label="Bulleted list" onClick={() => run(toggleList)}><List /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />} aria-label="More formatting" title="More formatting">
            <Plus aria-hidden /><ChevronDown className="size-3" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-44">
            <DropdownMenuItem onClick={() => fromMenu(toggleNumberedList)}><ListOrdered /> Numbered list</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fromMenu(toggleTaskList)}><ListChecks /> Task list</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fromMenu(toggleQuote)}><Quote /> Block quote</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fromMenu(toggleInlineCode)}><Code /> Inline code</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fromMenu(insertCodeBlock)}><Braces /> Code block</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fromMenu(insertTable)}><Table /> Table</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="tool-divider" aria-hidden />
        <Button variant="ghost" size="icon-xs" title="Undo" aria-label="Undo" disabled={!state || undoDepth(state) === 0} onClick={() => run(undo)}><Undo2 /></Button>
        <Button variant="ghost" size="icon-xs" title="Redo" aria-label="Redo" disabled={!state || redoDepth(state) === 0} onClick={() => run(redo)}><Redo2 /></Button>
        <Button variant="ghost" size="icon-xs" className="ml-auto" title="Find and replace" aria-label="Find and replace" onClick={() => run(openSearchPanel, false)}><Search /></Button>
      </div>
      <div className="editor-body" style={{ fontSize: settings.fontSize }}>
        <CodeMirror
          ref={editor}
          className="source-editor"
          value={value}
          onChange={onChange}
          onUpdate={updateCursor}
          theme={dark ? 'dark' : 'light'}
          height="100%"
          extensions={extensions}
          basicSetup={basicSetup}
        />
      </div>
    </section>
  );
});
