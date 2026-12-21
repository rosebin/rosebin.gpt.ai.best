import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, readJson, requireAdmin } from "@/lib/http";
import { parseNotice } from "@/lib/notice";

export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const { id } = await params; if (!UUID.test(id)) return fail("공지 ID가 올바르지 않아요.");
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const notice = parseNotice(body);
  if (!notice.title) return fail("메인 제목을 입력해 주세요.");
  const { data, error } = await supabaseAdmin().from("notices")
    .update({ ...notice, updated_at: new Date().toISOString() }).eq("id", id).select("*").maybeSingle();
  if (error) return fail(error.message, 500);
  if (!data) return fail("공지를 찾을 수 없어요.", 404);
  return json({ notice: data });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const { id } = await params; if (!UUID.test(id)) return fail("공지 ID가 올바르지 않아요.");
  const { error } = await supabaseAdmin().from("notices").delete().eq("id", id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
