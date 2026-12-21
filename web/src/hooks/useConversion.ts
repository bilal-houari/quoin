import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentStyle } from '../workspace';
import { downloadBlob } from '../workspace';

type RenderFormat = 'pdf' | 'typ';

async function render(markdown: string, style: DocumentStyle, format: RenderFormat, signal?: AbortSignal) {
  const response = await fetch(format === 'pdf' ? '/api/convert' : '/api/convert/typ', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ markdown, ...style }),
    signal,
  });
  if (!response.ok) throw new Error(await response.text() || `Conversion failed (${response.status}).`);
  return response.blob();
}

export function useConversion(markdown: string, style: DocumentStyle, live: boolean) {
  const [preview, setPreview] = useState<{ blob: Blob; url: string; source: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<RenderFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const source = JSON.stringify({ markdown, style });

  const convert = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setPending(true);
    setError(null);
    try {
      const blob = await render(markdown, style, 'pdf', request.signal);
      if (!request.signal.aborted) setPreview({ blob, url: URL.createObjectURL(blob), source });
    } catch (failure) {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (!request.signal.aborted) {
        active.current = null;
        setPending(false);
      }
    }
  }, [markdown, style, source]);

  useEffect(() => {
    if (live) timer.current = window.setTimeout(() => { void convert(); }, 650);
    return () => window.clearTimeout(timer.current);
  }, [convert, live]);

  useEffect(() => {
    active.current?.abort();
    active.current = null;
    setPending(false);
    setError(null);
    return () => active.current?.abort();
  }, [source]);

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview.url); };
  }, [preview]);

  async function download(format: RenderFormat, filename: string) {
    if (exporting) return;
    setExportError(null);
    try {
      if (format === 'pdf' && preview?.source === source) {
        downloadBlob(preview.blob, `${filename}.pdf`);
        return;
      }
      setExporting(format);
      downloadBlob(await render(markdown, style, format), `${filename}.${format}`);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : String(failure);
      setExportError(`${format === 'pdf' ? 'PDF' : 'Typst'} export failed: ${message}`);
    } finally {
      setExporting(null);
    }
  }

  return {
    preview, pending, error, exporting, exportError, download,
    stale: preview?.source !== source,
    refresh: convert,
  };
}
