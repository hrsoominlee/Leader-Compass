export function Flash({ m, e }: { m?: string; e?: string }) {
  if (e) return <p className="alert" style={{ marginBottom: 14 }}>{e}</p>;
  if (m) return <p className="okbox" style={{ marginBottom: 14 }}>{m}</p>;
  return null;
}
export type SP = Promise<{ m?: string; e?: string; f?: string }>;
