import { NextRequest } from "next/server";
import { getSession, json } from "@/lib/http";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const s = getSession(req);
  return json(s ? { role: s.role, nickname: s.nickname } : { role: null, nickname: null });
}
