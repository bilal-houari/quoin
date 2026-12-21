import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, ChevronLeft, ChevronRight, FileText, Maximize, Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PreviewerProps {
  url: string | null;
  pending: boolean;
  live: boolean;
  error: string | null;
  onCompile: () => void;
}

function PdfPage({ document, page, zoom, available }: { document: PDFDocumentProxy; page: number; zoom: number | null; available: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!available) return;
    const container = host.current;
    let cancelled = false;
    let task: RenderTask | undefined;
    setError(false);
    const canvas = window.document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `PDF page ${page}. Open the PDF for selectable text.`);
    void document.getPage(page).then(async (pdfPage) => {
      if (cancelled) return;
      const baseWidth = pdfPage.getViewport({ scale: 1 }).width;
      const fit = Math.min(1.3, Math.max(0.2, (available - 40) / baseWidth));
      const viewport = pdfPage.getViewport({ scale: fit * (zoom ?? 1) });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.ceil(viewport.width * pixelRatio);
      canvas.height = Math.ceil(viewport.height * pixelRatio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      task = pdfPage.render({ canvas, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
      await task.promise;
      if (!cancelled) container?.replaceChildren(canvas);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; task?.cancel(); };
  }, [document, page, zoom, available]);

  return <><div className="pdf-sheet" ref={host} />{error && <p role="alert">Could not draw this page. Use Open PDF to view it.</p>}</>;
}

export function Previewer({ url, pending, live, error, onCompile }: PreviewerProps) {
  const stage = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<{ url: string; document: PDFDocumentProxy } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let destroy: (() => Promise<void>) | undefined;
    setLoadError(null);
    void import('pdfjs-dist').then(async ({ getDocument, GlobalWorkerOptions }) => {
      if (cancelled) return;
      GlobalWorkerOptions.workerSrc = workerUrl;
      const loading = getDocument({ url, useSystemFonts: true });
      destroy = () => loading.destroy();
      const document = await loading.promise;
      if (!cancelled) {
        setPage((current) => Math.min(current, document.numPages));
        setPdf({ url, document });
      }
    }).catch(() => { if (!cancelled) setLoadError(url); });
    return () => { cancelled = true; void destroy?.().catch(() => {}); };
  }, [url]);

  const document = pdf?.url === url ? pdf.document : null;
  const busy = pending || Boolean(url && !document && loadError !== url);

  function changePage(next: number) {
    setPage(next);
    stage.current?.scrollTo({ top: 0, left: 0 });
  }

  return (
    <section className="pane preview-pane" aria-label="PDF preview">
      <div className="pane-head">
        <h2><FileText size={15} aria-hidden /> PDF preview</h2>
        <span className="live-label"><span className={live ? 'live-dot on' : 'live-dot'} aria-hidden />{live ? 'Live' : 'Manual'}</span>
      </div>
      <div className="preview-tools">
        <div className="preview-controls" role="group" aria-label="PDF page controls">
          <Button variant="ghost" size="icon-xs" title="Previous page" aria-label="Previous page" disabled={!document || page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft /></Button>
          <span className="page-count">{document ? `${page} / ${document.numPages}` : '— / —'}</span>
          <Button variant="ghost" size="icon-xs" title="Next page" aria-label="Next page" disabled={!document || page >= document.numPages} onClick={() => changePage(page + 1)}><ChevronRight /></Button>
          <span className="tool-divider" aria-hidden />
          <Button variant="ghost" size="icon-xs" title="Zoom out" aria-label="Zoom out" disabled={!document || (zoom ?? 1) <= 0.5} onClick={() => setZoom(Math.max(0.5, (zoom ?? 1) - 0.25))}><Minus /></Button>
          <Button variant="ghost" size="xs" className="fit-button" title="Fit width" aria-label="Fit width" onClick={() => setZoom(null)} disabled={!document}><Maximize /><span>{zoom === null ? 'Fit width' : `${Math.round(zoom * 100)}%`}</span></Button>
          <Button variant="ghost" size="icon-xs" title="Zoom in" aria-label="Zoom in" disabled={!document || (zoom ?? 1) >= 2.5} onClick={() => setZoom(Math.min(2.5, (zoom ?? 1) + 0.25))}><Plus /></Button>
        </div>
        {url && <a className={cn(buttonVariants({ variant: 'ghost', size: 'xs' }), 'open-pdf')} href={url} target="_blank" rel="noreferrer" title="Open PDF in a new tab" aria-label="Open PDF in a new tab"><span>Open PDF</span><ArrowUpRight /></a>}
      </div>
      {error && <div className="preview-error" role="alert"><AlertTriangle size={16} /><div><strong>Could not compile the draft</strong><pre>{error}</pre></div></div>}
      <div className="preview-stage" ref={stage} aria-busy={busy}>
        {document ? <PdfPage key={url} document={document} page={page} zoom={zoom} available={width} /> : (
          <div className="preview-empty">
            <span className="empty-icon"><FileText size={30} strokeWidth={1.4} /></span>
            <h3>{url && loadError === url ? 'Preview unavailable' : busy ? 'Rendering your PDF' : 'No PDF preview yet'}</h3>
            <p>{url && loadError === url ? 'Open the PDF to view it in your browser.' : 'Your typeset document will appear here.'}</p>
            {!busy && !url && <Button variant="outline" size="sm" onClick={onCompile}>Compile draft</Button>}
          </div>
        )}
      </div>
    </section>
  );
}
