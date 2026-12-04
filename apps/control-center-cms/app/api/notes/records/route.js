import { getServiceClient } from "@/lib/supabase";
import { noteIndex } from "@/lib/note-map";

export const dynamic = "force-dynamic";
const bucket = () => getServiceClient().storage.from("control-center-note-map");
const idPattern = /^[a-f0-9]{24}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const usageCache = new Map();
function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}
async function readRecords() {
  const store = bucket(), records = {};
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await store.list("records", { limit: pageSize, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw error;
    for (let start = 0; start < data.length; start += 12) {
      await Promise.all(data.slice(start, start + 12).map(async file => {
        const [id, type, event] = file.name.split("_");
        if (!idPattern.test(id)) return;
        const record = records[id] ??= { picked: false, uses: [] };
        if (type === "pick") { record.picked = true; return; }
        if (type !== "use" || !uuidPattern.test(event || "")) return;
        let use = usageCache.get(file.name);
        if (!use) {
          const result = await store.download("records/" + file.name);
          if (result.error) throw result.error;
          use = { where: JSON.parse(await result.data.text()).where, date: file.created_at };
          usageCache.set(file.name, use);
        }
        record.uses.push(use);
      }));
    }
    if (data.length < pageSize) break;
  }
  for (const r of Object.values(records)) {
    r.uses.sort((a,b) => a.date.localeCompare(b.date));
    if (r.uses.length) r.picked = false;
  }
  return records;
}
export async function GET() {
  try { return json(await readRecords()); }
  catch { return json({error:"공유 기록을 불러오지 못했어요."},503); }
}
export async function POST(request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({error:"JSON 요청이 필요합니다."},415);
  let input;
  try { input = await request.json(); } catch { return json({error:"잘못된 요청입니다."},400); }
  if (!idPattern.test(input?.id || "")) return json({error:"메모를 확인해 주세요."},400);
  try {
    const index = await noteIndex();
    if (!index.entries.some(c=>c.notes.some(n=>n.groups.some(g=>g.items.some(m=>m.id===input.id))))) return json({error:"원본에서 메모를 찾을 수 없어요."},404);
    const store = bucket(), prefix = "records/" + input.id + "_";
    let result;
    if (typeof input.picked === "boolean") {
      result = input.picked ? await store.upload(prefix+"pick", "{}", {contentType:"application/json",upsert:true}) : await store.remove([prefix+"pick"]);
    } else if (typeof input.where === "string" && input.where.trim() && input.where.length <= 2000 && uuidPattern.test(input.event || "")) {
      result = await store.upload(prefix+"use_"+input.event, JSON.stringify({where:input.where.trim()}), {contentType:"application/json"});
      if (String(result.error?.statusCode)==="409") result={error:null};
    } else return json({error:"사용한 문서 제목이나 링크를 입력해 주세요."},400);
    if (result.error) throw result.error;
    return json({ saved: true });
  } catch { return json({error:"공유 기록을 저장하지 못했어요."},503); }
}
