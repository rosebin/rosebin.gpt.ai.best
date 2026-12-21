"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import type { Confirmation, Notice, NoticeComment, RosterMember } from "@/lib/types";

type Role = "admin" | "guild";
interface Me { role: Role | null; nickname: string | null; }
interface Data { notices: Notice[]; comments: NoticeComment[]; confirmations: Confirmation[]; roster: RosterMember[]; }

const PRESETS: Record<string, Partial<Notice>> = {
  notice: { category: "notice", badge: "공지", title: "공지사항 안내", subtitle: "길드원 여러분께 알려드립니다", body: "아래 내용을 확인해 주세요.\n확인하신 분은 댓글로 알려 주세요.", when_text: "", who_text: "길드원 전원", where_text: "", reward: "", note: "", cta: "확인 완료 댓글 남기기" },
  event: { category: "event", badge: "이벤트 공지", title: "특별 이벤트 개최", subtitle: "참여하고 보상 받아 가세요", body: "판타지타운 길드원만을 위한 특별 이벤트를 준비했습니다.\n기간 안에 참여하시면 누구나 보상을 받으실 수 있어요.", when_text: "", who_text: "길드원 전원", where_text: "오픈채팅방 이벤트 게시글에 참여 댓글 작성", reward: "", note: "보상은 이벤트 종료 후 순차적으로 지급됩니다.", cta: "이벤트 참여하기" },
  guild: { category: "guild", badge: "길드 공지", title: "길드전 참여 안내", subtitle: "함께 싸울 길드원을 모집합니다", body: "이번 길드전에 함께할 길드원을 모집합니다.\n전투력이 낮아도 괜찮아요, 참여 자체가 큰 힘이 됩니다.", when_text: "", who_text: "길드원 전원", where_text: "", reward: "", note: "", cta: "길드전 신청하기" },
  urgent: { category: "urgent", badge: "긴급 공지", title: "긴급 점검 안내", subtitle: "잠시 접속이 어려울 수 있습니다", body: "긴급 점검으로 인해 잠시 게임 접속이 어려울 수 있습니다.\n점검 종료 후 바로 공지로 알려드리겠습니다.", when_text: "", who_text: "길드원 전원", where_text: "", reward: "", note: "", cta: "확인했습니다" },
};
const EMPTY: Notice = {
  id: "", category: "notice", badge: "공지", title: "", subtitle: "", body: "",
  when_text: "", who_text: "", where_text: "", reward: "", note: "", cta: "",
  sign: "판타지타운 길드마스터 도달", theme: "royal", created_at: "", updated_at: "",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "요청에 실패했어요.");
  return data as T;
}
const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

function noticeText(n: Notice): string {
  const lines = [`[${n.badge}] ${n.title}`];
  if (n.subtitle) lines.push(n.subtitle);
  if (n.body) lines.push("", n.body);
  const info: string[] = [];
  if (n.when_text) info.push(`일시: ${n.when_text}`);
  if (n.who_text) info.push(`대상: ${n.who_text}`);
  if (n.where_text) info.push(`장소·참여 방법: ${n.where_text}`);
  if (n.reward) info.push(`보상·점수: ${n.reward}`);
  if (info.length) lines.push("", ...info);
  if (n.note) lines.push("", n.note);
  lines.push("", `— ${n.sign}`);
  return lines.join("\n");
}

function Crest({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 46 L6 20 L22 32 L32 14 L42 32 L58 20 L54 46 Z" />
      <path d="M12 54 H52" strokeLinecap="round" />
      <circle cx="32" cy="39" r="3.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Page() {
  const [me, setMe] = useState<Me | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState<Notice>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const load = useCallback(async () => {
    const d = await api<Data>("/api/notices");
    setData(d);
    setSelectedId((prev) => (d.notices.some((n) => n.id === prev) ? prev : d.notices[0]?.id ?? ""));
    return d;
  }, []);

  useEffect(() => {
    api<Me>("/api/me").then(async (m) => { setMe(m); if (m.role) await load(); }).catch(() => setMe({ role: null, nickname: null }));
  }, [load]);

  const selected = useMemo(() => data?.notices.find((n) => n.id === selectedId) ?? null, [data, selectedId]);
  const preview = editing ? draft : selected;
  const comments = useMemo(() => (data?.comments ?? []).filter((c) => c.notice_id === selectedId), [data, selectedId]);
  const confirmations = useMemo(() => (data?.confirmations ?? []).filter((c) => c.notice_id === selectedId), [data, selectedId]);
  const rosterNames = useMemo(() => (data?.roster ?? []).map((r) => r.nickname), [data]);
  const confirmedRoster = confirmations.filter((c) => rosterNames.includes(c.nickname));
  const confirmedOthers = confirmations.filter((c) => !rosterNames.includes(c.nickname));
  const unconfirmed = rosterNames.filter((name) => !confirmations.some((c) => c.nickname === name));
  const myConfirmation = confirmations.find((c) => c.nickname === me?.nickname);

  async function login(mode: Role, nickname: string, password: string) {
    setBusy(true); setError("");
    try {
      const m = await api<Me>("/api/auth/login", { method: "POST", body: JSON.stringify({ mode, nickname, password }) });
      setMe(m); await load();
      showToast(mode === "admin" ? "관리자 도달로 로그인했어요." : `${nickname}님, 환영해요.`);
    } catch (e) { setError(e instanceof Error ? e.message : "로그인에 실패했어요."); }
    finally { setBusy(false); }
  }
  async function logout() {
    await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    setMe({ role: null, nickname: null }); setData(null); setEditing(false);
  }

  async function saveNotice() {
    setBusy(true); setError("");
    try {
      if (draft.id) await api(`/api/notices/${draft.id}`, { method: "PUT", body: JSON.stringify(draft) });
      else {
        const { notice } = await api<{ notice: Notice }>("/api/notices", { method: "POST", body: JSON.stringify(draft) });
        setSelectedId(notice.id);
      }
      await load(); setEditing(false); showToast("공지를 저장했어요. 길드원 화면에 바로 반영돼요.");
    } catch (e) { setError(e instanceof Error ? e.message : "저장에 실패했어요."); }
    finally { setBusy(false); }
  }
  async function deleteNotice() {
    if (!selected || !confirm(`'${selected.title}' 공지를 삭제할까요? 댓글과 확인 기록도 함께 지워져요.`)) return;
    await api(`/api/notices/${selected.id}`, { method: "DELETE" });
    setEditing(false); await load(); showToast("공지를 삭제했어요.");
  }

  async function makePng(): Promise<string> {
    if (!cardRef.current) throw new Error("카드를 찾을 수 없어요.");
    await document.fonts.ready;
    return toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
  }
  async function savePng() {
    if (!preview) return;
    try {
      const url = await makePng();
      const a = document.createElement("a");
      a.href = url; a.download = `공지카드-${preview.title || "공지"}.png`; a.click();
      showToast("공지 카드 이미지를 저장했어요.");
    } catch { showToast("이미지 저장에 실패했어요. 화면을 캡처해 주세요."); }
  }
  async function share() {
    if (!preview) return;
    const text = noticeText(preview);
    try {
      const url = await makePng();
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `공지카드-${preview.title || "공지"}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (navigator.share) { await navigator.share({ title: preview.title, text, url: location.href }); return; }
      throw new Error("share unsupported");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      await navigator.clipboard.writeText(text).catch(() => {});
      showToast("공유를 지원하지 않아 공지 텍스트를 복사했어요.");
    }
  }
  async function copyText() {
    if (!preview) return;
    await navigator.clipboard.writeText(noticeText(preview));
    showToast("공지 텍스트를 복사했어요. 카카오톡에 붙여넣으세요.");
  }

  if (!me) return <main className="wrap"><p className="empty">불러오는 중…</p></main>;

  return (
    <main className="wrap">
      <header className="masthead">
        <Crest className="crest" />
        <h1>판타지타운 <span className="gold">공지</span></h1>
        <p>수정은 관리자 도달만 할 수 있어요.</p>
        <div className="rule" aria-hidden="true"><i /></div>
      </header>

      {me.role && (
        <div className="authbar">
          <span className="auth-status">{me.role === "admin" ? "관리자 도달" : `길드원 ${me.nickname}님`}</span>
          <button type="button" className="btn-auth-logout" onClick={logout}>로그아웃</button>
        </div>
      )}

      {!me.role && <LoginForm busy={busy} error={error} onLogin={login} />}

      {me.role && data && (
        <>
          {data.notices.length > 0 && (
            <nav className="notice-list" aria-label="공지 목록">
              {data.notices.map((n) => (
                <button key={n.id} type="button" aria-pressed={!editing && n.id === selectedId}
                  onClick={() => { setSelectedId(n.id); setEditing(false); }}>{n.title}</button>
              ))}
            </nav>
          )}

          {me.role === "admin" && !editing && (
            <div className="actions" style={{ justifyContent: "center", margin: "0 0 22px" }}>
              <button type="button" className="btn-primary" onClick={() => { setDraft({ ...EMPTY, ...PRESETS.notice }); setEditing(true); }}>새 공지 쓰기</button>
              {selected && <button type="button" className="btn-ghost" onClick={() => { setDraft(selected); setEditing(true); }}>이 공지 수정</button>}
              {selected && <button type="button" className="btn-ghost" onClick={deleteNotice}>삭제</button>}
            </div>
          )}

          {error && <p className="error-text" role="alert">{error}</p>}

          <div className="layout">
            {editing && me.role === "admin" && (
              <Editor draft={draft} setDraft={setDraft} busy={busy} onSave={saveNotice} onCancel={() => setEditing(false)} />
            )}
            <div className="preview-col" style={editing ? undefined : { gridColumn: "1 / -1", maxWidth: 640, margin: "0 auto", width: "100%" }}>
              {preview ? (
                <>
                  <NoticeCard ref={cardRef} notice={preview} />
                  <div className="actions" style={{ justifyContent: "center" }}>
                    <button type="button" className="btn-primary" onClick={share}>보낼 상대 선택</button>
                    <button type="button" className="btn-dark" onClick={savePng}>이미지 저장</button>
                    <button type="button" className="btn-ghost" onClick={copyText}>텍스트 복사</button>
                  </div>
                </>
              ) : (
                <section className="panel"><p className="empty">아직 공지가 없어요.{me.role === "admin" ? " ‘새 공지 쓰기’를 눌러 첫 공지를 올려 주세요." : ""}</p></section>
              )}
            </div>
          </div>

          {selected && !editing && (
            <div className="stack" style={{ maxWidth: 860, marginLeft: "auto", marginRight: "auto" }}>
              <Comments
                comments={comments} isAdmin={me.role === "admin"} myConfirmation={myConfirmation}
                onSubmit={async (body) => {
                  await api(`/api/notices/${selected.id}/comments`, { method: "POST", body: JSON.stringify({ body }) });
                  await load(); showToast("확인 댓글을 남겼어요.");
                }}
                onDelete={async (id) => { await api(`/api/comments/${id}`, { method: "DELETE" }); await load(); }}
              />
              <section className="panel" aria-label="확인 현황">
                <h2>확인 현황</h2>
                <p className="hint">확인 {confirmedRoster.length + confirmedOthers.length}명 · 미확인 {unconfirmed.length}명 (길드 명단 {rosterNames.length}명 기준)</p>
                <div className="stats-grid">
                  <div>
                    <h3>확인한 길드원</h3>
                    {confirmedRoster.length + confirmedOthers.length === 0 ? <p className="empty">아직 없어요.</p> : (
                      <ul>
                        {confirmedRoster.map((c) => <li key={c.nickname}>{c.nickname} · {fmtTime(c.confirmed_at)}</li>)}
                        {confirmedOthers.map((c) => <li key={c.nickname}>{c.nickname} (명단 외) · {fmtTime(c.confirmed_at)}</li>)}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h3>아직 확인 안 한 길드원</h3>
                    {rosterNames.length === 0 ? <p className="empty">길드 명단이 비어 있어요.{me.role === "admin" ? " 아래에서 명단을 등록해 주세요." : ""}</p>
                      : unconfirmed.length === 0 ? <p className="empty">전원 확인했어요.</p>
                      : <ul>{unconfirmed.map((name) => <li key={name}>{name}</li>)}</ul>}
                  </div>
                </div>
              </section>
            </div>
          )}

          {me.role === "admin" && (
            <div className="stack" style={{ maxWidth: 860, marginLeft: "auto", marginRight: "auto" }}>
              <RosterAdmin roster={data.roster} reload={load} showToast={showToast} />
              <PasswordAdmin showToast={showToast} />
            </div>
          )}
        </>
      )}

      <div className={`toast${toast ? " show" : ""}`} role="status">{toast}</div>
    </main>
  );
}

function LoginForm({ busy, error, onLogin }: { busy: boolean; error: string; onLogin: (m: Role, n: string, p: string) => void }) {
  const [mode, setMode] = useState<Role>("guild");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  return (
    <section className="panel login-wrap" aria-label="로그인">
      <div className="login-tabs" role="group" aria-label="로그인 종류">
        <button type="button" aria-pressed={mode === "guild"} onClick={() => setMode("guild")}>길드원 로그인</button>
        <button type="button" aria-pressed={mode === "admin"} onClick={() => setMode("admin")}>관리자 로그인</button>
      </div>
      {mode === "guild" ? (
        <div className="field">
          <label htmlFor="login-nick">닉네임</label>
          <input id="login-nick" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="게임 닉네임" autoComplete="username" />
        </div>
      ) : (
        <div className="field">
          <label>관리자</label>
          <input value="도달" readOnly aria-label="관리자 아이디 도달" />
        </div>
      )}
      <div className="field">
        <label htmlFor="login-pw">{mode === "guild" ? "길드 공용 비밀번호" : "관리자 비밀번호"}</label>
        <input id="login-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          onKeyDown={(e) => { if (e.key === "Enter") onLogin(mode, nickname, password); }} />
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => onLogin(mode, nickname, password)}>
        {busy ? "확인 중…" : "로그인"}
      </button>
      <p className="hint" style={{ marginTop: 14 }}>길드원은 공지를 보고 확인 댓글만 남길 수 있어요.</p>
    </section>
  );
}

const NoticeCard = ({ notice, ref }: { notice: Notice; ref: React.Ref<HTMLElement> }) => (
  <article className="card" data-theme={notice.theme} ref={ref} aria-label="공지 카드">
    <span className="badge"><i /><span>{notice.badge}</span><i /></span>
    <Crest className="crest" />
    <h3 className="title">{notice.title}</h3>
    {notice.subtitle && <p className="subtitle">{notice.subtitle}</p>}
    <div className="ornament" aria-hidden="true"><i /><b /><i /></div>
    {notice.body && <p className="body" style={{ whiteSpace: "pre-line" }}>{notice.body}</p>}
    {(notice.when_text || notice.who_text || notice.where_text) && (
      <dl className="info">
        {notice.when_text && <div><dt>일 시</dt><dd>{notice.when_text}</dd></div>}
        {notice.who_text && <div><dt>대 상</dt><dd>{notice.who_text}</dd></div>}
        {notice.where_text && <div><dt>장 소</dt><dd>{notice.where_text}</dd></div>}
      </dl>
    )}
    {notice.reward && (
      <div className="reward"><span className="r-label">보상 · 점수</span><span className="r-value">{notice.reward}</span></div>
    )}
    {notice.note && <p className="note" style={{ whiteSpace: "pre-line" }}>{notice.note}</p>}
    {notice.cta && <div className="cta">{notice.cta}</div>}
    <p className="sign">{notice.sign}</p>
  </article>
);

function Editor({ draft, setDraft, busy, onSave, onCancel }: {
  draft: Notice; setDraft: (n: Notice) => void; busy: boolean; onSave: () => void; onCancel: () => void;
}) {
  const set = (patch: Partial<Notice>) => setDraft({ ...draft, ...patch });
  const field = (label: string, key: keyof Notice, opts?: { rows?: number; placeholder?: string }) => (
    <div className="field">
      <label htmlFor={`f-${key}`}>{label}</label>
      {opts?.rows
        ? <textarea id={`f-${key}`} rows={opts.rows} value={String(draft[key])} placeholder={opts.placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<Notice>)} />
        : <input id={`f-${key}`} value={String(draft[key])} placeholder={opts?.placeholder} onChange={(e) => set({ [key]: e.target.value } as Partial<Notice>)} />}
    </div>
  );
  return (
    <section className="panel editor-panel" aria-label="공지 내용 편집">
      <div className="panel-head"><h2>{draft.id ? "공지 수정" : "새 공지 쓰기"}</h2></div>
      {!draft.id && (
        <nav className="presets" aria-label="공지 양식 선택" style={{ justifyContent: "flex-start" }}>
          {([["notice", "일반 공지"], ["event", "이벤트 · 보상"], ["guild", "길드전 · 참여 안내"], ["urgent", "점검 · 긴급 안내"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={draft.category === key}
              onClick={() => setDraft({ ...draft, ...PRESETS[key] })}>{label}</button>
          ))}
        </nav>
      )}
      <div className="row2">
        <div className="field">
          <label htmlFor="f-badge">공지 종류</label>
          <select id="f-badge" value={draft.badge} onChange={(e) => set({ badge: e.target.value })}>
            {["공지", "이벤트 공지", "길드 공지", "긴급 공지", "점검 안내", "모집 안내"].map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        {field("서명", "sign")}
      </div>
      {field("메인 제목", "title")}
      {field("소제목", "subtitle")}
      {field("본문", "body", { rows: 5 })}
      <div className="row2">
        {field("일시", "when_text", { placeholder: "예) 12월 25일 오후 8시" })}
        {field("대상", "who_text", { placeholder: "예) 길드원 전원" })}
      </div>
      {field("장소 · 참여 방법", "where_text")}
      {field("보상 · 점수", "reward", { placeholder: "예) 참여 보상 3,000 다이아" })}
      {field("보조 설명 · 유의사항", "note", { rows: 3 })}
      {field("버튼 문구", "cta")}
      <div className="field">
        <label>카드 테마</label>
        <div className="themes" role="group" aria-label="카드 테마 선택">
          {([["royal", "로열 골드", "#241b0e"], ["ivory", "아이보리 골드", "#f7efdb"], ["midnight", "미드나잇", "#16233f"]] as const).map(([key, label, color]) => (
            <button key={key} type="button" aria-pressed={draft.theme === key} onClick={() => set({ theme: key })}>
              <span className="sw" style={{ background: color }} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn-primary" disabled={busy} onClick={onSave}>{busy ? "저장 중…" : "저장해서 반영"}</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>취소</button>
      </div>
    </section>
  );
}

function Comments({ comments, isAdmin, myConfirmation, onSubmit, onDelete }: {
  comments: NoticeComment[]; isAdmin: boolean; myConfirmation?: Confirmation;
  onSubmit: (body: string) => Promise<void>; onDelete: (id: string) => Promise<void>;
}) {
  const [body, setBody] = useState("확인했습니다.");
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel" aria-label="확인 댓글">
      <h2>확인 댓글</h2>
      <p className="hint">{myConfirmation ? `이미 확인했어요 · ${fmtTime(myConfirmation.confirmed_at)}` : "공지를 확인하면 댓글을 남겨 주세요."}</p>
      <div className="field">
        <label htmlFor="comment-body">댓글</label>
        <input id="comment-body" value={body} maxLength={500} onChange={(e) => setBody(e.target.value)} />
      </div>
      <button type="button" className="btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); try { await onSubmit(body); } finally { setBusy(false); }
      }}>{busy ? "등록 중…" : "확인 댓글 등록"}</button>
      <div style={{ marginTop: 18 }}>
        {comments.length === 0 ? <p className="empty">아직 확인 댓글이 없어요.</p> : comments.map((c) => (
          <div className="comment-item" key={c.id}>
            <div>
              <span className="who">{c.nickname}</span>{" "}
              <span className="when">{fmtTime(c.created_at)}</span>
              <div>{c.body}</div>
            </div>
            {isAdmin && <button type="button" className="del" onClick={() => onDelete(c.id)}>삭제</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

function RosterAdmin({ roster, reload, showToast }: { roster: RosterMember[]; reload: () => Promise<unknown>; showToast: (m: string) => void }) {
  const [input, setInput] = useState("");
  return (
    <details className="panel">
      <summary>길드 명단 관리 ({roster.length}명)</summary>
      <p className="hint">미확인자 집계 기준이에요. 쉼표나 줄바꿈으로 여러 명을 한 번에 넣을 수 있어요.</p>
      <div className="field">
        <label htmlFor="roster-input">닉네임 추가</label>
        <textarea id="roster-input" rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="예) rosebin, 길드원2" />
      </div>
      <button type="button" className="btn-dark" onClick={async () => {
        const nicknames = input.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
        if (!nicknames.length) return;
        await api("/api/roster", { method: "POST", body: JSON.stringify({ nicknames }) });
        setInput(""); await reload(); showToast("길드 명단에 추가했어요.");
      }}>명단에 추가</button>
      <div className="chip-row" style={{ marginTop: 16 }}>
        {roster.map((r) => (
          <span className="chip" key={r.nickname}>{r.nickname}
            <button type="button" aria-label={`${r.nickname} 명단에서 삭제`} onClick={async () => {
              await api("/api/roster", { method: "DELETE", body: JSON.stringify({ nickname: r.nickname }) });
              await reload();
            }}>×</button>
          </span>
        ))}
      </div>
    </details>
  );
}

function PasswordAdmin({ showToast }: { showToast: (m: string) => void }) {
  const [current, setCurrent] = useState("");
  const [nextAdmin, setNextAdmin] = useState("");
  const [nextGuild, setNextGuild] = useState("");
  const [error, setError] = useState("");
  async function change(target: "admin" | "guild", next: string) {
    setError("");
    try {
      await api("/api/admin/password", { method: "POST", body: JSON.stringify({ target, current, next }) });
      showToast(target === "admin" ? "관리자 비밀번호를 바꿨어요." : "길드 공용 비밀번호를 바꿨어요. 길드원에게 새 비밀번호를 알려 주세요.");
      setCurrent(""); setNextAdmin(""); setNextGuild("");
    } catch (e) { setError(e instanceof Error ? e.message : "변경에 실패했어요."); }
  }
  return (
    <details className="panel">
      <summary>비밀번호 변경</summary>
      <p className="hint">바꾼 비밀번호는 데이터베이스에 저장되어 새로고침·재배포 후에도 유지돼요.</p>
      <div className="field">
        <label htmlFor="pw-current">현재 관리자 비밀번호</label>
        <input id="pw-current" type="password" value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="pw-admin">새 관리자 비밀번호</label>
        <input id="pw-admin" type="password" value={nextAdmin} autoComplete="new-password" onChange={(e) => setNextAdmin(e.target.value)} />
      </div>
      <button type="button" className="btn-dark" onClick={() => change("admin", nextAdmin)}>관리자 비밀번호 변경</button>
      <div className="field" style={{ marginTop: 20 }}>
        <label htmlFor="pw-guild">새 길드 공용 비밀번호</label>
        <input id="pw-guild" type="password" value={nextGuild} autoComplete="new-password" onChange={(e) => setNextGuild(e.target.value)} />
      </div>
      <button type="button" className="btn-dark" onClick={() => change("guild", nextGuild)}>길드 공용 비밀번호 변경</button>
      {error && <p className="error-text" role="alert">{error}</p>}
    </details>
  );
}
