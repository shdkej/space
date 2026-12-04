import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";

export const dynamic = "force-dynamic";
const pageSize = 50;
const headers = { "Cache-Control": "private, no-store" };
let pool;

export async function GET(request) {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
    return Response.json({ error: "페이지 번호를 확인해 주세요." }, { status: 400, headers });
  }
  try {
    if (!process.env.CRM_DATABASE_URL) throw new Error("CRM connection missing");
    pool ??= new Pool({
      connectionString: process.env.CRM_DATABASE_URL,
      ssl: {
        ca: readFileSync(path.join(process.cwd(), "certs/supabase-prod-ca.crt")),
        rejectUnauthorized: true
      },
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 15000,
      query_timeout: 10000
    });
    const { rows } = await pool.query(
      `select id, app_id, name, email, status, created_at
         from public.customers
        order by created_at desc nulls last, id desc
        limit $1 offset $2`,
      [pageSize + 1, (page - 1) * pageSize]
    );
    return Response.json({ customers: rows.slice(0, pageSize), hasNext: rows.length > pageSize }, { headers });
  } catch {
    return Response.json({ error: "고객 목록을 불러오지 못했습니다." }, { status: 503, headers });
  }
}
