import Link from "next/link";

// 화면 머리. 탭 화면: 제목(또는 날짜) + 내 이름 머리글자(설정으로). 안쪽 화면: 뒤로 가기 + 이름.
export const initialOf = (name: string) => [...name.trim()][0] ?? "나";
export function Top({ title, date, back, initial }: { title?: string; date?: string; back?: string; initial?: string }) {
  if (back) return <header className="top back"><Link className="bk" href={back} aria-label="뒤로" /><span className="title">{title}</span></header>;
  return (
    <header className="top">
      {date ? <span className="t14 sub">{date}</span> : <span className="title">{title}</span>}
      {initial && <Link className="avatar" href="/me/settings" aria-label="내 정보와 설정">{initial}</Link>}
    </header>
  );
}
export const kstToday = (now = Date.now()) => {
  const k = new Date(now + 9 * 36e5);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${"일월화수목금토"[k.getUTCDay()]}요일`;
};
