import { Top } from "@/components/lc/Top";

export default function Loading() {
  return (
    <>
      <Top title="내 진단" />
      <main aria-busy="true">
        <div style={{ display: "grid", gap: "var(--s-12)", paddingTop: "var(--s-24)" }}>
          <div className="sk line pulse" style={{ width: "40%", height: "22px" }} />
          {[0, 1, 2, 3].map((i) => <div key={i} className="sk pulse" style={{ height: "72px" }} />)}
          <div className="sk line pulse" style={{ width: "50%", marginTop: "var(--s-24)", height: "18px" }} />
          {[0, 1, 2, 3].map((i) => <div key={i} className="sk line pulse" style={{ height: "28px" }} />)}
        </div>
      </main>
    </>
  );
}
