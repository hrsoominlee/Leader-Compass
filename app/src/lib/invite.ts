import { db } from "./db";

// 초대 링크 토큰. 메신저가 링크 끝의 '-'나 '_'를 잘라 먹지 않도록 영문 소문자와 숫자만 쓴다.
export const inviteToken = () => {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => a[x % 36]).join("");
};

// 링크를 복사하다 붙은 따옴표·마침표·괄호, 줄바꿈을 걷어 낸다.
export const cleanToken = (t: string) => decodeURIComponent(t).trim().replace(/[^A-Za-z0-9_-]+$/, "").replace(/^[^A-Za-z0-9_-]+/, "");

export type InviteState =
  | { kind: "ok"; user: NonNullable<Awaited<ReturnType<typeof findByToken>>> }
  | { kind: "expired" }
  | { kind: "unknown" };

const findByToken = (t: string) => db.user.findUnique({ where: { inviteToken: t }, include: { org: true } });

export async function inviteState(raw: string): Promise<InviteState> {
  const t = cleanToken(raw);
  if (!t) return { kind: "unknown" };
  const u = await findByToken(t);
  if (!u) return { kind: "unknown" };
  if (u.inviteExpires && u.inviteExpires < new Date()) return { kind: "expired" };
  return { kind: "ok", user: u };
}

// 찾지 못한 링크: 다시 보내기로 새 링크가 생겼거나, 이미 비밀번호를 정해 링크를 다 쓴 경우가 대부분이다.
export const INVITE_UNKNOWN = "이 초대 링크는 더 이상 쓸 수 없습니다. 초대 메일을 다시 받았다면 가장 최근 링크를 열어 주세요. 이미 비밀번호를 정했다면 로그인해 주세요.";
export const INVITE_EXPIRED = "초대 링크의 사용 기간(14일)이 지났습니다. HR 담당자에게 초대를 다시 보내 달라고 요청해 주세요.";
