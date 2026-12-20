import sharp from "sharp";
import { createWorker } from "tesseract.js";
import type { IdType } from "./kyc";

export async function scanKycDocument(file: File) {
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image to scan." };
  if (file.size > 4 * 1024 * 1024) return { error: "Image must be 4 MB or smaller." };
  if (file.type !== "image/jpeg" && file.type !== "image/png") return { error: "Choose a JPEG or PNG image." };

  const bytes = Buffer.from(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (!(file.type === "image/jpeg" ? jpeg : png)) return { error: "Choose a valid JPEG or PNG image." };
  const image = await sharp(bytes, { limitInputPixels: 12_000_000 })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  const worker = await createWorker("eng", undefined, { cacheMethod: "none" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { data: { text } } = await Promise.race([
      worker.recognize(image),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("OCR timed out")), 20_000);
      }),
    ]);
    const aadhaar = text.match(/\b\d{4}\s?\d{4}\s?\d{4}\b/)?.[0].replace(/\s+/g, "");
    const pan = text.match(/\b[A-Z]{5}\d{4}[A-Z]\b/)?.[0];
    const result: { idType: IdType; idNumber: string } | undefined = aadhaar
      ? { idType: "AADHAAR", idNumber: aadhaar }
      : pan ? { idType: "PAN", idNumber: pan } : undefined;
    return result ? { result } : { error: "No Aadhaar or PAN number found. Enter the ID manually." };
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}
