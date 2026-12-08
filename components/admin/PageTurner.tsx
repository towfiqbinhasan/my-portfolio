"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiRotateCcw, FiRotateCw, FiSave } from "react-icons/fi";
import { adminFetch, btn, ghostBtn } from "@/components/admin/ui";

type Page = { url: string; w: number; h: number; rot: number }; // thumbnail drawn unturned; rot = saved turn

// Turn each PDF page vertical or horizontal, then save it into the stored file.
export default function PageTurner({ url, path, onSaved }: { url: string; path: string; onSaved: () => void }) {
  const [pages, setPages] = useState<Page[] | null>(null);
  const [rots, setRots] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [original, setOriginal] = useState<number[]>([]);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error();
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const doc = await pdfjs.getDocument({ data: await r.arrayBuffer() }).promise;
        const out: Page[] = [];
        for (let i = 1; i <= doc.numPages && !dead; i++) {
          const p = await doc.getPage(i);
          const base = p.getViewport({ scale: 1, rotation: 0 });
          const vp = p.getViewport({ scale: 1200 / Math.max(base.width, base.height), rotation: 0 });
          const c = document.createElement("canvas");
          c.width = vp.width;
          c.height = vp.height;
          await p.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
          out.push({ url: c.toDataURL("image/jpeg", 0.9), w: base.width, h: base.height, rot: p.rotate % 360 });
        }
        if (dead) return;
        setOriginal(out.map((p) => p.rot));
        setPages(out);
        setRots(out.map((p) => p.rot));
      } catch {
        if (!dead) setErr("Could not open this PDF.");
      }
    })();
    return () => {
      dead = true;
    };
  }, [url]);

  const turn = (i: number, by: number) => setRots((r) => r.map((x, j) => (j === i ? (x + by + 360) % 360 : x)));
  const changed = rots.some((r, i) => r !== original[i]);

  async function save() {
    setBusy(true);
    try {
      await adminFetch("/api/admin/docs", () => location.reload(), "PATCH", { path, rotations: rots });
      toast.success("Saved. View now shows the new turn.");
      setOriginal(rots);
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (err) return <p className="text-sm text-red-300">{err}</p>;
  if (!pages) return <p className="text-sm text-gray-400">Loading pages…</p>;
  return (
    <div className="flex h-full w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-gray-400">
        Turn each page with ↺ ↻, then save.
        <button className={btn} onClick={save} disabled={!changed || busy}>
          <FiSave /> {busy ? "Saving…" : "Save"}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-wrap content-start justify-center gap-5 overflow-auto p-1">
        {pages.map((p, i) => {
          const r = rots[i];
          const wide = r % 180 === 0 ? p.w > p.h : p.h > p.w;
          return (
            <div key={i} className="flex w-[min(100%,640px)] flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex aspect-square w-full max-w-[min(100%,62vh)] items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element -- local rendered thumbnail */}
                <img src={p.url} alt={`Page ${i + 1}`} className="bg-white shadow-lg transition-transform duration-300" style={{ width: `${(p.w / Math.max(p.w, p.h)) * 96}%`, height: `${(p.h / Math.max(p.w, p.h)) * 96}%`, transform: `rotate(${r}deg)` }} />
              </div>
              <p className="text-sm text-gray-300">
                Page {i + 1} · <span className="text-sky-300">{wide ? "Horizontal" : "Vertical"}</span>
              </p>
              <div className="flex gap-2">
                <button className={ghostBtn} onClick={() => turn(i, -90)} aria-label={`Turn page ${i + 1} left`}>
                  <FiRotateCcw /> Left
                </button>
                <button className={ghostBtn} onClick={() => turn(i, 90)} aria-label={`Turn page ${i + 1} right`}>
                  <FiRotateCw /> Right
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
