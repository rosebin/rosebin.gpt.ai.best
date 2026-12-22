import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, readJson, requireSession, str } from "@/lib/http";

export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireSession(req); if (isResponse(s)) return s;
  const { id } = await params; if (!UUID.test(id)) return fail("공지 ID가 올바르지 않아요.");
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const text = str(body.body, 500) || "확인했습니다.";
  const db = supabaseAdmin();
  const { data: notice } = await db.from("notices").select("id").eq("id", id).maybeSingle();
  if (!notice) return fail("공지를 찾을 수 없어요.", 404);
  if (s.role === "guild") {
    // 길드원은 공지마다 한 번만 확인 (중복 댓글 방지)
    const { data: already } = await db.from("confirmations").select("notice_id")
      .eq("notice_id", id).eq("nickname", s.nickname).maybeSingle();
    if (already) return fail("이미 확인한 공지예요.", 409);
  }
  const { data: comment, error } = await db.from("comments")
    .insert({ notice_id: id, nickname: s.nickname, body: text }).select("*").single();
  if (error) return fail(error.message, 500);
  // 첫 확인 시간만 기록 (이미 있으면 유지)
  await db.from("confirmations").upsert(
    { notice_id: id, nickname: s.nickname },
    { onConflict: "notice_id,nickname", ignoreDuplicates: true }
  );
  const { data: confirmation } = await db.from("confirmations").select("*")
    .eq("notice_id", id).eq("nickname", s.nickname).maybeSingle();
  return json({ comment, confirmation }, 201);
}

/** 확인한 뒤 한마디를 남기거나 고친다. 자기 댓글 하나만 바뀌고 확인 시간은 그대로. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireSession(req); if (isResponse(s)) return s;
  const { id } = await params; if (!UUID.test(id)) return fail("공지 ID가 올바르지 않아요.");
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const text = str(body.body, 500); if (!text) return fail("남길 말을 써 주세요.");
  const db = supabaseAdmin();
  const { data: confirmed } = await db.from("confirmations").select("notice_id")
    .eq("notice_id", id).eq("nickname", s.nickname).maybeSingle();
  if (!confirmed) return fail("먼저 공지를 확인해 주세요.", 409);
  const { data: mine, error: findError } = await db.from("comments").select("id")
    .eq("notice_id", id).eq("nickname", s.nickname).order("created_at", { ascending: true }).limit(1);
  if (findError) return fail(findError.message, 500);
  const { data: comment, error } = mine?.length
    ? await db.from("comments").update({ body: text }).eq("id", mine[0].id).select("*").single()
    : await db.from("comments").insert({ notice_id: id, nickname: s.nickname, body: text }).select("*").single();
  if (error) return fail(error.message, 500);
  return json({ comment });
}
