import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { publicCover } from "@/lib/parari/newsletter/publicCover";
import { paint, sizes } from "@/components/parari/newsletter/coverImage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let loaded = false;
function fonts() {
  if (loaded) return;
  for (const kind of ["Sans", "Serif"]) {
    for (const weight of ["400Regular", "700Bold"]) {
      const file = join(
        process.cwd(),
        "node_modules",
        "@expo-google-fonts",
        "noto-" + kind.toLowerCase() + "-jp",
        weight,
        "Noto" + kind + "JP_" + weight + ".ttf",
      );
      if (!GlobalFonts.registerFromPath(file, "Parari" + kind))
        throw Error("Missing cover font");
    }
  }
  loaded = true;
}
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};
export async function GET(
  request: Request,
  { params }: { params: Promise<{ book: string }> },
) {
  const { book } = await params;
  const q = new URL(request.url).searchParams;
  const format = q.get("format") ?? "og";
  if (format !== "og" && format !== "square" && format !== "portrait")
    return new Response(null, { status: 400, headers });
  const item = await publicCover(book, q.get("issue") ?? undefined);
  if (!item) return new Response(null, { status: 404, headers });
  const { image } = item;
  const bytes = image.src.startsWith("/")
    ? await readFile(join(process.cwd(), "public", image.src))
    : Buffer.from(image.src.split(",")[1], "base64");
  const bitmap = await loadImage(bytes);
  fonts();
  const [w, h] = sizes[format];
  const canvas = createCanvas(w, h);
  paint(
    canvas.getContext("2d") as unknown as CanvasRenderingContext2D,
    bitmap as unknown as HTMLImageElement,
    image,
    format,
    true,
  );
  return new Response(new Uint8Array(await canvas.encode("png")), {
    headers: {
      ...headers,
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=60, s-maxage=300",
    },
  });
}
