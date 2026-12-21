import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken } from "../lib/auth";
import { parseNotice } from "../lib/notice";
process.env.SESSION_SECRET = "test-secret-at-least-32-characters-long!!";

test("비밀번호 해시/검증", async () => {
  const h = await hashPassword("guild-pw-123");
  assert.ok(h.startsWith("scrypt$"));
  assert.equal(await verifyPassword("guild-pw-123", h), true);
  assert.equal(await verifyPassword("wrong", h), false);
  assert.equal(await verifyPassword("guild-pw-123", "garbage"), false);
});

test("세션 토큰: 관리자/길드원 구분과 위조 거부", () => {
  const admin = createSessionToken("admin", "도달");
  assert.equal(verifySessionToken(admin)?.role, "admin");
  const guild = createSessionToken("guild", "rosebin");
  assert.equal(verifySessionToken(guild)?.role, "guild");
  // 길드원 토큰의 payload를 관리자로 바꿔치기하면 서명이 깨져 거부됨
  const [, sig] = guild.split(".");
  const forgedBody = Buffer.from(JSON.stringify({ role: "admin", nickname: "도달", iat: 0, exp: 9999999999 })).toString("base64url");
  assert.equal(verifySessionToken(`${forgedBody}.${sig}`), null);
  // 만료 토큰 거부
  const old = createSessionToken("guild", "rosebin", Date.now() - 8 * 86400_000);
  assert.equal(verifySessionToken(old), null);
  assert.equal(verifySessionToken(""), null);
  assert.equal(verifySessionToken(null), null);
});

test("공지 입력 검증: 테마/카테고리 화이트리스트와 길이 제한", () => {
  const n = parseNotice({ title: "  제목  ", theme: "hacked", category: "nope", body: "x".repeat(9999) });
  assert.equal(n.title, "제목");
  assert.equal(n.theme, "royal");
  assert.equal(n.category, "notice");
  assert.equal(n.body.length, 4000);
  assert.equal(parseNotice({}).title, "");
});
