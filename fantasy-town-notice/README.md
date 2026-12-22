# 판타지타운 공지 사이트 (Vercel + Supabase)

카카오톡 오픈채팅방 공지 카드 디자인 그대로, 실제 운영용으로 만든 웹사이트입니다.

- 관리자 **도달**만 공지 작성·수정·삭제 가능 (서버에서 매 요청 권한 검증)
- 길드원은 **닉네임 + 길드 공용 비밀번호**로 로그인해 공지 열람과 확인 댓글만 가능
- 공지별 확인자·미확인자 명단과 확인 시간 자동 집계 (길드 명단 관리 포함)
- 모든 데이터는 Supabase Postgres에 저장, 비밀번호는 scrypt 해시로 저장
- 이미지(PNG) 저장, 보낼 상대 선택(공유), 텍스트 복사, 모바일 최적화, 홈 화면 바로가기(PWA)

## 확인 버튼 변경 (2026-12-22)

- 카드 가운데 **금색 버튼이 진짜 확인 버튼**: 한 번 누르면 바로 확인 완료 (아래에 따로 있던 확인 상자는 없앰)
- 로그인 전에 누르면 로그인 창이 뜨고, 로그인하면 확인까지 이어짐
- 한마디는 확인한 뒤에 남기거나 고칠 수 있음 (안 써도 됨)
- 저장·공유하는 **이미지에는 버튼 대신 안내 글**이 들어가고, 공유·복사하는 글에는 공지 링크가 붙음
- DB 구조는 그대로라서 `schema.sql`을 다시 실행할 필요 없음

## v2 변경 사항 (2026-12-21)

- 길드원은 **길드 명단에 등록된 닉네임**으로만 로그인 (명단이 비어 있을 때만 아무 닉네임 허용, `도달` 사칭 차단)
- 길드원은 공지마다 **카드의 금색 버튼을 한 번**만 누름 (중복 확인 차단). 누가 확인했는지·댓글 목록은 **관리자만** 봄
- 공지별 **전체 공개** 옵션: 켜면 로그인 없이도 읽기 가능 (기본은 길드 전용)
- 길드 전용 공지 링크를 로그인 없이 열면 "길드원 전용 공지" 안내 + 로그인 창
- 저장·삭제·명단·댓글 등 모든 작업이 실패하면 이유를 화면에 표시
- 비밀번호 변경에 "한 번 더 입력" 칸과 "비밀번호 보기" 추가, 최소 8자
- 카카오톡 인앱 브라우저 안내 줄, 아이폰·카톡에서 이미지 저장 시 "길게 눌러 저장" 화면
- 성 일러스트(`public/town.svg`), 밝은 크림색 홈 화면 색상

> 이미 v1으로 Supabase를 만들어 둔 경우: `supabase/schema.sql`을 SQL Editor에서 **한 번 더 Run** 하면 `published` 칸만 추가됩니다(기존 데이터 유지).

## 구조

- Next.js(App Router) — 화면과 API를 한 프로젝트로 Vercel에 배포
- Supabase Postgres — `settings / notices / roster / comments / confirmations / login_attempts`
- 서버 전용 `service_role` 키로만 DB 접근. 모든 테이블 RLS 활성화 + 공개 정책 없음
  (anon 키로는 아무것도 읽거나 쓸 수 없음)
- 세션은 HMAC 서명된 httpOnly 쿠키(7일), 로그인 실패 횟수 제한(IP당 10분 10회)

---

## 배포 순서 (무료 플랜)

### 1단계. Supabase 프로젝트 만들기

1. https://supabase.com 접속 → 로그인(깃허브 계정 등) → **New project**
2. 이름 예: `fantasy-town-notice`, 데이터베이스 비밀번호는 안전한 곳에 보관, 리전은 가까운 곳(예: Northeast Asia - Seoul) 선택 → **Create new project** (무료 플랜)
3. 왼쪽 메뉴 **SQL Editor** → **New query** → 이 저장소의 `supabase/schema.sql` 내용을 전부 붙여넣고 **Run**
   - "Success. No rows returned"가 나오면 완료입니다. 다시 실행해도 안전합니다.
4. 왼쪽 메뉴 **Project Settings → API** 에서 두 값을 복사해 둡니다.
   - **Project URL** → `SUPABASE_URL`
   - **service_role** 키 → `SUPABASE_SERVICE_ROLE_KEY`
     - ⚠️ service_role 키는 서버 전용 비밀키입니다. 길드원에게 알려주거나 코드에 직접 넣지 마세요.

### 2단계. Vercel에 배포하기

방법 A (추천): 깃허브에 올리고 연결

1. 이 폴더를 깃허브 저장소에 올립니다. (`.env` 파일은 올리지 마세요. `.gitignore`에 이미 제외돼 있습니다.)
2. https://vercel.com 접속 → 로그인 → **Add New → Project** → 저장소 **Import**
3. Framework Preset이 **Next.js**로 잡혔는지 확인합니다. (빌드 명령은 기본값 그대로)
4. **Environment Variables**에 아래 5개를 입력합니다.

   | 이름 | 값 |
   |---|---|
   | `SUPABASE_URL` | 1단계에서 복사한 Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 1단계에서 복사한 service_role 키 |
   | `SESSION_SECRET` | 긴 무작위 문자열 32자 이상 (예: 비밀번호 생성기로 만든 40자) |
   | `INITIAL_ADMIN_PASSWORD` | 처음 관리자(도달) 로그인에 쓸 비밀번호 |
   | `INITIAL_GUILD_PASSWORD` | 처음 길드 공용 비밀번호 |

5. **Deploy** 클릭 → 끝나면 `https://프로젝트이름.vercel.app` 고정 주소가 생깁니다. 이 주소를 길드원에게 공유하세요.

방법 B: Vercel CLI

```bash
npm i -g vercel
vercel        # 처음 한 번 프로젝트 연결
vercel env add SUPABASE_URL production        # 나머지 4개도 같은 방식으로
vercel --prod
```

### 3단계. 첫 로그인 확인

1. 배포된 주소 접속 → **관리자 로그인**(아이디 도달 고정) → `INITIAL_ADMIN_PASSWORD`로 로그인
2. **새 공지 쓰기**로 첫 공지를 올리고, 아래 **길드 명단 관리**에 길드원 닉네임을 등록
3. 길드원에게는 주소와 길드 공용 비밀번호를 알려 주세요. 길드원은 닉네임+공용 비밀번호로 로그인합니다.
4. 비밀번호를 바꾸려면 관리자 화면 아래 **비밀번호 변경**에서 바꿉니다.
   - 바꾼 비밀번호는 DB에 저장되어 새로고침·재배포 후에도 유지됩니다.
   - `INITIAL_*` 환경변수는 최초 1회만 쓰입니다. 배포 후 Vercel 환경변수에서 지워도 됩니다.

### 홈 화면 바로가기

- 안드로이드 크롬: 주소 접속 → 메뉴(⋮) → **홈 화면에 추가** / **앱 설치**
- 아이폰 사파리: 공유 버튼 → **홈 화면에 추가**

---

## 로컬 개발

```bash
cp .env.example .env   # 값 채우기 (Supabase 프로젝트 필요)
npm install
npm run dev            # http://localhost:3000
npm test               # 인증/세션/입력검증 단위 테스트
npm run build          # 프로덕션 빌드 확인
```

## 운영 참고

- **무료 플랜 한도**: Supabase 무료 프로젝트는 일정 기간(현재 기준 약 1주일) 사용이 없으면 일시정지될 수 있습니다.
  그 경우 Supabase 대시보드에서 **Restore**를 누르면 다시 켜집니다. 길드원이 꾸준히 접속하면 문제 없습니다.
- Vercel 무료(Hobby) 플랜으로 충분합니다. 개인·비상업 용도 조건을 확인하세요.
- 길드 공용 비밀번호를 바꾸면 기존 길드원 세션은 만료(최대 7일) 전까지 유지됩니다.
  즉시 끊고 싶으면 Vercel에서 `SESSION_SECRET`을 바꾸고 재배포하세요(전원 재로그인).
- 공지를 삭제하면 그 공지의 댓글과 확인 기록도 함께 삭제됩니다.
