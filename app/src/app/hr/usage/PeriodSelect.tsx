"use client";
import { useRouter } from "next/navigation";

export function PeriodSelect({ value, options, sort }: { value: string; options: { key: string; label: string }[]; sort: string }) {
  const r = useRouter();
  return (
    <div className="persel">
      <label htmlFor="per" style={{ margin: 0, fontWeight: 400 }}>기간</label>
      <select id="per" value={value} onChange={(e) => r.push(`/hr/usage?p=${e.target.value}${sort === "questions" ? "&sort=questions" : ""}`)}>
        {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </div>
  );
}
