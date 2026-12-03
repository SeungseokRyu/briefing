// 수집 → 분석 → 번역까지 한 번에. 로컬 서버(server.js)와 GitHub Pages용 빌드(build.js)가 함께 쓴다
import { loadConfig } from "./config.js";
import { fetchAll } from "./sources.js";
import { rankAll } from "./rank.js";
import { demoItems } from "./demo.js";
import { translateDigest } from "./translate.js";

export async function buildDigest({ demo = false } = {}) {
  const config = await loadConfig();
  const errors = [];
  let items;
  if (demo) {
    items = demoItems();
  } else {
    const r = await fetchAll(config);
    items = r.items;
    errors.push(...r.errors);
  }

  const ranked = await rankAll(items, config);
  if (ranked.aiError) errors.push(`AI 분석 실패(규칙 점수로 표시): ${ranked.aiError}`);
  // 해외 기사 한국어 번역 (실패해도 원문으로 표시)
  try {
    errors.push(...(await translateDigest(ranked)));
  } catch (e) {
    errors.push(`번역 실패(원문 표시): ${e.message}`);
  }
  return {
    generatedAt: new Date().toISOString(),
    demo,
    aiUsed: ranked.aiUsed,
    briefing: ranked.briefing,
    errors,
    items: ranked.items,
    sheets: ranked.sheets,
    subjects: ranked.subjects,
    cacheMinutes: config.cacheMinutes,
    sourceCount: config.feeds.length + (config.substack.feeds || []).length,
  };
}
