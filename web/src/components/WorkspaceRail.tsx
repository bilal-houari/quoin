import { Moon, PanelLeft, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function WorkspaceRail({ outline, onOutline, dark, onTheme }: {
  outline: boolean;
  onOutline: () => void;
  dark: boolean;
  onTheme: () => void;
}) {
  return (
    <nav className="workspace-rail" aria-label="Workspace tools">
      <span className="brand-mark" role="img" aria-label="Quoin" title="Quoin">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M17 16.5 20 20M7 5h7l4 4v8l-3 2H7l-2-2V7l2-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9 10h5m-5 4h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </span>
      <Button variant={outline ? 'secondary' : 'ghost'} size="icon" onClick={onOutline} aria-expanded={outline}
        aria-controls={outline ? 'outline-panel' : undefined} aria-label="Outline" title="Document outline">
        <PanelLeft aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" className="theme-button" onClick={onTheme} title={dark ? 'Light theme' : 'Dark theme'} aria-label={dark ? 'Light theme' : 'Dark theme'}>
        {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
      </Button>
    </nav>
  );
}
