import { useEffect, useRef, useState } from 'react';
import { Braces, FileText } from 'lucide-react';
import { useConversion } from './hooks/useConversion';
import { Header } from './components/Header';
import { Editor } from './components/Editor';
import { Previewer } from './components/Previewer';
import { Sidebar } from './components/Sidebar';
import { defaultEditor, defaultStyle, downloadBlob, readLocal, readSettings, starter } from './workspace';

export default function App() {
  const [markdown, setMarkdown] = useState(() => readLocal('quoin-markdown') ?? starter);
  const [title, setTitle] = useState(() => readLocal('quoin-title') ?? 'Untitled document');
  const [style, setStyle] = useState(() => readSettings('quoin-config', defaultStyle));
  const [editor, setEditor] = useState(() => readSettings('quoin-editor', defaultEditor));
  const [dark, setDark] = useState(() => {
    const theme = readLocal('quoin-theme');
    return theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [showSettings, setShowSettings] = useState(() => window.matchMedia('(min-width: 1080px)').matches);
  const [panel, setPanel] = useState<'editor' | 'preview'>('editor');
  const [importError, setImportError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [saved, setSaved] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const conversion = useConversion(markdown, style, editor.live);
  const compile = conversion.refresh;

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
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
      setEditorKey((value) => value + 1);
      setPanel('editor');
      if (window.matchMedia('(max-width: 1079px)').matches) setShowSettings(false);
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

  return (
    <div className="app">
      <Header
        title={title} onTitleChange={setTitle} onOpen={() => fileInput.current?.click()}
        dark={dark} onTheme={() => setDark(!dark)} showSettings={showSettings} onSettings={() => setShowSettings(!showSettings)}
        pending={conversion.pending} onCompile={() => {
          if (window.matchMedia('(max-width: 730px)').matches) {
            setPanel('preview');
            setShowSettings(false);
          }
          void compile();
        }} onDownload={handleDownload}
        canDownload={Boolean(conversion.preview && !conversion.stale)} exporting={conversion.exporting}
      />
      <input hidden type="file" accept=".md,.markdown,.mdown,.txt,text/markdown,text/plain" ref={fileInput} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void openMarkdown(file);
      }} />
      {(importError || conversion.exportError) && <div className="app-error" role="alert">{importError ?? `Typst export failed: ${conversion.exportError}`}</div>}
      <div className="workspace-head">
        <div><p className="eyebrow">QUOIN / WORKSPACE</p><h1>Document studio</h1></div>
        <span className="local-status" role="status"><span className={saved ? 'live-dot on' : 'live-dot'} />{saved ? 'Saved in this browser' : 'Browser storage unavailable'}</span>
      </div>
      <div className="segmented mobile-tabs" role="group" aria-label="Workspace view">
        <button aria-pressed={panel === 'editor'} onClick={() => { setPanel('editor'); setShowSettings(false); }}><Braces size={15} /> Editor</button>
        <button aria-pressed={panel === 'preview'} onClick={() => { setPanel('preview'); setShowSettings(false); }}><FileText size={15} /> Preview</button>
      </div>
      <main className={`workspace ${showSettings ? 'with-inspector' : ''}`} data-panel={panel}>
        <Editor key={editorKey} value={markdown} onChange={setMarkdown} settings={editor} dark={dark} />
        <Previewer
          url={conversion.preview?.url ?? null} pending={conversion.pending} stale={conversion.stale} error={conversion.error}
          live={editor.live} onCompile={compile}
        />
        {showSettings && <Sidebar style={style} onStyle={setStyle} editor={editor} onEditor={setEditor} onClose={() => setShowSettings(false)} />}
      </main>
    </div>
  );
}
