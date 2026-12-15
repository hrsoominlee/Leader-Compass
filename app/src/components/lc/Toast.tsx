"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export type ToastData = { text: string; plus?: string; link?: { href: string; label: string }; praise?: boolean };
// 탭 바 위에 잠깐 뜨는 토스트(role=status). 3초 뒤(링크가 있으면 5초) 사라진다.
export function useToast() {
  const [t, setT] = useState<ToastData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((x: ToastData) => { setT(x); clearTimeout(timer.current); timer.current = setTimeout(() => setT(null), x.link ? 5000 : 3000); }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [t, show] as const;
}
export function Toast({ t }: { t: ToastData | null }) {
  return (
    <div role="status" aria-live="polite">
      {t && <div className={`toast${t.praise ? " praise" : ""}`}><span className="t16 strong">{t.text}</span>{t.plus && <span className="t14 pv">{t.plus}</span>}{t.link && <a href={t.link.href}>{t.link.label}</a>}</div>}
    </div>
  );
}
