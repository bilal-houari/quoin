import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocumentStyle } from '../workspace';
import { downloadBlob } from '../workspace';

async function render(markdown: string, style: DocumentStyle, format: 'pdf' | 'typ', signal?: AbortSignal) {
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
  const [preview, setPreview] = useState<{ url: string; source: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const timer = useRef<number>();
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
      if (!request.signal.aborted) setPreview({ url: URL.createObjectURL(blob), source });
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

  async function downloadTyp(filename: string) {
    setExporting(true);
    setExportError(null);
    try {
      downloadBlob(await render(markdown, style, 'typ'), `${filename}.typ`);
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setExporting(false);
    }
  }

  return {
    preview, pending, error, exporting, exportError, downloadTyp,
    stale: preview?.source !== source,
    refresh: convert,
  };
}
