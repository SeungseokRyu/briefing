// GitHub Pages용 정적 사이트 만들기: 뉴스를 수집·분석해 dist/에 index.html + digest.json을 쓴다
// GitHub Actions가 정해진 주기로 실행한다 (.github/workflows/pages.yml). 내 컴퓨터에서는 `npm run build`.
import "dotenv/config";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { buildDigest } from "./lib/digest.js";

const out = new URL("./dist/", import.meta.url);
const digest = await buildDigest({ demo: process.argv.includes("--demo") });
digest.hosted = { everyMinutes: Number(process.env.UPDATE_EVERY) || 60 };

// 수집이 통째로 실패했으면 빈 사이트로 덮어쓰지 않고 실패 처리 (이전 사이트가 그대로 남음)
if (!digest.items.length) {
  console.error("기사를 하나도 못 받았습니다:\n" + digest.errors.join("\n"));
  process.exit(1);
}

await mkdir(out, { recursive: true });
await copyFile(new URL("./public/index.html", import.meta.url), new URL("index.html", out));
await writeFile(new URL("digest.json", out), JSON.stringify(digest));
await writeFile(new URL(".nojekyll", out), "");
console.log(`dist/ 생성: 기사 ${digest.items.length}건, 출처 오류 ${digest.errors.length}건${digest.aiUsed ? ", Claude 분석" : ""}`);
process.exit(0); // RSS 연결이 남아 프로세스가 안 끝나는 것 방지
