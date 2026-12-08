"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { FiChevronLeft, FiChevronRight, FiImage, FiFileText, FiMaximize } from "react-icons/fi";
import { ghostBtn } from "@/components/admin/ui";

// Rect as fractions (0..1) of the shown page, so it is independent of render size.
type Rect = { x: number; y: number; w: number; h: number };
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const MAX_PX = 2400; // render width cap: sharp PNGs without huge canvases

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Pick a part of a PDF page or an image and download just that part as PNG or PDF.
export default function CutTool({ url, name }: { url: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [pdf, setPdf] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [rotated, setRotated] = useState(false);
  const [rect, setRect] = useState<Rect>(FULL);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const scaleRef = useRef(1);
  const base = name.replace(/\.[^.]+$/, "");

  // Load the file once; PDFs go through pdf.js, anything else is treated as an image.
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error();
        const buf = await r.arrayBuffer();
        if (dead) return;
        setBytes(buf);
        if (new TextDecoder().decode(buf.slice(0, 4)) === "%PDF") {
          const pdfjs = await import("pdfjs-dist");
          pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
          // pdf.js takes ownership of the buffer it gets, so hand it a copy.
          const doc = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
          if (!dead) setPdf(doc);
        } else {
          const img = await createImageBitmap(new Blob([buf]));
          const c = canvas.current!;
          c.width = img.width;
          c.height = img.height;
          c.getContext("2d")!.drawImage(img, 0, 0);
        }
      } catch {
        if (!dead) setErr("Could not open this file.");
      }
    })();
    return () => {
      dead = true;
    };
  }, [url]);

  // Render the chosen PDF page.
  useEffect(() => {
    if (!pdf) return;
    let task: { cancel: () => void } | undefined;
    pdf.getPage(page).then((p) => {
      const scale = Math.min(3, MAX_PX / p.getViewport({ scale: 1 }).width);
      const vp = p.getViewport({ scale });
      scaleRef.current = scale;
      const c = canvas.current!;
      c.width = vp.width;
      c.height = vp.height;
      setRotated(p.rotate % 360 !== 0);
      const t = p.render({ canvasContext: c.getContext("2d")!, viewport: vp });
      task = t;
      t.promise.catch(() => {});
    });
    return () => task?.cancel();
  }, [pdf, page]);

  const at = (e: React.PointerEvent) => {
    const b = canvas.current!.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) };
  };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = at(e);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = drag.current;
    if (!s) return;
    const p = at(e);
    setRect({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const onUp = () => {
    drag.current = null;
    setRect((r) => (r.w < 0.01 || r.h < 0.01 ? FULL : r)); // a click, not a drag: back to full page
  };

  function cropCanvas() {
    const c = canvas.current!;
    const out = document.createElement("canvas");
    const [sx, sy] = [Math.round(rect.x * c.width), Math.round(rect.y * c.height)];
    out.width = Math.max(1, Math.round(rect.w * c.width));
    out.height = Math.max(1, Math.round(rect.h * c.height));
    out.getContext("2d")!.drawImage(c, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }
  const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no()), "image/png"));
  const suffix = pdf ? `-p${page}` : "";

  async function downloadPng() {
    save(await png(cropCanvas()), `${base}${suffix}-cut.png`);
  }

  async function downloadPdf() {
    setBusy(true);
    try {
      const out = await PDFDocument.create();
      if (pdf && bytes && !rotated) {
        // Vector cut: copy the page and shrink its visible box, so text stays sharp.
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const [p] = await out.copyPages(src, [page - 1]);
        const mb = p.getMediaBox();
        const box = [mb.x + rect.x * mb.width, mb.y + (1 - rect.y - rect.h) * mb.height, rect.w * mb.width, rect.h * mb.height] as const;
        p.setMediaBox(...box);
        p.setCropBox(...box);
        out.addPage(p);
      } else {
        // Images (and rotated PDF pages): place the cut picture on a page of the same shape.
        const c = cropCanvas();
        const img = await out.embedPng(await (await png(c)).arrayBuffer());
        const s = pdf ? 1 / scaleRef.current : 0.75; // canvas px -> PDF points (PDF: undo render scale; image: 96 dpi)
        out.addPage([c.width * s, c.height * s]).drawImage(img, { x: 0, y: 0, width: c.width * s, height: c.height * s });
      }
      save(new Blob([(await out.save()) as BlobPart], { type: "application/pdf" }), `${base}${suffix}-cut.pdf`);
    } catch {
      setErr("Could not make the PDF.");
    } finally {
      setBusy(false);
    }
  }

  const full = rect === FULL;
  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-gray-300">
        {pdf && pdf.numPages > 1 && (
          <span className="inline-flex items-center gap-1">
            <button className={ghostBtn} disabled={page <= 1} onClick={() => (setPage(page - 1), setRect(FULL))} aria-label="Previous page">
              <FiChevronLeft />
            </button>
            Page {page} / {pdf.numPages}
            <button className={ghostBtn} disabled={page >= pdf.numPages} onClick={() => (setPage(page + 1), setRect(FULL))} aria-label="Next page">
              <FiChevronRight />
            </button>
          </span>
        )}
        <span className="text-gray-400">{full ? "Drag on the page to pick a part" : "Part selected"}</span>
        {!full && (
          <button className={ghostBtn} onClick={() => setRect(FULL)}>
            <FiMaximize /> Whole page
          </button>
        )}
        <button className={ghostBtn} onClick={downloadPng} disabled={!bytes}>
          <FiImage /> Download PNG
        </button>
        <button className={ghostBtn} onClick={downloadPdf} disabled={!bytes || busy}>
          <FiFileText /> {busy ? "Making…" : "Download PDF"}
        </button>
      </div>
      {err && <p className="text-center text-sm text-red-300">{err}</p>}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto">
        <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-lg touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
          <canvas ref={canvas} className="block max-h-[calc(100dvh-160px)] max-w-full cursor-crosshair rounded-lg bg-white" />
          {!full && (
            <div
              className="pointer-events-none absolute border-2 border-sky-400 shadow-[0_0_0_9999px_rgba(2,8,23,0.6)]"
              style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
