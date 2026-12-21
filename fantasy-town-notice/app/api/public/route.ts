import { supabaseAdmin } from "@/lib/db";
import { fail, json } from "@/lib/http";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

/** 로그인 없이 보는 공개 공지. 댓글·확인 기록·명단은 내보내지 않는다. */
export async function GET() {
  const { data, error } = await supabaseAdmin().from("notices").select("*")
    .eq("published", true).order("created_at", { ascending: false });
  if (error) return fail(error.message, 500);
  return json({ notices: data, comments: [], confirmations: [], roster: [] });
}
