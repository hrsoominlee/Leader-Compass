import { logHabitAs } from "@/app/me/actions";

export const LOG_LABEL: Record<string, string> = { s: "했어요", f: "못 했어요", n: "상황 없었어요" };

// 오늘 기록 버튼 3칸. 홈 "오늘의 행동"과 성장 계획이 같이 쓴다. 바깥 form 안에 넣고, form에 hidden id(습관 id)를 둔다.
// 버튼별 값은 formAction에 bind로 넘긴다(button name/value가 서버 액션에 실리지 않아서).
export function LogButtons({ today }: { today?: string | null }) {
  return (
    <div className="logbtns" role="group" aria-label="오늘 기록">
      {(["s", "f", "n"] as const).map((k) => (
        <button key={k} className="btn gh" aria-pressed={today === k} formAction={logHabitAs.bind(null, k)}>{LOG_LABEL[k]}</button>
      ))}
    </div>
  );
}
