export const ADMIN_NAME = "도달";
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** 새 비밀번호 규칙. 문제가 없으면 null, 있으면 안내 문구. */
export function passwordProblem(next: string): string | null {
  if (next.length < PASSWORD_MIN || next.length > PASSWORD_MAX)
    return `새 비밀번호는 ${PASSWORD_MIN}~${PASSWORD_MAX}자로 정해 주세요.`;
  return null;
}

/** 길드원 로그인 닉네임 규칙. 명단이 비어 있으면(처음 세팅) 누구나 허용. */
export function guildNicknameProblem(nickname: string, roster: string[]): string | null {
  if (!nickname) return "닉네임을 입력해 주세요.";
  if (nickname === ADMIN_NAME) return "관리자 닉네임으로는 길드원 로그인을 할 수 없어요.";
  if (roster.length > 0 && !roster.includes(nickname))
    return "길드 명단에 없는 닉네임이에요. 길드마스터에게 등록을 요청해 주세요.";
  return null;
}
