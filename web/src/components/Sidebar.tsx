import { useEffect, useState } from 'react';
import { PanelsTopLeft, RotateCcw, Settings2, X } from 'lucide-react';
import { defaultEditor, defaultStyle, densities, type DocumentStyle, type EditorSettings } from '../workspace';

interface SidebarProps {
  style: DocumentStyle;
  onStyle: (style: DocumentStyle) => void;
  editor: EditorSettings;
  onEditor: (editor: EditorSettings) => void;
  onClose: () => void;
}

function NumberField({ label, value, fallback, min, max, unit, onChange }: {
  label: string; value: number | null; fallback: number; min: number; max: number; unit: string;
  onChange: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value?.toString() ?? '');
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setDraft(value?.toString() ?? '');
    setInvalid(false);
  }, [value]);

  return (
    <label className="field">
      <span>{label}</span>
      <span className="number-field">
        <input
          type="number" min={min} max={max} step="any" value={draft} placeholder={String(fallback)}
          aria-invalid={invalid}
          onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
          onBlur={(event) => {
            const input = event.currentTarget;
            if (!input.validity.valid) {
              setInvalid(true);
              return;
            }
            onChange(input.value === '' ? null : input.valueAsNumber);
          }}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        />
        <span>{unit}</span>
      </span>
      {invalid && <small role="alert">Use {min}–{max} {unit}.</small>}
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="switch-row"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} /></label>;
}

export function Sidebar({ style, onStyle, editor, onEditor, onClose }: SidebarProps) {
  const [tab, setTab] = useState<'document' | 'editor'>('document');
  const [reset, setReset] = useState(0);
  const density = densities[style.density] ?? densities.standard;
  function update<K extends keyof DocumentStyle>(key: K, value: DocumentStyle[K]) {
    onStyle({ ...style, [key]: value });
  }

  return (
    <aside className="pane inspector" id="customize" aria-label="Customization">
      <div className="pane-head">
        <h2><Settings2 size={16} /> Customize</h2>
        <button className="icon-button" title="Close customization" aria-label="Close customization" onClick={onClose}><X size={17} /></button>
      </div>
      <div className="segmented inspector-tabs" role="group" aria-label="Customization category">
        <button aria-pressed={tab === 'document'} onClick={() => setTab('document')}>Document</button>
        <button aria-pressed={tab === 'editor'} onClick={() => setTab('editor')}>Editor</button>
      </div>
      <div className="inspector-body">
        {tab === 'document' ? <>
          <section>
            <h3><PanelsTopLeft size={15} /> Page layout</h3>
            <div className="preset-grid" role="group" aria-label="Layout preset">
              {Object.entries(densities).map(([key, preset]) => <button
                key={key} className="preset" aria-pressed={key === style.density}
                onClick={() => {
                  onStyle({ ...style, density: key as DocumentStyle['density'], font_size: null, margin_x: null, margin_y: null });
                  setReset(reset + 1);
                }}
              ><strong>{preset.label}</strong><small>{preset.font} pt · {preset.x} cm</small></button>)}
            </div>
            <label className="field"><span>Paper size</span>
              <select value={style.paper} onChange={(event) => update('paper', event.target.value as DocumentStyle['paper'])}>
                <option value="a4">A4</option><option value="a5">A5</option><option value="us-letter">US Letter</option><option value="us-legal">US Legal</option>
              </select>
            </label>
            <div className="field-pair" key={reset}>
              <NumberField label="Side margins" value={style.margin_x} fallback={density.x} min={0} max={5} unit="cm" onChange={(value) => update('margin_x', value)} />
              <NumberField label="Top / bottom" value={style.margin_y} fallback={density.y} min={0} max={8} unit="cm" onChange={(value) => update('margin_y', value)} />
            </div>
            <Toggle label="Two columns" checked={style.two_cols} onChange={(value) => update('two_cols', value)} />
          </section>
          <section key={`type-${reset}`}>
            <h3>Typography &amp; structure</h3>
            <label className="field"><span>Typeface</span>
              <select value={style.latex_font ? 'latex' : 'default'} onChange={(event) => update('latex_font', event.target.value === 'latex')}>
                <option value="default">Typst default</option><option value="latex">New Computer Modern</option>
              </select>
            </label>
            <NumberField label="Body size" value={style.font_size} fallback={density.font} min={6} max={32} unit="pt" onChange={(value) => update('font_size', value)} />
            <Toggle label="Number headings" checked={style.section_numbering} onChange={(value) => update('section_numbering', value)} />
            <Toggle label="Table of contents" checked={style.outline} onChange={(value) => update('outline', value)} />
            <Toggle label="Styled tables" checked={style.alt_table} onChange={(value) => update('alt_table', value)} />
            <Toggle label="Styled code blocks" checked={style.pretty_code} onChange={(value) => update('pretty_code', value)} />
          </section>
        </> : <section>
          <h3>Writing workspace</h3>
          <Toggle label="Live PDF preview" checked={editor.live} onChange={(live) => onEditor({ ...editor, live })} />
          <Toggle label="Wrap long lines" checked={editor.wrap} onChange={(wrap) => onEditor({ ...editor, wrap })} />
          <Toggle label="Line numbers" checked={editor.lineNumbers} onChange={(lineNumbers) => onEditor({ ...editor, lineNumbers })} />
          <label className="field"><span>Editor text size</span>
            <select value={editor.fontSize} onChange={(event) => onEditor({ ...editor, fontSize: Number(event.target.value) })}>
              {[12, 14, 16, 18, 20].map((size) => <option key={size} value={size}>{size} px</option>)}
            </select>
          </label>
        </section>}
      </div>
      <div className="inspector-foot"><button className="button quiet compact" onClick={() => {
        if (tab === 'document') { onStyle(defaultStyle); setReset(reset + 1); }
        else onEditor(defaultEditor);
      }}><RotateCcw size={14} /> Reset {tab === 'document' ? 'document style' : 'editor settings'}</button></div>
    </aside>
  );
}
