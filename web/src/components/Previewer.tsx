import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { AlertTriangle, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, FileText, Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface PreviewerProps {
  url: string | null;
  pending: boolean;
  live: boolean;
  error: string | null;
  onCompile: () => void;
}

const zoomPresets = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const minZoom = 0.5;
const maxZoom = 4;
const pagePadding = 20;
const percent = (value: number) => `${Math.round(value * 100)}%`;

function PdfPage({ document, page, zoom, available, surface }: {
  document: PDFDocumentProxy; page: number; zoom: number; available: number; surface: Ref<HTMLDivElement>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [pdfPage, setPdfPage] = useState<PDFPageProxy | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void document.getPage(page).then((loadedPage) => {
      if (!cancelled) setPdfPage(loadedPage);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [document, page]);

  const base = pdfPage?.getViewport({ scale: 1 });
  const scale = base && available ? Math.max(1, available - 2 * pagePadding) / base.width * zoom : 0;
  useEffect(() => {
    if (!pdfPage || !scale) return;
    const container = host.current;
    let task: RenderTask | undefined;
    let cancelled = false;
    // Resize immediately using the current canvas; redraw once zooming or resizing settles.
    const timer = window.setTimeout(() => {
      const viewport = pdfPage.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2,
        Math.sqrt(12_000_000 / (viewport.width * viewport.height)),
        8192 / Math.max(viewport.width, viewport.height));
      const canvas = window.document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(viewport.height * pixelRatio));
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `PDF page ${page}. Open the PDF for selectable text.`);
      void (async () => {
        task = pdfPage.render({ canvas, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
        await task.promise;
        if (!cancelled) {
          container?.replaceChildren(canvas);
          setError(false);
        }
      })().catch(() => { if (!cancelled) setError(true); });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [pdfPage, page, scale]);

  return (
    <>
      <div className="pdf-sheet" style={{ padding: pagePadding }}>
        {base && scale > 0 && (
          <div className="pdf-surface" ref={surface} style={{ width: base.width * scale, height: base.height * scale }}>
            <div className="pdf-canvas" ref={host} />
          </div>
        )}
      </div>
      {error && <p className="preview-error" role="alert">Could not draw this page. Use Open PDF to view it.</p>}
    </>
  );
}

export function Previewer({ url, pending, live, error, onCompile }: PreviewerProps) {
  const pageTotalId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  const zoomAnchor = useRef<{ x: number; y: number; pageX: number; pageY: number } | null>(null);
  const [pdf, setPdf] = useState<{ url: string; document: PDFDocumentProxy } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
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
  const pageTotal = document?.numPages;
  const busy = pending || Boolean(url && !document && loadError !== url);
  const zoomLevel = zoom ?? 1;

  function changePage(next: number) {
    if (!document) return;
    const target = Math.max(1, Math.min(document.numPages, next));
    if (target === page) return;
    setPage(target);
    stage.current?.scrollTo({ top: 0, left: 0 });
  }

  const changeZoom = useCallback((next: number | null, point?: { x: number; y: number }) => {
    const target = next === null ? null : Math.max(minZoom, Math.min(maxZoom, next));
    if (target === zoom) return;
    const viewport = stage.current;
    const sheet = surface.current;
    if (viewport && sheet) {
      const bounds = viewport.getBoundingClientRect();
      const rect = sheet.getBoundingClientRect();
      const { x, y } = point ?? { x: bounds.left + viewport.clientWidth / 2, y: bounds.top + viewport.clientHeight / 2 };
      zoomAnchor.current = {
        x, y,
        pageX: Math.max(0, Math.min(1, (x - rect.left) / rect.width)),
        pageY: Math.max(0, Math.min(1, (y - rect.top) / rect.height)),
      };
    }
    setZoom(target);
  }, [zoom]);

  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    zoomAnchor.current = null;
    const viewport = stage.current;
    const rect = surface.current?.getBoundingClientRect();
    if (!anchor || !viewport || !rect) return;
    viewport.scrollBy({
      left: rect.left + anchor.pageX * rect.width - anchor.x,
      top: rect.top + anchor.pageY * rect.height - anchor.y,
      behavior: 'instant',
    });
  }, [zoom]);

  useEffect(() => {
    const viewport = stage.current;
    if (!viewport || !document) return;
    function wheel(event: WheelEvent) {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      changeZoom(zoomLevel * Math.exp(-event.deltaY * units / 300), { x: event.clientX, y: event.clientY });
    }
    viewport.addEventListener('wheel', wheel, { passive: false });
    return () => viewport.removeEventListener('wheel', wheel);
  }, [changeZoom, document, zoomLevel]);

  return (
    <section className="pane preview-pane" aria-label="PDF preview">
      <div className="pane-head">
        <h2><FileText size={15} aria-hidden /> PDF preview</h2>
        <span className="live-label"><span className={live ? 'live-dot on' : 'live-dot'} aria-hidden />{live ? 'Live' : 'Manual'}</span>
      </div>
      <div className="preview-tools">
        <div className="preview-controls" role="group" aria-label="PDF page controls">
          <Button variant="ghost" size="icon-xs" title="Previous page" aria-label="Previous page" disabled={!document || page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft /></Button>
          <div className="page-count">
            <Input key={document ? page : 'empty'} type="text" inputMode="numeric" defaultValue={document ? page : undefined}
              style={{ width: `${Math.max(2, String(pageTotal ?? 1).length)}ch` }}
              placeholder="—" aria-label="Page number" aria-describedby={pageTotalId} title="Go to page"
              autoComplete="off" disabled={!document}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={(event) => {
                const input = event.currentTarget;
                const value = input.value.trim();
                if (/^\d+$/.test(value)) changePage(Number(value));
                input.value = String(page);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
                if (event.key === 'Escape') {
                  event.currentTarget.value = String(page);
                  event.currentTarget.blur();
                }
              }}
            />
            <span aria-hidden="true" className="page-total">/ {pageTotal ?? '—'}</span>
            <span className="sr-only" id={pageTotalId}>{pageTotal ? `of ${pageTotal} pages` : 'No pages loaded'}</span>
          </div>
          <Button variant="ghost" size="icon-xs" title="Next page" aria-label="Next page" disabled={!document || page >= document.numPages} onClick={() => changePage(page + 1)}><ChevronRight /></Button>
        </div>
        <div className="preview-controls" role="group" aria-label="PDF zoom controls">
          <Button variant="ghost" size="icon-xs" title="Zoom out (−)" aria-label="Zoom out" disabled={!document || zoomLevel <= minZoom} onClick={() => changeZoom(zoomLevel / 1.25)}><Minus /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="xs" />} disabled={!document} className="zoom-level"
              title="Zoom level (relative to fit width)" aria-label={`Zoom level: ${zoom === null ? 'Fit width' : percent(zoom)}`}>
              {zoom === null ? <span>Fit<span className="fit-width-label"> width</span></span> : percent(zoom)}
              <ChevronDown aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-32">
              <DropdownMenuRadioGroup value={zoom === null ? 'fit' : String(zoom)}
                onValueChange={(value) => changeZoom(value === 'fit' ? null : Number(value))}>
                <DropdownMenuRadioItem value="fit" closeOnClick>Fit width</DropdownMenuRadioItem>
                <DropdownMenuSeparator />
                {zoomPresets.map((level) => (
                  <DropdownMenuRadioItem key={level} value={String(level)} closeOnClick>{percent(level)}</DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="icon-xs" title="Zoom in (+)" aria-label="Zoom in" disabled={!document || zoomLevel >= maxZoom} onClick={() => changeZoom(zoomLevel * 1.25)}><Plus /></Button>
        </div>
        {url && <a className={cn(buttonVariants({ variant: 'ghost', size: 'xs' }), 'open-pdf')} href={url} target="_blank" rel="noreferrer" title="Open PDF in a new tab" aria-label="Open PDF in a new tab"><span>Open PDF</span><ArrowUpRight /></a>}
      </div>
      {error && <div className="preview-error" role="alert"><AlertTriangle size={16} /><div><strong>Could not compile the draft</strong><pre>{error}</pre></div></div>}
      <div className="preview-stage" ref={stage} aria-busy={busy} data-ready={document ? '' : undefined}
        tabIndex={document ? 0 : undefined} role="region" aria-label="PDF page viewer"
        aria-keyshortcuts="PageUp PageDown Home End + - 0"
        onKeyDown={(event) => {
          if (!document || event.ctrlKey || event.metaKey || event.altKey) return;
          switch (event.key) {
            case 'PageUp': changePage(page - 1); break;
            case 'PageDown': changePage(page + 1); break;
            case 'Home': changePage(1); break;
            case 'End': changePage(document.numPages); break;
            case '+': case '=': changeZoom(zoomLevel * 1.25); break;
            case '-': changeZoom(zoomLevel / 1.25); break;
            case '0': changeZoom(null); break;
            default: return;
          }
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          if (!document || event.pointerType === 'touch' || event.button !== 0 || drag.current) return;
          const viewport = event.currentTarget;
          if (event.target === viewport) return;
          event.preventDefault();
          viewport.focus({ preventScroll: true });
          viewport.setPointerCapture(event.pointerId);
          viewport.dataset.panning = '';
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.id !== event.pointerId) return;
          event.currentTarget.scrollTo({ left: start.left + start.x - event.clientX, top: start.top + start.y - event.clientY });
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          drag.current = null;
          delete event.currentTarget.dataset.panning;
        }}
      >
        {document ? <PdfPage key={`${url}-${page}`} document={document} page={page} zoom={zoomLevel} available={width} surface={surface} /> : (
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
