import { NextRequest, NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { readLimitedBody } from "@/lib/request-body";
import { scanKycDocument } from "@/lib/kyc-ocr";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!await getAdmin()) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await readLimitedBody(request, 4 * 1024 * 1024 + 16_384);
    const file = (await body.formData().catch(() => null))?.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image to scan." }, { status: 400 });
    const { result, error } = await scanKycDocument(file);
    if (!result) return NextResponse.json({ error }, { status: 400 });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof RangeError) return NextResponse.json({ error: "Image must be 4 MB or smaller." }, { status: 413 });
    return NextResponse.json({ error: "Could not read this image. Enter the ID manually." }, { status: 503 });
  }
}
