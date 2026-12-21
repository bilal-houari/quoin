import { ChevronDown, ChevronRight, Download, FileCode, FileText, FolderOpen, Moon, PanelLeft, PanelRight, Play, RefreshCw, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface HeaderProps {
  title: string;
  onTitleChange: (title: string) => void;
  onOpen: () => void;
  showOutline: boolean;
  onOutline: () => void;
  dark: boolean;
  onTheme: () => void;
  showSettings: boolean;
  onSettings: () => void;
  pending: boolean;
  onCompile: () => void;
  exporting: 'pdf' | 'typ' | null;
  onDownload: (format: 'pdf' | 'typ' | 'md') => void;
}

export function Header(props: HeaderProps) {
  return (
    <header className="topbar">
      <div className="document-name">
        <span className="brand-mark" role="img" aria-label="Quoin" title="Quoin">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M17 16.5 20 20M7 5h7l4 4v8l-3 2H7l-2-2V7l2-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M9 10h5m-5 4h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </span>
        <Button size="icon-sm" variant={props.showOutline ? 'secondary' : 'ghost'} onClick={props.onOutline}
          aria-expanded={props.showOutline} aria-controls={props.showOutline ? 'outline-panel' : undefined}
          aria-label="Outline" title="Document outline">
          <PanelLeft aria-hidden />
        </Button>
        <span className="document-crumb">Workspace</span>
        <ChevronRight size={13} className="text-muted-foreground/60" aria-hidden />
        <label className="sr-only" htmlFor="document-title">Document</label>
        <Input
          id="document-title" className="title-input"
          value={props.title} onChange={(event) => props.onTitleChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) event.currentTarget.blur(); }}
          placeholder="Untitled document"
        />
      </div>
      <div className="header-actions">
        <Button size="sm" variant="ghost" className="open-button" onClick={props.onOpen} title="Open Markdown" aria-label="Open Markdown">
          <FolderOpen aria-hidden /><span>Open</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>
            {props.exporting ? <RefreshCw className="spin" aria-hidden /> : <Download aria-hidden />}
            Export <ChevronDown className="size-3 text-muted-foreground" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Export as</DropdownMenuLabel>
              <DropdownMenuItem disabled={props.exporting !== null} onClick={() => props.onDownload('pdf')}>
                <FileText aria-hidden /> PDF document <DropdownMenuShortcut>.pdf</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => props.onDownload('md')}>
                <FileText aria-hidden /> Markdown <DropdownMenuShortcut>.md</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={props.exporting !== null} onClick={() => props.onDownload('typ')}>
                <FileCode aria-hidden /> Typst source <DropdownMenuShortcut>.typ</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" onClick={props.onCompile} title="Compile PDF (Ctrl or ⌘ + Enter)" aria-label="Compile PDF" aria-busy={props.pending}>
          {props.pending ? <RefreshCw className="spin" aria-hidden /> : <Play aria-hidden />} Compile
        </Button>
        <span className="tool-divider" aria-hidden />
        <Button variant="ghost" size="icon-sm" onClick={props.onTheme}
          title={props.dark ? 'Light theme' : 'Dark theme'} aria-label={props.dark ? 'Light theme' : 'Dark theme'}>
          {props.dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </Button>
        <Button size="icon-sm" variant={props.showSettings ? 'secondary' : 'ghost'} onClick={props.onSettings}
          aria-expanded={props.showSettings} aria-controls={props.showSettings ? 'customize' : undefined} title="Customize" aria-label="Customize">
          <PanelRight aria-hidden />
        </Button>
      </div>
    </header>
  );
}
