import { PDFDocument, degrees } from "pdf-lib";

// Uploaded PDFs show sideways (landscape): every upright page is turned 90° to the left.
// Non-PDFs, already-landscape PDFs and unreadable PDFs are returned unchanged.
export async function landscapePdf(file: File): Promise<File> {
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return file;
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer());
    let changed = false;
    for (const p of doc.getPages()) {
      const r = p.getRotation().angle;
      const { width, height } = p.getSize();
      const upright = r % 180 === 0 ? height > width : width > height; // as shown, after any existing rotation
      if (upright) {
        p.setRotation(degrees((r + 270) % 360));
        changed = true;
      }
    }
    if (!changed) return file;
    return new File([(await doc.save()) as BlobPart], file.name, { type: "application/pdf" });
  } catch {
    return file; // e.g. encrypted: keep the original rather than fail the upload
  }
}
