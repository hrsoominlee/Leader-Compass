// DB 접속 주소 고르기. 앱(lib/db.ts)과 배포 빌드(deploy/vercel-build.mjs)가 같은 규칙을 쓴다.
// - 로컬·직접 설정: DATABASE_URL(앱), DIRECT_URL(마이그레이션, 없으면 DATABASE_URL)
// - Vercel Marketplace의 Supabase 연결: POSTGRES_PRISMA_URL(앱, 트랜잭션 풀러 6543),
//   POSTGRES_URL_NON_POOLING(마이그레이션). Supabase가 넣는 이름을 먼저 쓰고 없으면 DATABASE_URL.

/** 서버리스에서 트랜잭션 풀러(pgbouncer)로 붙을 때 Prisma에 필요한 값을 보탠다. */
function forPooler(url) {
  const u = new URL(url);
  if (!u.searchParams.has("pgbouncer")) u.searchParams.set("pgbouncer", "true");
  if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", "1");
  return u.toString();
}

/** 앱이 쓰는 주소. @returns {string | undefined} */
export function appDbUrl(env = process.env) {
  if (env.POSTGRES_PRISMA_URL) return forPooler(env.POSTGRES_PRISMA_URL);
  return env.DATABASE_URL || undefined;
}

/** 마이그레이션이 쓰는 주소(풀러를 거치지 않는 연결). @returns {string | undefined} */
export function migrateDbUrl(env = process.env) {
  return env.POSTGRES_URL_NON_POOLING || env.DIRECT_URL || env.DATABASE_URL || undefined;
}
