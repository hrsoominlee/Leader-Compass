// 원본 결과지 임시 보관(기획서 9장 결정 1 기본안): HR 확정 때까지 AES-256-GCM 암호문으로 DB에 두고,
// 연결된 진단이 모두 확정되거나 30일이 지나면 지운다. 그 뒤에는 점수 줄의 쪽·위치 근거만 남는다.
// 키: DIAG_FILE_KEY(32바이트, base64 또는 hex 64자). 없거나 잘못되면 원본을 보관하지 않고(null) 업로드는 그대로 진행한다.
import crypto from "node:crypto";
import { db } from "./db";

export const FILE_RETENTION_DAYS = 30;

function key(): { key: Buffer; id: string } | null {
  const v = process.env.DIAG_FILE_KEY?.trim();
  if (!v) return null;
  const buf = /^[0-9a-f]{64}$/i.test(v) ? Buffer.from(v, "hex") : Buffer.from(v, "base64");
  if (buf.length !== 32) { console.error("DIAG_FILE_KEY 길이가 32바이트가 아니어서 원본 결과지를 보관하지 않습니다."); return null; }
  return { key: buf, id: process.env.DIAG_FILE_KEY_ID?.trim() || "k1" };
}
export const fileStoreReady = () => key() !== null;

export function encrypt(plain: Buffer, k = key()) {
  if (!k) return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k.key, iv);
  const data = Buffer.concat([c.update(plain), c.final()]);
  return { iv, tag: c.getAuthTag(), data, keyId: k.id };
}

export function decrypt(x: { iv: Uint8Array; tag: Uint8Array; data: Uint8Array }, k = key()) {
  if (!k) return null;
  const d = crypto.createDecipheriv("aes-256-gcm", k.key, Buffer.from(x.iv));
  d.setAuthTag(Buffer.from(x.tag));
  return Buffer.concat([d.update(Buffer.from(x.data)), d.final()]);
}

// 원본 저장. 키가 없으면 null(보관 안 함). 돌려준 id를 Diagnostic.fileId에 넣는다.
export async function storeOriginal(orgId: string, fileName: string, mime: string, buf: ArrayBuffer | Buffer, now = new Date()): Promise<string | null> {
  const plain = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const e = encrypt(plain);
  if (!e) return null;
  const f = await db.diagnosticFile.create({
    data: { orgId, fileName: fileName.slice(0, 200), mime: mime.slice(0, 100), size: plain.length, keyId: e.keyId, iv: e.iv, tag: e.tag, data: e.data, expiresAt: new Date(now.getTime() + FILE_RETENTION_DAYS * 864e5) },
    select: { id: true },
  });
  return f.id;
}

// HR 확인 화면에서 원본 열기. 회사(orgId)로 거르고, 기한이 지났거나 키가 없으면 null.
export async function readOriginal(orgId: string, fileId: string, now = new Date()) {
  const f = await db.diagnosticFile.findFirst({ where: { id: fileId, orgId, expiresAt: { gt: now } } });
  if (!f) return null;
  try {
    const data = decrypt(f);
    return data ? { fileName: f.fileName, mime: f.mime, data } : null;
  } catch {
    console.error("원본 결과지 복호화 실패(키가 바뀌었을 수 있음):", f.id);
    return null;
  }
}

// 지울 대상: 기한 지남, 연결된 진단이 없음(진단 삭제), 연결된 진단이 모두 확정됨.
// 배포에서는 /api/cron/purge-diag-files를 하루 한 번 부른다(vercel.json crons). 확정·삭제 때도 바로 부른다.
export async function purgeDiagnosticFiles(opts: { now?: Date; orgId?: string; fileId?: string } = {}) {
  const now = opts.now ?? new Date();
  const where = { ...(opts.orgId ? { orgId: opts.orgId } : {}), ...(opts.fileId ? { id: opts.fileId } : {}) };
  const expired = await db.diagnosticFile.deleteMany({ where: { ...where, expiresAt: { lte: now } } });
  // 저장 직후 진단이 생기기 전 파일을 지우지 않도록, 파일을 지정하지 않은 정리에서는 10분 지난 것만 본다.
  const settled = opts.fileId ? {} : { createdAt: { lte: new Date(now.getTime() - 10 * 60e3) } };
  const done = await db.diagnosticFile.deleteMany({ where: { ...where, ...settled, diagnostics: { none: { status: { not: "CONFIRMED" } } } } });
  return { deleted: expired.count + done.count };
}
