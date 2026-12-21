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
  sign: "판타지타운 길드마스터 도달", theme: "royal", published: false, created_at: "", updated_at: "",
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

const isKakaoInApp = () => typeof navigator !== "undefined" && /KAKAOTALK/i.test(navigator.userAgent);
const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const noticeUrl = (id: string) => `${location.origin}/?notice=${encodeURIComponent(id)}`;

export default function Page() {
  const [me, setMe] = useState<Me | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [selectedId, setSelectedId] = useState<string>(() =>
    typeof location === "undefined" ? "" : new URLSearchParams(location.search).get("notice") ?? "");
  const [wantedId] = useState(selectedId); // 링크로 들어온 공지 ID
  const [draft, setDraft] = useState<Notice>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [copyFallback, setCopyFallback] = useState("");
  const [imageView, setImageView] = useState("");
  const [kakao, setKakao] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const loadSeq = useRef(0);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const load = useCallback(async (guest = false) => {
    const seq = ++loadSeq.current;
    const d = await api<Data>(guest ? "/api/public" : "/api/notices");
    if (seq === loadSeq.current) {
      setData(d);
      setSelectedId((prev) => (d.notices.some((n) => n.id === prev) ? prev : d.notices[0]?.id ?? ""));
    }
    return d;
  }, []);

  useEffect(() => {
    setKakao(isKakaoInApp() && sessionStorage.getItem("ft-kakao-hide") !== "1");
    api<Me>("/api/me")
      .then(async (m) => { setMe(m); await load(!m.role); })
      .catch(() => { setMe({ role: null, nickname: null }); load(true).catch(() => {}); });
  }, [load]);

  useEffect(() => {
    document.body.dataset.role = me?.role || "guest";
    if (!me) return;
    const t = setInterval(() => { if (!document.hidden && !editing) load(!me.role).catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [me, editing, load]);

  /** 실패하면 화면에 이유를 띄우는 공통 실행기 */
  async function run(task: () => Promise<void>, fallback: string) {
    setError("");
    try { await task(); } catch (e) { const m = errMsg(e, fallback); setError(m); showToast(m); }
  }

  const selected = useMemo(() => data?.notices.find((n) => n.id === selectedId) ?? null, [data, selectedId]);
  const preview = editing ? draft : selected;
  const isAdmin = me?.role === "admin";
  const comments = useMemo(() => (data?.comments ?? []).filter((c) => c.notice_id === selectedId), [data, selectedId]);
  const confirmations = useMemo(() => (data?.confirmations ?? []).filter((c) => c.notice_id === selectedId), [data, selectedId]);
  const rosterNames = useMemo(() => (data?.roster ?? []).map((r) => r.nickname), [data]);
  const confirmedRoster = confirmations.filter((c) => rosterNames.includes(c.nickname));
  const confirmedOthers = confirmations.filter((c) => !rosterNames.includes(c.nickname));
  const unconfirmed = rosterNames.filter((name) => !confirmations.some((c) => c.nickname === name));
  const myConfirmation = confirmations.find((c) => c.nickname === me?.nickname);
  // 로그인 안 한 사람이 길드 전용 공지 링크로 들어온 경우
  const lockedLink = !!me && !me.role && !!data && !!wantedId && !data.notices.some((n) => n.id === wantedId);

  function openLogin() {
    setShowLogin(true);
    requestAnimationFrame(() => document.getElementById("access")?.scrollIntoView({ block: "center" }));
  }

  async function login(mode: Role, nickname: string, password: string) {
    setBusy(true); setError("");
    try {
      const m = await api<Me>("/api/auth/login", { method: "POST", body: JSON.stringify({ mode, nickname, password }) });
      setMe(m); setShowLogin(false);
      if (wantedId) setSelectedId(wantedId);
      await load();
      showToast(mode === "admin" ? "관리자 도달로 로그인했어요." : `${m.nickname}님, 환영해요.`);
    } catch (e) { setError(errMsg(e, "로그인에 실패했어요.")); }
    finally { setBusy(false); }
  }
  async function logout() {
    await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => {});
    setMe({ role: null, nickname: null }); setData(null); setEditing(false); setShowLogin(false); setError("");
    await load(true).catch(() => {});
  }

  async function saveNotice() {
    setBusy(true);
    await run(async () => {
      if (draft.id) await api(`/api/notices/${draft.id}`, { method: "PUT", body: JSON.stringify(draft) });
      else {
        const { notice } = await api<{ notice: Notice }>("/api/notices", { method: "POST", body: JSON.stringify(draft) });
        setSelectedId(notice.id);
      }
      await load(); setEditing(false); showToast("공지를 저장했어요. 길드원 화면에 바로 반영돼요.");
    }, "저장에 실패했어요.");
    setBusy(false);
  }
  async function deleteNotice() {
    if (!selected || !confirm(`'${selected.title}' 공지를 삭제할까요? 댓글과 확인 기록도 함께 지워져요.`)) return;
    await run(async () => {
      await api(`/api/notices/${selected.id}`, { method: "DELETE" });
      setEditing(false); await load(); showToast("공지를 삭제했어요.");
    }, "삭제에 실패했어요.");
  }

  async function copy(text: string, done: string) {
    try { await navigator.clipboard.writeText(text); showToast(done); setCopyFallback(""); }
    catch { setCopyFallback(text); } // 복사가 막힌 환경: 직접 길게 눌러 복사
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
      if (isKakaoInApp() || /iPhone|iPad|iPod/i.test(navigator.userAgent)) { setImageView(url); return; } // 다운로드가 막히는 환경
      const a = document.createElement("a");
      a.href = url; a.download = `공지카드-${preview.title || "공지"}.png`;
      document.body.append(a); a.click(); a.remove();
      showToast("공지 카드 이미지를 저장했어요.");
    } catch { showToast("이미지를 만들지 못했어요. 화면을 캡처해 주세요."); }
  }
  async function share() {
    if (!preview) return;
    const text = noticeText(preview);
    try {
      const url = await makePng();
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `공지카드-${preview.title || "공지"}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (navigator.share) { await navigator.share({ title: preview.title, text, url: editing ? undefined : noticeUrl(preview.id) }); return; }
      throw new Error("share unsupported");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      await copy(text, "공유를 지원하지 않아 공지 텍스트를 복사했어요.");
    }
  }

  if (!me) return <main className="wrap"><p className="empty">불러오는 중…</p></main>;

  return (
    <main className="wrap">
      {kakao && (
        <div className="kakao-banner" role="note">
          <span>오른쪽 아래 <b>⋮ → 다른 브라우저로 열기</b>를 누르면 이미지 저장·공유가 더 잘 돼요.</span>
          <button type="button" aria-label="안내 닫기" onClick={() => { sessionStorage.setItem("ft-kakao-hide", "1"); setKakao(false); }}>×</button>
        </div>
      )}

      <header className="masthead">
        <Crest className="crest" />
        <h1>판타지타운 <span className="gold">공지</span></h1>
        <p>FANTASY TOWN · GUILD HALL</p>
        <div className="rule" aria-hidden="true"><i /></div>
      </header>

      {me.role && (
        <div className="authbar">
          <span className="auth-status">{isAdmin ? "관리자 도달" : `길드원 ${me.nickname}님`}</span>
          <button type="button" className="btn-auth-logout" onClick={logout}>로그아웃</button>
        </div>
      )}

      {!me.role && (
        <div id="access">
          {lockedLink && <p className="locked-note">길드원 전용 공지예요. 로그인하면 볼 수 있어요.</p>}
          {showLogin || lockedLink || !data?.notices.length
            ? <LoginForm busy={busy} error={error} onLogin={login} />
            : <button type="button" className="btn-dark" onClick={openLogin}>길드원 · 관리자 로그인</button>}
        </div>
      )}

      {isAdmin && !editing && (
        <div className="actions" style={{ justifyContent: "center", marginBottom: 16 }}>
          <button type="button" className="btn-ghost" onClick={() => copy(`${location.origin}/`, "공지방 주소를 복사했어요. 카톡에 붙여넣어 주세요.")}>공지방 주소 복사</button>
          <button type="button" className="btn-ghost" onClick={() => document.getElementById("passwords")?.scrollIntoView({ block: "center" })}>비밀번호 변경</button>
        </div>
      )}

      {data && !lockedLink && (
        <>
          {data.notices.length > 0 && (
            <nav className="notice-list" aria-label="공지 목록">
              {data.notices.map((n) => (
                <button key={n.id} type="button" aria-pressed={!editing && n.id === selectedId}
                  onClick={() => { history.replaceState(null, "", `/?notice=${encodeURIComponent(n.id)}`); setSelectedId(n.id); setEditing(false); }}>{n.title}</button>
              ))}
            </nav>
          )}

          {isAdmin && !editing && (
            <div className="actions" style={{ justifyContent: "center", margin: "0 0 22px" }}>
              <button type="button" className="btn-primary" onClick={() => { setDraft({ ...EMPTY, ...PRESETS.notice }); setEditing(true); setError(""); }}>새 공지 쓰기</button>
              {selected && <button type="button" className="btn-ghost" onClick={() => { setDraft(selected); setEditing(true); setError(""); }}>이 공지 수정</button>}
              {selected && <button type="button" className="btn-ghost" onClick={deleteNotice}>삭제</button>}
            </div>
          )}

          {me.role && error && <p className="error-text" role="alert" style={{ textAlign: "center" }}>{error}</p>}

          <div className="layout">
            {editing && isAdmin && (
              <Editor draft={draft} setDraft={setDraft} busy={busy} onSave={saveNotice} onCancel={() => setEditing(false)} />
            )}
            <div className="preview-col" style={editing ? undefined : { gridColumn: "1 / -1", maxWidth: 640, margin: "0 auto", width: "100%" }}>
              {preview ? (
                <>
                  {isAdmin && !editing && (
                    <p className="visibility">{preview.published ? "공개 공지 · 로그인 없이 열람 가능" : "길드 전용 · 로그인 필요"}</p>
                  )}
                  <NoticeCard ref={cardRef} notice={preview} />
                  <div className="actions" style={{ justifyContent: "center" }}>
                    {!editing && <button type="button" className="btn-primary" onClick={() => copy(noticeUrl(preview.id), "공지 링크를 복사했어요. 카톡에 붙여넣어 주세요.")}>공지 링크 복사</button>}
                    <button type="button" className="btn-dark" onClick={share}>공유</button>
                    <button type="button" className="btn-dark" onClick={savePng}>이미지 저장</button>
                    <button type="button" className="btn-ghost" onClick={() => copy(noticeText(preview), "공지 텍스트를 복사했어요. 카카오톡에 붙여넣으세요.")}>텍스트 복사</button>
                  </div>
                  {!me.role && <button type="button" className="btn-primary settings" onClick={openLogin}>로그인하고 확인 표시하기</button>}
                </>
              ) : (
                !lockedLink && <section className="panel"><p className="empty">아직 표시할 공지가 없어요.{isAdmin ? " ‘새 공지 쓰기’를 눌러 첫 공지를 올려 주세요." : ""}</p></section>
              )}
            </div>
          </div>

          {me.role === "guild" && selected && !editing && (
            <div className="stack" style={{ maxWidth: 640, marginLeft: "auto", marginRight: "auto" }}>
              <ConfirmBox
                key={selected.id}
                mine={myConfirmation}
                myComment={comments[0]?.body}
                onSubmit={(body) => run(async () => {
                  await api(`/api/notices/${selected.id}/comments`, { method: "POST", body: JSON.stringify({ body }) });
                  await load(); showToast("확인 완료! 관리자에게 전달됐어요.");
                }, "확인 표시에 실패했어요. 다시 눌러 주세요.")}
              />
            </div>
          )}

          {isAdmin && selected && !editing && (
            <div className="stack" style={{ maxWidth: 860, marginLeft: "auto", marginRight: "auto" }}>
              <section className="panel" aria-label="확인 현황">
                <h2>확인 현황</h2>
                <p className="hint">확인 {confirmedRoster.length + confirmedOthers.length}명 · 미확인 {unconfirmed.length}명 (길드 명단 {rosterNames.length}명 기준) · 이 현황은 관리자만 볼 수 있어요.</p>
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
                    {rosterNames.length === 0 ? <p className="empty">길드 명단이 비어 있어요. 아래에서 명단을 등록해 주세요.</p>
                      : unconfirmed.length === 0 ? <p className="empty">전원 확인했어요.</p>
                      : <ul>{unconfirmed.map((name) => <li key={name}>{name}</li>)}</ul>}
                  </div>
                </div>
              </section>
              <AdminComments comments={comments} onDelete={(id) => run(async () => {
                await api(`/api/comments/${id}`, { method: "DELETE" }); await load(); showToast("댓글을 삭제했어요.");
              }, "댓글 삭제에 실패했어요.")} />
            </div>
          )}

          {isAdmin && (
            <div className="stack" style={{ maxWidth: 860, marginLeft: "auto", marginRight: "auto" }}>
              <RosterAdmin roster={data.roster} run={run} reload={load} showToast={showToast} />
              <PasswordAdmin showToast={showToast} />
            </div>
          )}
        </>
      )}

      {copyFallback && (
        <div className="panel overlay-panel" role="dialog" aria-label="직접 복사">
          <p>자동 복사가 막혀 있어요. 아래 글을 길게 눌러 복사해 주세요.</p>
          <textarea aria-label="직접 복사" readOnly rows={5} value={copyFallback} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn-dark" onClick={() => setCopyFallback("")}>닫기</button>
        </div>
      )}

      {imageView && (
        <div className="image-overlay" role="dialog" aria-label="공지 카드 이미지">
          <p>이미지를 <b>길게 눌러</b> 저장하세요.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageView} alt="공지 카드 이미지" />
          <button type="button" className="btn-dark" onClick={() => setImageView("")}>닫기</button>
        </div>
      )}

      <div className={`toast${toast ? " show" : ""}`} role="status">{toast}</div>
    </main>
  );
}

function LoginForm({ busy, error, onLogin }: { busy: boolean; error: string; onLogin: (m: Role, n: string, p: string) => void }) {
  const [mode, setMode] = useState<Role>("guild");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  return (
    <section className="panel login-wrap" aria-label="로그인">
      <div className="login-tabs" role="group" aria-label="로그인 종류">
        <button type="button" aria-pressed={mode === "guild"} onClick={() => setMode("guild")}>길드원</button>
        <button type="button" aria-pressed={mode === "admin"} onClick={() => setMode("admin")}>관리자</button>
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
        <input id="login-pw" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          onKeyDown={(e) => { if (e.key === "Enter") onLogin(mode, nickname, password); }} />
      </div>
      <label style={{ display: "block", marginBottom: 14 }}>
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> 비밀번호 보기
      </label>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => onLogin(mode, nickname, password)}>
        {busy ? "확인 중…" : "로그인"}
      </button>
      <p className="hint" style={{ marginTop: 14 }}>{mode === "guild" ? "길드 공용 비밀번호는 길드마스터에게 문의해 주세요." : "길드마스터 도달 전용입니다."}</p>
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
      <label className="publish">
        <input type="checkbox" checked={draft.published} onChange={(e) => set({ published: e.target.checked })} />
        전체 공개 · 로그인 없이도 읽을 수 있게 하기 (끄면 길드원만 봐요)
      </label>
      {!draft.id && (
        <nav className="presets" aria-label="공지 양식 선택" style={{ justifyContent: "flex-start" }}>
          {([["notice", "일반 공지"], ["event", "이벤트 · 보상"], ["guild", "길드전 · 참여 안내"], ["urgent", "점검 · 긴급 안내"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={draft.category === key}
              onClick={() => setDraft({ ...draft, ...PRESETS[key], published: draft.published, theme: draft.theme })}>{label}</button>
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

function ConfirmBox({ mine, myComment, onSubmit }: {
  mine?: Confirmation; myComment?: string; onSubmit: (body: string) => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  if (mine) {
    return (
      <section className="panel confirm-box done" aria-label="확인 표시">
        <h2>확인 완료 ✓</h2>
        <p className="hint">{fmtTime(mine.confirmed_at)}에 확인했어요.{myComment ? ` 남긴 말: “${myComment}”` : ""}</p>
      </section>
    );
  }
  return (
    <section className="panel confirm-box" aria-label="확인 표시">
      <h2>공지 확인</h2>
      <p className="hint">공지를 읽었으면 아래 버튼을 눌러 주세요. 확인 여부는 관리자에게만 보여요.</p>
      <div className="field">
        <label htmlFor="comment-body">관리자에게 한마디 (안 써도 돼요)</label>
        <input id="comment-body" value={body} maxLength={500} placeholder="예) 참여할게요!" onChange={(e) => setBody(e.target.value)} />
      </div>
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={async () => {
        setBusy(true); try { await onSubmit(body.trim() || "확인했습니다."); } finally { setBusy(false); }
      }}>{busy ? "보내는 중…" : "확인했어요"}</button>
    </section>
  );
}

function AdminComments({ comments, onDelete }: { comments: NoticeComment[]; onDelete: (id: string) => Promise<void> }) {
  return (
    <section className="panel" aria-label="확인 댓글">
      <h2>확인 댓글 ({comments.length})</h2>
      {comments.length === 0 ? <p className="empty">아직 확인 댓글이 없어요.</p> : comments.map((c) => (
        <div className="comment-item" key={c.id}>
          <div>
            <span className="who">{c.nickname}</span>{" "}
            <span className="when">{fmtTime(c.created_at)}</span>
            <div>{c.body}</div>
          </div>
          <button type="button" className="del" onClick={() => onDelete(c.id)}>삭제</button>
        </div>
      ))}
    </section>
  );
}

function RosterAdmin({ roster, run, reload, showToast }: {
  roster: RosterMember[]; run: (task: () => Promise<void>, fallback: string) => Promise<void>;
  reload: () => Promise<unknown>; showToast: (m: string) => void;
}) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details className="panel" open={roster.length === 0}>
      <summary>길드 명단 관리 ({roster.length}명)</summary>
      <p className="hint">
        명단에 있는 닉네임만 길드원 로그인을 할 수 있고, 미확인자 집계 기준이 돼요. 쉼표나 줄바꿈으로 여러 명을 한 번에 넣을 수 있어요.
        {roster.length === 0 && " 지금은 명단이 비어 있어서 아무 닉네임이나 로그인돼요."}
      </p>
      <div className="field">
        <label htmlFor="roster-input">닉네임 추가</label>
        <textarea id="roster-input" rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="예) rosebin, 길드원2" />
      </div>
      <button type="button" className="btn-dark" disabled={busy} onClick={async () => {
        const nicknames = input.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
        if (!nicknames.length) return;
        setBusy(true);
        await run(async () => {
          await api("/api/roster", { method: "POST", body: JSON.stringify({ nicknames }) });
          setInput(""); await reload(); showToast(`길드 명단에 ${nicknames.length}명 추가했어요.`);
        }, "명단 추가에 실패했어요.");
        setBusy(false);
      }}>{busy ? "추가 중…" : "명단에 추가"}</button>
      <div className="chip-row" style={{ marginTop: 16 }}>
        {roster.map((r) => (
          <span className="chip" key={r.nickname}>{r.nickname}
            <button type="button" aria-label={`${r.nickname} 명단에서 삭제`} onClick={() => {
              if (!confirm(`${r.nickname}님을 명단에서 뺄까요? 이후 이 닉네임으로는 로그인할 수 없어요.`)) return;
              run(async () => {
                await api("/api/roster", { method: "DELETE", body: JSON.stringify({ nickname: r.nickname }) });
                await reload(); showToast(`${r.nickname}님을 명단에서 뺐어요.`);
              }, "명단 삭제에 실패했어요.");
            }}>×</button>
          </span>
        ))}
      </div>
    </details>
  );
}

function PasswordAdmin({ showToast }: { showToast: (m: string) => void }) {
  const [target, setTarget] = useState<"guild" | "admin">("guild");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const label = target === "guild" ? "길드 공용" : "관리자";
  const type = show ? "text" : "password";
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setDone("");
    if (!current) return setError("현재 관리자 비밀번호를 먼저 입력해 주세요.");
    if (next.length < 8 || next.length > 128) return setError("새 비밀번호는 8~128자로 정해 주세요.");
    if (next !== again) return setError("새 비밀번호 두 칸이 서로 달라요. 다시 확인해 주세요.");
    setBusy(true);
    try {
      await api("/api/admin/password", { method: "POST", body: JSON.stringify({ target, current, next }) });
      setDone(target === "guild" ? "길드 공용 비밀번호를 바꿨어요. 길드원에게 새 비밀번호를 알려 주세요." : "관리자 비밀번호를 바꿨어요.");
      showToast(`${label} 비밀번호 변경 완료`);
      setCurrent(""); setNext(""); setAgain("");
    } catch (err) { setError(errMsg(err, "변경에 실패했어요.")); }
    finally { setBusy(false); }
  }
  return (
    <section id="passwords" className="panel">
      <h2>비밀번호 변경</h2>
      <div className="login-tabs">
        {(["guild", "admin"] as const).map((t) => (
          <button key={t} type="button" disabled={busy} aria-pressed={t === target}
            onClick={() => { setTarget(t); setNext(""); setAgain(""); setError(""); setDone(""); }}>
            {t === "guild" ? "길드 공용" : "관리자"}
          </button>
        ))}
      </div>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="pw-current">현재 관리자 비밀번호</label>
          <input id="pw-current" type={type} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw-next">새 {label} 비밀번호 (8자 이상)</label>
          <input id="pw-next" type={type} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw-again">새 {label} 비밀번호 한 번 더</label>
          <input id="pw-again" type={type} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </div>
        <label style={{ display: "block", marginBottom: 14 }}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> 비밀번호 보기
        </label>
        {error && <p className="error-text" role="alert">{error}</p>}
        {done && <p role="status">{done}</p>}
        <button type="submit" disabled={busy} className="btn-dark">{busy ? "저장 중…" : `${label} 비밀번호 변경`}</button>
      </form>
    </section>
  );
}
