export interface Notice {
  id: string; category: string; badge: string; title: string; subtitle: string; body: string;
  when_text: string; who_text: string; where_text: string; reward: string; note: string;
  cta: string; sign: string; theme: "royal" | "ivory" | "midnight"; published: boolean;
  created_at: string; updated_at: string;
}
export interface NoticeComment { id: string; notice_id: string; nickname: string; body: string; created_at: string; }
export interface Confirmation { notice_id: string; nickname: string; confirmed_at: string; }
export interface RosterMember { nickname: string; created_at: string; }
