import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hashPassword } from "./auth";

let client: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 환경변수가 설정되지 않았습니다.");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export interface Settings { id: number; admin_password_hash: string; guild_password_hash: string; updated_at: string; }

/** settings 행이 없으면 환경변수의 초기 비밀번호를 해시해 1회만 저장한다. */
export async function ensureSettings(): Promise<Settings> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("settings").select("*").eq("id", 1).maybeSingle();
  if (error) throw new Error(`설정 조회 실패: ${error.message} (supabase/schema.sql 을 먼저 실행했는지 확인하세요)`);
  if (data) return data as Settings;

  const adminPw = process.env.INITIAL_ADMIN_PASSWORD;
  const guildPw = process.env.INITIAL_GUILD_PASSWORD;
  if (!adminPw || !guildPw) throw new Error("최초 실행에는 INITIAL_ADMIN_PASSWORD / INITIAL_GUILD_PASSWORD 환경변수가 필요합니다.");
  const row = {
    id: 1,
    admin_password_hash: await hashPassword(adminPw),
    guild_password_hash: await hashPassword(guildPw),
  };
  const { error: insertError } = await db.from("settings").upsert(row, { onConflict: "id", ignoreDuplicates: true });
  if (insertError) throw new Error(`초기 설정 저장 실패: ${insertError.message}`);
  const { data: saved, error: readError } = await db.from("settings").select("*").eq("id", 1).single();
  if (readError || !saved) throw new Error("초기 설정을 저장했지만 다시 읽지 못했습니다.");
  return saved as Settings;
}
