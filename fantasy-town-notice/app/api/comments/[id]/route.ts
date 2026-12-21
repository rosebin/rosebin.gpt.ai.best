import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, requireAdmin } from "@/lib/http";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("댓글 ID가 올바르지 않아요.");
  const { error } = await supabaseAdmin().from("comments").delete().eq("id", id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
