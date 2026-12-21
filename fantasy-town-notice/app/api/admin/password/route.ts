import { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { ensureSettings, supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, readJson, requireAdmin } from "@/lib/http";
import { passwordProblem } from "@/lib/rules";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const target = body.target === "guild" ? "guild" : "admin";
  const current = typeof body.current === "string" ? body.current : "";
  const next = typeof body.next === "string" ? body.next : "";
  const problem = passwordProblem(next); if (problem) return fail(problem);
  try {
    const settings = await ensureSettings();
    if (!(await verifyPassword(current, settings.admin_password_hash)))
      return fail("현재 관리자 비밀번호가 맞지 않아요.", 401);
    const column = target === "admin" ? "admin_password_hash" : "guild_password_hash";
    const { error } = await supabaseAdmin().from("settings")
      .update({ [column]: await hashPassword(next), updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) return fail(error.message, 500);
    return json({ ok: true, target });
  } catch (e) { return fail(e instanceof Error ? e.message : "서버 오류", 500); }
}
