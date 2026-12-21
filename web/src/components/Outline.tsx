import { useMemo } from 'react';
import { markdownLanguage } from '@codemirror/lang-markdown';
import { Hash, ListTree, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Outline({ value, cursor, onJump, onClose }: {
  value: string;
  cursor: number;
  onJump: (offset: number) => void;
  onClose: () => void;
}) {
  const headings = useMemo(() => {
    const entries: { offset: number; depth: number; label: string }[] = [];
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
  }, [value]);
  const active = headings.findLast(({ offset }) => offset <= cursor);

  return (
    <aside className="pane outline-pane" id="outline-panel" aria-label="Outline panel">
      <div className="pane-head">
        <h2><ListTree size={15} aria-hidden /> Outline</h2>
        <Button variant="ghost" size="icon-xs" title="Close outline" aria-label="Close outline" onClick={onClose}><X aria-hidden /></Button>
      </div>
      <nav className="document-outline" aria-label="Document outline">
        {headings.length === 0
          ? <p>Add a Markdown heading to navigate from here.</p>
          : headings.map(({ offset, depth, label }) => (
            <button key={offset} onClick={() => onJump(offset)} style={{ paddingInlineStart: 6 + (depth - 1) * 9 }}
              title={label} aria-current={active?.offset === offset ? 'location' : undefined}>
              <Hash size={13} aria-hidden /><span>{label}</span>
            </button>
          ))}
      </nav>
    </aside>
  );
}
