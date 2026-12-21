import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken, type Session } from "./auth";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
export function fail(message: string, status = 400) { return json({ error: message }, status); }

export function getSession(req: NextRequest): Session | null {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}
export function requireSession(req: NextRequest): Session | NextResponse {
  const s = getSession(req);
  return s ?? fail("로그인이 필요해요.", 401);
}
export function requireAdmin(req: NextRequest): Session | NextResponse {
  const s = getSession(req);
  if (!s) return fail("로그인이 필요해요.", 401);
  if (s.role !== "admin") return fail("수정은 관리자 도달만 할 수 있어요.", 403);
  return s;
}
export function isResponse(v: Session | NextResponse): v is NextResponse { return v instanceof NextResponse; }

/** CSRF 방어: Origin 헤더가 있으면 Host와 같은 출처인지 확인 (SameSite=Lax 쿠키와 함께 사용) */
export function checkOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  try {
    if (new URL(origin).host !== req.headers.get("host")) return fail("허용되지 않은 요청 출처예요.", 403);
  } catch { return fail("허용되지 않은 요청 출처예요.", 403); }
  return null;
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const v = await req.json();
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}

export function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
export function clientIp(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) || req.headers.get("x-real-ip") || "unknown";
}
