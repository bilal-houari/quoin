export interface DocumentStyle {
  density: 'ultra-dense' | 'dense' | 'standard' | 'comfort';
  paper: 'a4' | 'a5' | 'us-letter' | 'us-legal';
  font_size: number | null;
  margin_x: number | null;
  margin_y: number | null;
  two_cols: boolean;
  latex_font: boolean;
  alt_table: boolean;
  pretty_code: boolean;
  section_numbering: boolean;
  outline: boolean;
}

export const defaultStyle: DocumentStyle = {
  density: 'standard', paper: 'a4', font_size: null, margin_x: null, margin_y: null,
  two_cols: false, latex_font: false, alt_table: true, pretty_code: true,
  section_numbering: false, outline: false,
};

export const densities = {
  'ultra-dense': { label: 'Ultra-dense', font: 8, x: 2, y: 2 },
  dense: { label: 'Dense', font: 10, x: 2, y: 2 },
  standard: { label: 'Standard', font: 10, x: 2.5, y: 3 },
  comfort: { label: 'Comfort', font: 12, x: 2.5, y: 3 },
} as const;

export interface EditorSettings {
  wrap: boolean;
  lineNumbers: boolean;
  spellcheck: boolean;
  fontSize: number;
  live: boolean;
}

export const defaultEditor: EditorSettings = { wrap: true, lineNumbers: true, spellcheck: false, fontSize: 14, live: true };

export const starter = `# The shape of an idea

Good documents make complicated things a little easier to understand.
Start with a thought, give it a structure, and let the page take shape.

## A short field guide

1. Write in **Markdown** on the left.
2. Adjust paper, margins, and type in **Customize**.
3. Export a PDF, Markdown, or Typst source.

> Clarity begins with a first draft.
`;

export function readLocal(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function readSettings<T extends object>(key: string, defaults: T): T {
  try {
    const stored = JSON.parse(readLocal(key) ?? 'null');
    return stored && typeof stored === 'object' ? { ...defaults, ...stored } : defaults;
  } catch {
    return defaults;
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
