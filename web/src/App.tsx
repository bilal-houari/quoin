import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CircleAlert, CircleCheck, FileCode, FileText } from 'lucide-react';
import { useConversion } from './hooks/useConversion';
import { Header } from './components/Header';
import { Editor, type EditorHandle } from './components/Editor';
import { Previewer } from './components/Previewer';
import { Sidebar } from './components/Sidebar';
import { Outline } from './components/Outline';
import { WorkspaceRail } from './components/WorkspaceRail';
import { Button } from '@/components/ui/button';
import { defaultEditor, defaultStyle, downloadBlob, readLocal, readSettings, starter } from './workspace';

const compact = '(max-width: 1179px)';
const mobile = '(max-width: 759px)';
const minSplit = 30;
const maxSplit = 70;

export default function App() {
  const [markdown, setMarkdown] = useState(() => readLocal('quoin-markdown') ?? starter);
  const [title, setTitle] = useState(() => readLocal('quoin-title') ?? 'Untitled document');
  const [style, setStyle] = useState(() => readSettings('quoin-config', defaultStyle));
  const [editor, setEditor] = useState(() => readSettings('quoin-editor', defaultEditor));
  const [dark, setDark] = useState(() => {
    const theme = readLocal('quoin-theme');
    return theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [showSettings, setShowSettings] = useState(() => !window.matchMedia(compact).matches);
  const [showOutline, setShowOutline] = useState(() => window.matchMedia('(min-width: 1280px)').matches);
  const [panel, setPanel] = useState<'editor' | 'preview'>('editor');
  const [split, setSplit] = useState(50);
  const [cursor, setCursor] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [saved, setSaved] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const editorView = useRef<EditorHandle>(null);
  const editorSplit = useRef<HTMLDivElement>(null);
  const conversion = useConversion(markdown, style, editor.live);
  const compile = conversion.refresh;
  const metrics = useMemo(() => ({
    words: markdown.match(/\S+/g)?.length ?? 0,
    lines: markdown.split('\n').length,
  }), [markdown]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('quoin-theme', dark ? 'dark' : 'light');
    } catch { /* Theme still works for this session. */ }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem('quoin-markdown', markdown);
      localStorage.setItem('quoin-title', title);
      localStorage.setItem('quoin-config', JSON.stringify(style));
      localStorage.setItem('quoin-editor', JSON.stringify(editor));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [markdown, title, style, editor]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        void compile();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compile]);

  async function openMarkdown(file: File) {
    setImportError(null);
    try {
      const text = await file.text();
      if (markdown.trim() && markdown !== starter &&
          !window.confirm('Replace the current draft? Export it first if you want to keep a copy.')) return;
      setTitle(file.name.replace(/\.(?:md|markdown|mdown|txt)$/i, ''));
      setMarkdown(text);
      setCursor(0);
      setEditorKey((value) => value + 1);
      setPanel('editor');
      if (window.matchMedia(compact).matches) closePanels();
    } catch {
      setImportError(`Could not open ${file.name}.`);
    }
  }

  function handleDownload(format: 'pdf' | 'typ' | 'md') {
    const name = title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '') || 'document';
    if (format === 'md') {
      downloadBlob(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), `${name}.md`);
    } else if (format === 'typ') {
      void conversion.downloadTyp(name);
    } else if (conversion.preview && !conversion.stale) {
      const link = document.createElement('a');
      link.href = conversion.preview.url;
      link.download = `${name}.pdf`;
      link.click();
    }
  }

  function closePanels() {
    setShowOutline(false);
    setShowSettings(false);
  }

  function resize(next: number) {
    setSplit(Math.round(Math.max(minSplit, Math.min(maxSplit, next))));
  }

  const renderLabel = conversion.error ? 'Compile failed' : conversion.pending ? 'Rendering PDF…'
    : conversion.preview ? (conversion.stale ? 'Showing last render' : 'PDF up to date') : 'No PDF rendered';

  return (
    <div className="app" aria-label="Quoin">
      <input hidden type="file" accept=".md,.markdown,.mdown,.txt,text/markdown,text/plain" ref={fileInput} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void openMarkdown(file);
      }} />
      <WorkspaceRail outline={showOutline} onOutline={() => {
        if (!showOutline && window.matchMedia(compact).matches) setShowSettings(false);
        setShowOutline(!showOutline);
      }} dark={dark} onTheme={() => setDark(!dark)} />
      <div className="main-shell">
        <Header
          title={title} onTitleChange={setTitle} onOpen={() => fileInput.current?.click()}
          showSettings={showSettings} onSettings={() => {
            if (!showSettings && window.matchMedia(compact).matches) setShowOutline(false);
            setShowSettings(!showSettings);
          }}
          pending={conversion.pending} onCompile={() => {
            if (window.matchMedia(mobile).matches) { setPanel('preview'); closePanels(); }
            void compile();
          }} onDownload={handleDownload}
          canDownload={Boolean(conversion.preview && !conversion.stale)} exporting={conversion.exporting}
        />
        {(importError || conversion.exportError) && <div className="app-error" role="alert">{importError ?? `Typst export failed: ${conversion.exportError}`}</div>}
        <div className="mobile-tabs" role="group" aria-label="Workspace view">
          <Button size="sm" variant={panel === 'editor' ? 'secondary' : 'ghost'} aria-pressed={panel === 'editor'} onClick={() => { setPanel('editor'); closePanels(); }}><FileCode /> Editor</Button>
          <Button size="sm" variant={panel === 'preview' ? 'secondary' : 'ghost'} aria-pressed={panel === 'preview'} onClick={() => { setPanel('preview'); closePanels(); }}><FileText /> Preview</Button>
        </div>
        <main className="workspace">
          {(showOutline || showSettings) && <button className="panel-scrim" tabIndex={-1} aria-label="Dismiss workspace panel" onClick={closePanels} />}
          {showOutline && <Outline value={markdown} cursor={cursor} onClose={() => setShowOutline(false)} onJump={(offset) => {
            setPanel('editor');
            if (window.matchMedia(compact).matches) setShowOutline(false);
            window.requestAnimationFrame(() => editorView.current?.jump(offset));
          }} />}
          <div
            className="editor-split" ref={editorSplit} data-panel={panel}
            style={{ '--source-share': `${split}fr`, '--preview-share': `${100 - split}fr` } as CSSProperties}
          >
            <Editor ref={editorView} key={editorKey} value={markdown} onChange={setMarkdown} onCursor={setCursor} settings={editor} dark={dark} />
            <div
              className="split-handle" role="separator" tabIndex={0} aria-orientation="vertical"
              aria-label="Resize editor and preview" aria-valuemin={minSplit} aria-valuemax={maxSplit} aria-valuenow={split}
              title="Drag to resize; double-click to reset"
              onPointerDown={(event) => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const bounds = editorSplit.current?.getBoundingClientRect();
                if (bounds?.width) resize((event.clientX - bounds.left) / bounds.width * 100);
              }}
              onDoubleClick={() => resize(50)}
              onKeyDown={(event) => {
                switch (event.key) {
                  case 'ArrowLeft': resize(split - 3); break;
                  case 'ArrowRight': resize(split + 3); break;
                  case 'Home': resize(minSplit); break;
                  case 'End': resize(maxSplit); break;
                  default: return;
                }
                event.preventDefault();
              }}
            />
            <Previewer
              url={conversion.preview?.url ?? null} pending={conversion.pending} error={conversion.error}
              live={editor.live} onCompile={compile}
            />
          </div>
          {showSettings && <Sidebar style={style} onStyle={setStyle} editor={editor} onEditor={setEditor} onClose={() => setShowSettings(false)} />}
        </main>
        <footer className="workspace-status">
          <span className="local-status" role="status">
            {saved ? <CircleCheck className="text-success" aria-hidden /> : <CircleAlert className="text-destructive" aria-hidden />}
            {saved ? 'Saved in this browser' : 'Browser storage unavailable'}
          </span>
          <span className="render-status" role="status"><span className={`live-dot ${conversion.error ? 'failed' : conversion.preview && !conversion.stale ? 'on' : ''}`} aria-hidden />{renderLabel}</span>
          <span className="doc-metrics">{metrics.words.toLocaleString()} words<span aria-hidden> · </span>{metrics.lines.toLocaleString()} lines</span>
        </footer>
      </div>
    </div>
  );
}
