// Download a vault file as PNG, in the browser: images are re-encoded, PDFs give one PNG per page.
const MAX_PX = 2400; // render width cap: sharp but not huge

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("PNG failed"))), "image/png"));

export async function downloadPng(url: string, name: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("Could not open this file.");
  const buf = await r.arrayBuffer();
  const base = name.replace(/\.[^.]+$/, "");
  const c = document.createElement("canvas");

  if (new TextDecoder().decode(buf.slice(0, 4)) !== "%PDF") {
    const img = await createImageBitmap(new Blob([buf]));
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return save(await png(c), `${base}.png`);
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: Math.min(3, MAX_PX / p.getViewport({ scale: 1 }).width) });
    c.width = vp.width;
    c.height = vp.height;
    await p.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
    save(await png(c), doc.numPages > 1 ? `${base}-p${i}.png` : `${base}.png`);
  }
}
