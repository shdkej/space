import { noteIndex } from "@/lib/note-map";

export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await noteIndex(), { headers: { "Cache-Control": "private, no-store" } }); }
  catch { return Response.json({ error: "Git 원본을 불러오지 못했어요." }, { status: 503 }); }
}
