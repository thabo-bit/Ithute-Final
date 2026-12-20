import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ClipboardList,
  Loader2,
  Bookmark,
  BookmarkCheck,
  AlertCircle,
  BookOpen,
  ScrollText,
  Maximize2,
  Minimize2,
} from 'lucide-react';

// Configure bundled Vite worker so PDF rendering works offline and inside iframes with zero CDN calls
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface DocumentViewerProps {
  url: string;
  fileName?: string;
  title: string;
  kind?: 'paper' | 'memo' | 'document';
  isImage?: boolean;
  isPdf?: boolean;
  /** Initial or externally controlled page (e.g., Resume at Page / bookmark / chapter jump). */
  page?: number;
  onPageChange?: (page: number, totalPages: number) => void;
  bookmarkedPages?: number[];
  onBookmarkPage?: (page: number) => void;
  /** Expands viewer height when modal is in fullscreen/expanded mode. */
  expanded?: boolean;
  onToggleExpand?: () => void;
}

type ViewMode = 'single' | 'scroll';

function isSameOriginOrApiUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return true;
  if (url.includes('/api/')) return true;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoom: number;
  rotation: number;
  isScrollMode: boolean;
  onVisible?: (pageNumber: number) => void;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoom,
  rotation,
  isScrollMode,
  onVisible,
}: PdfPageCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(!isScrollMode || pageNumber <= 2);
  const [rendering, setRendering] = useState(false);
  const [pageSize, setPageSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    if (!isScrollMode) {
      setInView(true);
      return;
    }
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (entry.intersectionRatio >= 0.45) {
              onVisible?.(pageNumber);
            }
          }
        }
      },
      { rootMargin: '320px 0px', threshold: [0, 0.45] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isScrollMode, pageNumber, onVisible]);

  useEffect(() => {
    if (!inView || containerWidth < 120) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const draw = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseRotation = (page.rotate + rotation) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation: baseRotation });
        const horizontalPadding = containerWidth < 500 ? 12 : 28;
        const usableWidth = Math.max(220, containerWidth - horizontalPadding);
        const fitScale = usableWidth / baseViewport.width;
        const targetScale = Math.max(0.4, Math.min(fitScale * zoom, 3.5));

        const viewport = page.getViewport({ scale: targetScale, rotation: baseRotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const cssW = Math.floor(viewport.width);
        const cssH = Math.floor(viewport.height);
        setPageSize({ w: cssW, h: cssH });

        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cssW, cssH);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        await renderTask.promise;
      } catch (err) {
        // Ignore cancelled render tasks when user flips pages or zooms rapidly
        const name = (err as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          // Leave canvas quiet; parent handles document-level failures
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void draw();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom, rotation, inView]);

  return (
    <div
      ref={wrapperRef}
      data-page={pageNumber}
      className="relative flex flex-col items-center justify-center mx-auto shrink-0"
      style={
        pageSize
          ? { minHeight: `${pageSize.h}px` }
          : { minHeight: containerWidth < 500 ? '360px' : '540px', width: '100%' }
      }
    >
      <div className="relative bg-white rounded-lg shadow-[0_2px_12px_rgba(15,23,42,0.08)] border border-slate-200/80 overflow-hidden max-w-full">
        <canvas ref={canvasRef} className="block max-w-none" />
        {rendering && !pageSize && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/85">
            <Loader2 className="w-5 h-5 text-[#2457A6] animate-spin" />
          </div>
        )}
      </div>
      {isScrollMode && (
        <span className="mt-1.5 text-[11px] font-medium text-slate-500 tabular-nums">
          Page {pageNumber}
        </span>
      )}
    </div>
  );
}

export function DocumentViewer({
  url,
  fileName,
  title,
  kind = 'document',
  isImage,
  isPdf,
  page: controlledPage,
  onPageChange,
  bookmarkedPages = [],
  onBookmarkPage,
  expanded = false,
  onToggleExpand,
}: DocumentViewerProps) {
  const detectedIsImage =
    isImage ?? /\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(`${url} ${fileName || ''}`);
  const detectedIsPdf =
    !detectedIsImage && (isPdf ?? /\.pdf(\?|$)/i.test(`${url} ${fileName || ''}`));

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(Math.max(1, controlledPage || 1));
  const [pageInput, setPageInput] = useState(String(Math.max(1, controlledPage || 1)));
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(760);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPropPageRef = useRef<number | undefined>(controlledPage);

  const accentText = kind === 'memo' ? 'text-[#0F766E]' : 'text-[#2457A6]';
  const accentSoftBg = kind === 'memo' ? 'bg-[#E8F7F5] text-[#0F766E] hover:bg-[#D4F0EB]' : 'bg-[#EBF2FC] text-[#2457A6] hover:bg-blue-100';

  // Keep viewer synced when parent jumps to a bookmark or chapter
  useEffect(() => {
    if (!controlledPage || controlledPage === lastPropPageRef.current) return;
    lastPropPageRef.current = controlledPage;
    const clamped = totalPages > 0 ? Math.max(1, Math.min(controlledPage, totalPages)) : Math.max(1, controlledPage);
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    if (viewMode === 'scroll' && viewportRef.current) {
      const target = viewportRef.current.querySelector<HTMLElement>(`[data-page="${clamped}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [controlledPage, totalPages, viewMode]);

  // Measure available container width for responsive mobile-first Fit-Width scaling
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF binary via fetch (cookie-safe for backend files, graceful fallback on CORS)
  useEffect(() => {
    if (!detectedIsPdf || !url) {
      setPdfDoc(null);
      setTotalPages(0);
      setLoadError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    const abortController = new AbortController();

    const loadPdf = async () => {
      setLoading(true);
      setLoadError(null);
      setPdfDoc(null);
      setTotalPages(0);
      setZoom(1);
      setRotation(0);

      try {
        const cleanUrl = url.split('#')[0];
        const useCreds = isSameOriginOrApiUrl(cleanUrl);
        const res = await fetch(cleanUrl, {
          credentials: useCreds ? 'include' : 'omit',
          headers: { Accept: 'application/pdf,*/*' },
          signal: abortController.signal,
        });
        if (!res.ok) {
          throw new Error(
            res.status === 401 || res.status === 403
              ? 'Please sign in again or open the document in a new tab.'
              : `Could not load this PDF (${res.status}).`
          );
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        const data = new Uint8Array(buffer);
        loadingTask = pdfjsLib.getDocument({ data });
        const loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        const initial = Math.max(1, Math.min(controlledPage || 1, loadedDoc.numPages));
        setCurrentPage(initial);
        setPageInput(String(initial));
        lastPropPageRef.current = initial;
        onPageChange?.(initial, loadedDoc.numPages);
      } catch (err) {
        if (cancelled || (err as { name?: string })?.name === 'AbortError') return;
        const rawMsg = err instanceof Error ? err.message : '';
        const isNetworkOrCors =
          rawMsg.toLowerCase().includes('failed to fetch') ||
          rawMsg.toLowerCase().includes('networkerror');
        setLoadError(
          isNetworkOrCors
            ? 'This external link blocked inline preview. Tap Open Full Tab or Download to view it.'
            : rawMsg || 'Unable to preview this PDF inline.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPdf();
    return () => {
      cancelled = true;
      abortController.abort();
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, detectedIsPdf]);

  const goToPage = useCallback(
    (nextRaw: number) => {
      if (totalPages <= 0) return;
      const clamped = Math.max(1, Math.min(nextRaw, totalPages));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      lastPropPageRef.current = clamped;
      onPageChange?.(clamped, totalPages);

      if (viewMode === 'scroll' && viewportRef.current) {
        const target = viewportRef.current.querySelector<HTMLElement>(`[data-page="${clamped}"]`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [totalPages, onPageChange, viewMode]
  );

  const handleVisiblePage = useCallback(
    (pg: number) => {
      setCurrentPage((prev) => {
        if (prev === pg) return prev;
        setPageInput(String(pg));
        lastPropPageRef.current = pg;
        onPageChange?.(pg, totalPages);
        return pg;
      });
    },
    [onPageChange, totalPages]
  );

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (viewMode !== 'single' || zoom > 1.05 || !e.touches[0]) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || !e.changedTouches[0] || totalPages <= 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 55 && Math.abs(dy) < 42) {
      if (dx < 0 && currentPage < totalPages) goToPage(currentPage + 1);
      if (dx > 0 && currentPage > 1) goToPage(currentPage - 1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (!detectedIsPdf || totalPages <= 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goToPage(currentPage - 1);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))));
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))));
    }
  };

  const pageList = useMemo(
    () => (viewMode === 'scroll' ? Array.from({ length: totalPages }, (_, i) => i + 1) : [currentPage]),
    [viewMode, totalPages, currentPage]
  );

  const isCurrentBookmarked = bookmarkedPages.includes(currentPage);
  const viewerHeightClass = expanded
    ? 'h-[68vh] sm:h-[74vh] min-h-[420px]'
    : 'h-[58vh] sm:h-[64vh] min-h-[380px]';

  const displayName =
    fileName ||
    (kind === 'memo'
      ? 'Memorandum Document'
      : detectedIsPdf
      ? 'PDF Document'
      : detectedIsImage
      ? 'Image Resource'
      : title);

  const zoomLabel = Math.abs(zoom - 1) < 0.03 ? 'Fit' : `${Math.round(zoom * 100)}%`;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="rounded-xl border border-slate-200 bg-white overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2457A6]/30 flex flex-col"
    >
      {/* Top File Header */}
      <div className="px-3 sm:px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {detectedIsImage ? (
            <ImageIcon className="w-4 h-4 text-[#0F766E] shrink-0" />
          ) : kind === 'memo' ? (
            <ClipboardList className="w-4 h-4 text-[#0F766E] shrink-0" />
          ) : (
            <FileText className="w-4 h-4 text-[#2457A6] shrink-0" />
          )}
          <span className="text-xs font-semibold text-[#26334A] truncate">{displayName}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[#26334A] text-xs font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              title={expanded ? 'Exit expanded view' : 'Expand viewer'}
              aria-label={expanded ? 'Exit expanded view' : 'Expand viewer'}
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{expanded ? 'Compact' : 'Expand'}</span>
            </button>
          )}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[#26334A] text-xs font-medium hover:bg-slate-50 whitespace-nowrap"
            title="Open in new tab"
            aria-label="Open in new tab"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Open</span>
          </a>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            download={fileName || undefined}
            className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${accentSoftBg}`}
            title="Download file"
            aria-label="Download file"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>
        </div>
      </div>

      {/* Custom PDF / Image Control Toolbar */}
      {(detectedIsImage || (detectedIsPdf && pdfDoc && totalPages > 0)) && (
        <div className="px-2.5 sm:px-4 py-2 bg-[#F6F8FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          {/* Page Controls (PDF only) */}
          {detectedIsPdf && totalPages > 0 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous page"
                className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-[#26334A] flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <form onSubmit={handlePageInputSubmit} className="inline-flex items-center gap-1 px-1">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Current page"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed)) goToPage(parsed);
                    else setPageInput(String(currentPage));
                  }}
                  className="w-10 h-8 rounded-lg border border-slate-200 bg-white text-center text-xs font-semibold text-[#26334A] tabular-nums focus:outline-none focus:border-[#2457A6]"
                />
                <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  / {totalPages}
                </span>
              </form>
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                aria-label="Next page"
                className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-[#26334A] flex items-center justify-center hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-500 px-1">Image preview</span>
          )}

          {/* Zoom, Rotate, View Mode & Bookmark */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                aria-label="Zoom out"
                className="h-8 w-8 flex items-center justify-center text-[#26334A] hover:bg-slate-50 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset to fit width"
                className="h-8 px-2 text-xs font-semibold text-[#26334A] hover:bg-slate-50 tabular-nums cursor-pointer min-w-[44px] border-x border-slate-100"
              >
                {zoomLabel}
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
                aria-label="Zoom in"
                className="h-8 w-8 flex items-center justify-center text-[#26334A] hover:bg-slate-50 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              aria-label="Rotate page"
              title="Rotate 90°"
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white text-[#26334A] flex items-center justify-center hover:bg-slate-50 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {detectedIsPdf && totalPages > 1 && (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => setViewMode('single')}
                  title="Single page view"
                  aria-label="Single page view"
                  className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    viewMode === 'single' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Page</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('scroll')}
                  title="Continuous scroll view"
                  aria-label="Continuous scroll view"
                  className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    viewMode === 'scroll' ? 'bg-white text-[#2457A6] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Scroll</span>
                </button>
              </div>
            )}

            {detectedIsPdf && onBookmarkPage && (
              <button
                type="button"
                onClick={() => onBookmarkPage(currentPage)}
                title={isCurrentBookmarked ? 'Page bookmarked' : 'Bookmark this page'}
                aria-label={isCurrentBookmarked ? 'Page bookmarked' : 'Bookmark this page'}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  isCurrentBookmarked
                    ? 'border-[#25A89A] bg-[#E8F7F5] text-[#0F766E]'
                    : 'border-slate-200 bg-white text-[#26334A] hover:bg-slate-50'
                }`}
              >
                {isCurrentBookmarked ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{isCurrentBookmarked ? 'Saved' : 'Bookmark'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reading Canvas */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative bg-[#EEF2F7] overflow-auto ${
          detectedIsPdf || detectedIsImage ? viewerHeightClass : 'py-10 px-4'
        }`}
      >
        {/* PDF Loading State */}
        {detectedIsPdf && loading && (
          <div className="h-full min-h-[280px] flex flex-col items-center justify-center gap-2.5 px-6 text-center">
            <Loader2 className={`w-7 h-7 animate-spin ${accentText}`} />
            <p className="text-sm font-medium text-[#26334A]">Loading document...</p>
            <p className="text-xs text-slate-500">Preparing crisp mobile-ready pages.</p>
          </div>
        )}

        {/* PDF Error / External CORS Fallback */}
        {detectedIsPdf && !loading && loadError && (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="h-11 w-11 rounded-full bg-white border border-slate-200 flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-amber-600" />
            </div>
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-semibold text-[#26334A]">Open document directly</p>
              <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Tab</span>
              </a>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                download={fileName || undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-[#26334A] text-xs font-semibold hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download File</span>
              </a>
            </div>
          </div>
        )}

        {/* Rendered PDF Pages */}
        {detectedIsPdf && !loading && !loadError && pdfDoc && totalPages > 0 && (
          <div className="py-3 sm:py-5 px-1.5 sm:px-4 flex flex-col items-center gap-4 min-w-full w-max">
            {pageList.map((pg) => (
              <PdfPageCanvas
                key={`${url}-${pg}`}
                pdfDoc={pdfDoc}
                pageNumber={pg}
                containerWidth={containerWidth}
                zoom={zoom}
                rotation={rotation}
                isScrollMode={viewMode === 'scroll'}
                onVisible={handleVisiblePage}
              />
            ))}
          </div>
        )}

        {/* Custom Image Viewer */}
        {detectedIsImage && (
          <div className="min-h-full flex items-center justify-center p-3 sm:p-5">
            <img
              src={url}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="rounded-lg bg-white shadow-sm border border-slate-200 transition-transform duration-150 origin-center"
              style={{
                maxWidth: zoom <= 1 ? '100%' : 'none',
                width: zoom > 1 ? `${Math.round(zoom * 100)}%` : 'auto',
                transform: `rotate(${rotation}deg)`,
              }}
            />
          </div>
        )}

        {/* Non-PDF / Office File Fallback Card */}
        {!detectedIsPdf && !detectedIsImage && (
          <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-3">
            <div className="h-12 w-12 rounded-xl bg-[#EBF2FC] text-[#2457A6] flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#26334A] break-words">{displayName}</p>
              <p className="text-xs text-slate-500">
                Download or open this file to view it in its native app.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2457A6] text-white text-xs font-semibold hover:bg-[#1D4687]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open File</span>
              </a>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                download={fileName || undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-[#26334A] text-xs font-semibold hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Thumb-Friendly Mobile Bottom Page Bar */}
      {detectedIsPdf && pdfDoc && totalPages > 1 && (
        <div className="sm:hidden px-3 py-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="flex-1 h-10 rounded-xl border border-slate-200 bg-[#F6F8FC] text-[#26334A] text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 active:bg-slate-200 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="px-2 text-xs font-semibold text-[#26334A] tabular-nums whitespace-nowrap">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className="flex-1 h-10 rounded-xl bg-[#2457A6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 active:bg-[#1D4687] cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
