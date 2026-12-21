import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, readJson, requireAdmin, requireSession } from "@/lib/http";
import { parseNotice } from "@/lib/notice";

export const runtime = "nodejs"; export const dynamic = "force-dynamic";


export async function GET(req: NextRequest) {
  const s = requireSession(req); if (isResponse(s)) return s;
  try {
    const db = supabaseAdmin();
    const [notices, comments, confirmations, roster] = await Promise.all([
      db.from("notices").select("*").order("created_at", { ascending: false }),
      db.from("comments").select("*").order("created_at", { ascending: true }),
      db.from("confirmations").select("*").order("confirmed_at", { ascending: true }),
      db.from("roster").select("*").order("nickname", { ascending: true }),
    ]);
    for (const r of [notices, comments, confirmations, roster]) {
      if (r.error) throw new Error(r.error.message);
    }
    if (s.role === "admin")
      return json({ notices: notices.data, comments: comments.data, confirmations: confirmations.data, roster: roster.data });
    // 길드원은 자기 확인 기록만 본다 (누가 확인했는지는 관리자만)
    const mine = <T extends { nickname: string }>(rows: T[] | null) => (rows ?? []).filter((r) => r.nickname === s.nickname);
    return json({ notices: notices.data, comments: mine(comments.data), confirmations: mine(confirmations.data), roster: [] });
  } catch (e) { return fail(e instanceof Error ? e.message : "조회 실패", 500); }
}

export async function POST(req: NextRequest) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const notice = parseNotice(body);
  if (!notice.title) return fail("메인 제목을 입력해 주세요.");
  const { data, error } = await supabaseAdmin().from("notices").insert(notice).select("*").single();
  if (error) return fail(error.message, 500);
  return json({ notice: data }, 201);
}
