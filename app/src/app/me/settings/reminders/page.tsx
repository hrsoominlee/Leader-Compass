import { requireLeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { Top } from "@/components/lc/Top";
import { ReminderForm } from "@/components/lc/ReminderForm";

export default async function RemindersPage() {
  const u = await requireLeader();
  const r = await db.reminderSetting.findUnique({ where: { leaderId: u.id } });
  return (
    <>
      <Top back="/me/settings" title="성장 계획 알림" />
      <main>
        <ReminderForm init={{ cueOn: r?.cueOn ?? true, dayEndOn: r?.dayEndOn ?? true, dayEndTime: r?.dayEndTime ?? "18:00" }} />
        <h2 className="t14 strong" style={{ marginTop: "var(--s-32)" }}>단계마다 알림이 달라요</h2>
        <dl className="dlist t14">
          <div><dt>관찰</dt><dd>하루 끝에 기록하라고만 알려요.</dd></div>
          <div><dt>실행</dt><dd>상황 시간에 새 행동을 떠올려 드리고, 기록이 없으면 하루 끝에 한 번 알려요.</dd></div>
          <div><dt>유지</dt><dd>알림을 보내지 않아요.</dd></div>
        </dl>
        <p className="t12 sub" style={{ marginTop: "var(--s-16)" }}>알림 내용에 행동 이름은 넣지 않고, 회사는 이 설정을 볼 수 없어요.</p>
      </main>
    </>
  );
}
