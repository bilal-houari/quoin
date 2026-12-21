import { useRef } from 'react';
import { Download, FileCode, FileText, FolderOpen, Moon, RefreshCw, Settings2, Sun } from 'lucide-react';

interface HeaderProps {
  title: string;
  onTitleChange: (title: string) => void;
  onOpen: () => void;
  dark: boolean;
  onTheme: () => void;
  showSettings: boolean;
  onSettings: () => void;
  pending: boolean;
  onCompile: () => void;
  canDownload: boolean;
  exporting: boolean;
  onDownload: (format: 'pdf' | 'typ' | 'md') => void;
}

export function Header(props: HeaderProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement | null>(null);
  function closeMenu() {
    if (menu.current?.open) menu.current.open = false;
  }

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M17 16.5 20 20M7 5h7l4 4v8l-3 2H7l-2-2V7l2-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M9 10h5m-5 4h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg></span>
        <span>Quoin</span>
      </div>
      <div className="document-name">
        <label htmlFor="document-title">Document</label>
        <input id="document-title" value={props.title} onChange={(event) => props.onTitleChange(event.target.value)} placeholder="Untitled document" />
      </div>
      <div className="header-actions">
        <button className="button quiet open-button" onClick={props.onOpen} title="Open Markdown" aria-label="Open Markdown"><FolderOpen size={17} /><span>Open</span></button>
        <button className="button quiet settings-button" onClick={props.onSettings} aria-expanded={props.showSettings} aria-controls="customize" title="Customize" aria-label="Customize">
          <Settings2 size={17} /><span>Customize</span>
        </button>
        <button className="icon-button theme-button" onClick={props.onTheme} title={props.dark ? 'Light theme' : 'Dark theme'} aria-label={props.dark ? 'Light theme' : 'Dark theme'}>
          {props.dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <button className="button compile-button" onClick={props.onCompile} title="Compile PDF (Ctrl or ⌘ + Enter)" aria-label="Compile PDF">
          <RefreshCw size={15} className={props.pending ? 'spin' : undefined} /><span>Compile</span>
        </button>
        <details
          className="export-menu" ref={menu}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeMenu(); }}
          onKeyDown={(event) => { if (event.key === 'Escape') { closeMenu(); summary.current?.focus(); } }}
        >
          <summary className="button primary" ref={(element) => { summary.current = element; }}><Download size={16} /> Export</summary>
          <div className="menu-panel">
            <button disabled={!props.canDownload} onClick={() => { closeMenu(); summary.current?.focus(); props.onDownload('pdf'); }}><FileText size={16} /><span>PDF document</span><small>.pdf</small></button>
            <button onClick={() => { closeMenu(); summary.current?.focus(); props.onDownload('md'); }}><FileText size={16} /><span>Markdown</span><small>.md</small></button>
            <button disabled={props.exporting} onClick={() => { closeMenu(); summary.current?.focus(); props.onDownload('typ'); }}><FileCode size={16} /><span>Typst source</span><small>.typ</small></button>
            {!props.canDownload && <p>Compile the current draft to export PDF.</p>}
          </div>
        </details>
      </div>
    </header>
  );
}
