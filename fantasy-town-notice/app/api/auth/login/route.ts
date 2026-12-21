import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, verifyPassword, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { ensureSettings, supabaseAdmin } from "@/lib/db";
import { checkOrigin, clientIp, fail, readJson, str } from "@/lib/http";
import { ADMIN_NAME, guildNicknameProblem } from "@/lib/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MIN = 10, MAX_FAILS = 10;

export async function POST(req: NextRequest) {
  const bad = checkOrigin(req); if (bad) return bad;
  const body = await readJson(req); if (!body) return fail("요청 형식이 올바르지 않아요.");
  const mode = body.mode === "admin" ? "admin" : body.mode === "guild" ? "guild" : null;
  const password = typeof body.password === "string" ? body.password : "";
  const nickname = mode === "admin" ? ADMIN_NAME : str(body.nickname, 30);
  if (!mode || !password || password.length > 200) return fail("비밀번호를 입력해 주세요.");
  if (mode === "guild" && !nickname) return fail("닉네임을 입력해 주세요.");

  try {
    const db = supabaseAdmin();
    const ip = clientIp(req);
    const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
    const { count } = await db.from("login_attempts").select("id", { count: "exact", head: true })
      .eq("ip", ip).eq("success", false).gte("created_at", since);
    if ((count ?? 0) >= MAX_FAILS) return fail("로그인 시도가 너무 많아요. 10분 뒤에 다시 시도해 주세요.", 429);

    const settings = await ensureSettings();
    const hash = mode === "admin" ? settings.admin_password_hash : settings.guild_password_hash;
    const ok = await verifyPassword(password, hash);
    await db.from("login_attempts").insert({ ip, success: ok });
    // 오래된 기록 정리 (가끔)
    if (Math.random() < 0.05) {
      await db.from("login_attempts").delete().lt("created_at", new Date(Date.now() - 86400_000).toISOString());
    }
    if (!ok) return fail(mode === "admin" ? "관리자 비밀번호가 맞지 않아요." : "길드 공용 비밀번호가 맞지 않아요.", 401);

    if (mode === "guild") {
      const { data: roster, error: rosterError } = await db.from("roster").select("nickname");
      if (rosterError) throw new Error(rosterError.message);
      const problem = guildNicknameProblem(nickname, (roster ?? []).map((r) => r.nickname as string));
      if (problem) return fail(problem, 403);
    }

    const res = NextResponse.json({ role: mode, nickname });
    res.cookies.set(SESSION_COOKIE, createSessionToken(mode, nickname), sessionCookieOptions());
    return res;
  } catch (e) {
    return fail(e instanceof Error ? e.message : "서버 오류가 발생했어요.", 500);
  }
}
