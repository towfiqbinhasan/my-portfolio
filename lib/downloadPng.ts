import { parsePages } from "@/lib/pages";

// Download a vault file as PNG, in the browser: images are re-encoded, PDFs give one PNG per page.
const MAX_PX = 2400; // render width cap: sharp but not huge

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

type Orientation = "portrait" | "landscape";

// Place the picture, scaled to fit and centred, on a white A4-shaped canvas.
function onA4(src: HTMLCanvasElement, o: Orientation) {
  const long = Math.max(src.width, src.height);
  const short = Math.round(long / Math.SQRT2); // A4 ratio is 1:√2
  const out = document.createElement("canvas");
  [out.width, out.height] = o === "landscape" ? [long, short] : [short, long];
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  const k = Math.min(out.width / src.width, out.height / src.height);
  const [w, h] = [src.width * k, src.height * k];
  ctx.drawImage(src, (out.width - w) / 2, (out.height - h) / 2, w, h);
  return out;
}

const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("PNG failed"))), "image/png"));

export async function downloadPng(url: string, name: string, o?: Orientation, pages?: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("Could not open this file.");
  const buf = await r.arrayBuffer();
  const base = name.replace(/\.[^.]+$/, "") + (o ? `-${o}` : "");
  const out = (c: HTMLCanvasElement) => png(o ? onA4(c, o) : c);
  const c = document.createElement("canvas");

  if (new TextDecoder().decode(buf.slice(0, 4)) !== "%PDF") {
    const img = await createImageBitmap(new Blob([buf]));
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return save(await out(c), `${base}.png`);
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const pick = parsePages(pages, doc.numPages);
  if (!pick) throw new Error(`This PDF has ${doc.numPages} page${doc.numPages > 1 ? "s" : ""}.`);
  for (const i of pick.map((n) => n + 1)) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: Math.min(3, MAX_PX / p.getViewport({ scale: 1 }).width) });
    c.width = vp.width;
    c.height = vp.height;
    await p.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
    save(await out(c), doc.numPages > 1 ? `${base}-p${i}.png` : `${base}.png`);
  }
}
