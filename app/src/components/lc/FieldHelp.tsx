"use client";
// 입력 칸 제목 옆 작은 ? 버튼. 누르면 "무엇을 적나요" 설명이 그 칸 위에 펼쳐진다(다시 누르면 접힘).
// 단계 제목 옆 ?(StepHead)와는 별개다. 문구는 lib/grow-help.ts.
import { useId, useState } from "react";
import { GROW_HELP, type GrowHelpKey } from "@/lib/grow-help";

export function HelpLabel({ k, as = "label", htmlFor, name, className, children }: { k: GrowHelpKey; as?: "label" | "span" | "legend" | "h2"; htmlFor?: string; name: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = (
    <button type="button" className="fq" aria-expanded={open} aria-controls={id} aria-label={`${name} 작성 안내`} onClick={() => setOpen(!open)}><i className="ic s16 i-help" /></button>
  );
  const body = <p id={id} className="fq-body t14" hidden={!open}>{GROW_HELP[k]}</p>;
  if (as === "legend") return <><legend className={className}>{children}{btn}</legend>{body}</>;
  const Tag = as;
  return (
    <div className="fq-wrap">
      <div className="fq-row">{Tag === "label" ? <label htmlFor={htmlFor} className={className}>{children}</label> : <Tag className={className}>{children}</Tag>}{btn}</div>
      {body}
    </div>
  );
}
