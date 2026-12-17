import { redirect } from "next/navigation";
import { requireLeader } from "@/lib/auth";
import { loadGrow } from "@/lib/grow-screen";
import { getSuggestion } from "@/lib/grow-suggest";
import { Top } from "@/components/lc/Top";
import { StepHead } from "@/components/lc/StepHead";
import { GrowNotes } from "@/components/lc/GrowFrame";
import { GoalForm } from "@/components/lc/GoalForm";

// S1 목표 정하기: 후보(?c=)나 빈 칸으로 새 계획을 만들거나, 진행 중인 계획의 1단계 문장을 고친다.
export default async function GoalPage({ searchParams }: { searchParams: Promise<{ s?: string; old?: string; nw?: string; metric?: string }> }) {
  const u = await requireLeader(); const sp = await searchParams;
  const g = await loadGrow({ id: u.id, orgId: u.orgId, name: u.name });
  const seen = u.growthSeenSteps;
  if (g?.h.state === "LEGACY") redirect("/me/grow");
  if (g) {
    const h = g.h;
    return (
      <>
        <Top back="/me/grow?step=1" title="목표 정하기" />
        <main>
          <StepHead view={1} now={g.v.steps!.now} states={g.v.steps!.steps} autoOpen={!seen.includes(1)} />
          <GoalForm edit init={{ id: h.id, situation: h.situation, newB: h.newB, oldB: h.oldB, metric: h.metric, mode: h.mode, cueTimes: g.v.plan.cueTimes }} />
          <GrowNotes />
        </main>
      </>
    );
  }
  const c = sp.s ? await getSuggestion({ id: u.id, orgId: u.orgId }, sp.s) : null;
  return (
    <>
      <Top back="/me/grow" title="목표 정하기" />
      <main>
        <StepHead view={1} now={1} states={["now", "locked", "locked", "locked", "locked", "locked", "locked", "locked"]} autoOpen={!seen.includes(1)} />
        <GoalForm edit={false} init={{ situation: "", newB: c?.newB ?? (sp.nw ?? "").slice(0, 300), oldB: c?.oldB ?? (sp.old ?? "").slice(0, 300), metric: c?.metric ?? (sp.metric ?? "").slice(0, 300), mode: "", cueTimes: [], origin: c?.id ?? "custom", basis: c?.basis ?? "" }} />
        <GrowNotes />
      </main>
    </>
  );
}
