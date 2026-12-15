// Vercel 빌드(package.json "vercel-build"). 운영 배포일 때만 DB 마이그레이션을 적용하고,
// 미리보기 배포는 운영 DB를 건드리지 않는다. 주소 값은 로그에 찍지 않는다.
import { execSync } from "node:child_process";
import { appDbUrl, migrateDbUrl } from "../src/lib/db-url.mjs";

const run = (cmd, env = process.env) => execSync(cmd, { stdio: "inherit", env });
const prod = process.env.VERCEL_ENV === "production";

run("npx prisma generate");
if (prod) {
  const url = migrateDbUrl();
  if (!url) {
    console.error("DB 주소가 없습니다. Vercel Storage에서 DB를 연결하거나 DATABASE_URL을 넣어 주세요.");
    process.exit(1);
  }
  console.log("운영 배포: prisma migrate deploy");
  run("npx prisma migrate deploy", { ...process.env, DATABASE_URL: url });
} else {
  console.log(`마이그레이션 건너뜀(VERCEL_ENV=${process.env.VERCEL_ENV || "없음"})`);
}
// next build 중 페이지 수집 단계도 같은 주소 규칙을 쓰도록 DATABASE_URL을 맞춘다.
const app = appDbUrl();
run("npx next build", app ? { ...process.env, DATABASE_URL: app } : process.env);
