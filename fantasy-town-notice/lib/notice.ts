function str(v: unknown, max: number): string { return typeof v === "string" ? v.trim().slice(0, max) : ""; }

export function parseNotice(body: Record<string, unknown>) {
  const theme = ["royal", "ivory", "midnight"].includes(String(body.theme)) ? String(body.theme) : "royal";
  const category = ["notice", "event", "guild", "urgent"].includes(String(body.category)) ? String(body.category) : "notice";
  return {
    category, theme,
    published: body.published === true,
    badge: str(body.badge, 30) || "공지",
    title: str(body.title, 120),
    subtitle: str(body.subtitle, 200),
    body: str(body.body, 4000),
    when_text: str(body.when_text, 200),
    who_text: str(body.who_text, 200),
    where_text: str(body.where_text, 300),
    reward: str(body.reward, 300),
    note: str(body.note, 2000),
    cta: str(body.cta, 60),
    sign: str(body.sign, 60) || "판타지타운 길드마스터 도달",
  };
}
