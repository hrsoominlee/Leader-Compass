"use client";
// 서버 액션을 부르는 폼. 액션은 { ok, error, field }를 돌려준다(grow-actions.ts).
// - 버튼 name/value는 서버 액션에 실리지 않으므로(Next), 눌린 버튼의 data-op로 액션을 고르고 name/value는 직접 FormData에 넣는다.
// - 실패하면 field 칸 옆(<FieldErr name>)에, field가 없으면 폼 맨 아래에 이유를 보여 준다. 성공하면 redirect로 가거나 화면을 다시 불러온다.
import { createContext, useContext, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

export type ActRes = { ok: boolean; error?: string; field?: string; [k: string]: unknown };
export type Act = (f: FormData) => Promise<ActRes>;
type Ctx = { error: string | null; field: string | null; pending: boolean };
const C = createContext<Ctx>({ error: null, field: null, pending: false });

export function AForm({ action, actions, children, className, redirect, after, id, style, confirmText }: {
  action?: Act; actions?: Record<string, Act>; children: ReactNode; className?: string; id?: string; style?: React.CSSProperties;
  redirect?: string | ((r: ActRes) => string | null); after?: (r: ActRes) => void; confirmText?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<{ error: string; field: string | null } | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const sub = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const act = (sub?.dataset.op && actions?.[sub.dataset.op]) || action;
    if (!act) return;
    if (sub?.dataset.confirm && !window.confirm(sub.dataset.confirm)) return;
    const fd = new FormData(e.currentTarget);
    if (sub?.name) fd.set(sub.name, sub.value);
    start(async () => {
      const r = await act(fd);
      if (!r.ok) {
        setErr({ error: r.error ?? "저장하지 못했어요. 다시 시도해 주세요.", field: (r.field as string) ?? null });
        if (r.field) (ref.current?.elements.namedItem(r.field) as HTMLElement | null)?.focus?.();
        return;
      }
      setErr(null);
      after?.(r);
      const to = typeof redirect === "function" ? redirect(r) : redirect;
      if (to) router.push(to); else router.refresh();
    });
  };
  return (
    <C.Provider value={{ error: err?.error ?? null, field: err?.field ?? null, pending }}>
      <form ref={ref} id={id} className={className} style={style} onSubmit={submit} noValidate>
        {children}
        {err && !err.field && <p className="t14 errtxt" role="alert" style={{ marginTop: "var(--s-12)" }}><i className="ic s20 i-alert" />{err.error}</p>}
      </form>
    </C.Provider>
  );
}
export function FieldErr({ name }: { name: string }) {
  const { error, field } = useContext(C);
  if (!error || field !== name) return null;
  return <p className="t14 errtxt" role="alert"><i className="ic s20 i-alert" />{error}</p>;
}
export const useFormState = () => useContext(C);
export function Submit({ children, className = "btn primary lg wide", op, disabled, confirm, name, value, style }: {
  children: ReactNode; className?: string; op?: string; disabled?: boolean; confirm?: string; name?: string; value?: string; style?: React.CSSProperties;
}) {
  const { pending } = useContext(C);
  return <button type="submit" className={className} data-op={op} data-confirm={confirm} name={name} value={value} style={style} disabled={disabled || pending} aria-busy={pending}>{children}</button>;
}
