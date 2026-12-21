import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/db";
import { checkOrigin, fail, isResponse, json, requireAdmin } from "@/lib/http";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bad = checkOrigin(req); if (bad) return bad;
  const s = requireAdmin(req); if (isResponse(s)) return s;
  const { id } = await params;
  const { error } = await supabaseAdmin().from("comments").delete().eq("id", id);
  if (error) return fail(error.message, 500);
  return json({ ok: true });
}
