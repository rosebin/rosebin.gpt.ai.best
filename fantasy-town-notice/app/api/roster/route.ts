import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, readJson, requireAdmin, str } from "@/lib/http";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const names = Array.isArray(body.nicknames) ? body.nicknames : [body.nickname];
  const cleaned = [...new Set(names.map((n) => str(n, 30)).filter(Boolean))];
  if (!cleaned.length) return fail("닉네임을 입력해 주세요.");
  const { error } = await supabaseAdmin().from("roster")
    .upsert(cleaned.map((nickname) => ({ nickname })), { onConflict: "nickname", ignoreDuplicates: true });
  if (error) return fail(error.message, 500);
  return json({ added: cleaned }, 201);
}

export async function DELETE(req: NextRequest) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const nickname = str(body.nickname, 30);
  if (!nickname) return fail("닉네임을 입력해 주세요.");
  const { error } = await supabaseAdmin().from("roster").delete().eq("nickname", nickname);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
