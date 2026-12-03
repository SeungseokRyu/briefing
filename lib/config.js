// 설정 읽기: feeds.json(수집처·시트·주제 키워드) + config.json(개인 설정: Substack, 즐겨찾기, 관심사)
import { readFile } from "node:fs/promises";

// config.json에 "favorites"를 여러 줄로 적어도 모두 모아 준다 (JSON은 같은 키가 반복되면 마지막만 남기 때문)
function collectRepeated(raw, key) {
  const out = [];
  for (const m of raw.matchAll(new RegExp(`"${key}"\\s*:\\s*(\\[[^\\]]*\\])`, "g"))) {
    try {
      out.push(...JSON.parse(m[1]));
    } catch {}
  }
  return [...new Set(out.map((s) => String(s).trim()).filter(Boolean))];
}

export async function loadConfig() {
  const base = JSON.parse(await readFile(new URL("../feeds.json", import.meta.url), "utf8"));
  const raw = await readFile(new URL("../config.json", import.meta.url), "utf8");
  const mine = JSON.parse(raw);
  const substack = { feeds: [], maxPerFeed: 5, ...(mine.substack || {}) };
  substack.favorites = collectRepeated(raw, "favorites");
  return {
    ...base,
    substack,
    interests: mine.interests || [],
    cacheMinutes: mine.cacheMinutes || 10,
  };
}
