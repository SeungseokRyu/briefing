// 데이터 수집: 뉴스·인터뷰·기관 자료(RSS), Substack(RSS) → 공통 형태로 변환
import Parser from "rss-parser";

const TOTAL_BUDGET_MS = 60000; // 전체 수집은 최대 1분. 그 안에 못 받은 피드는 건너뛴다
const rss = new Parser({ timeout: 20000, headers: { "User-Agent": "Mozilla/5.0 my-briefing/1.0" } });

const clean = (s = "", n = 400) =>
  String(s).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

const INTERVIEW = /인터뷰|대담|interview|Q&A|에게 듣는다|를 만나다|을 만나다/i;
const REPORT = /보고서|리포트|백서|\breport\b|outlook|survey|연구 결과|분석 결과/i;

function splitPress(t) {
  // Google 뉴스 제목은 "제목 - 언론사" 형식
  const m = t.match(/^(.*)\s+-\s+([^-]{1,40})$/);
  return m ? [m[1].trim(), m[2].trim()] : [t.trim(), ""];
}

// feeds.json의 "search"를 Google 뉴스 검색 RSS 주소로 바꾼다 (기간 지정이 없으면 최근 7일)
export function feedUrl(f) {
  if (f.url) return f.url;
  const q = /when:\d+[hdm]/.test(f.search) ? f.search : `${f.search} when:7d`;
  return f.lang === "en"
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;
}

// 제목·요약 키워드로 AI / 경제 / 금융 주제 태그
export function tagTopics(text, topicKeywords) {
  const out = new Set();
  for (const [topic, words] of Object.entries(topicKeywords)) {
    for (const w of words) {
      const hit = /[가-힣]/.test(w)
        ? text.includes(w)
        : new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}([^A-Za-z]|$)`, "i").test(text);
      if (hit) {
        out.add(topic);
        break;
      }
    }
  }
  return out;
}

// 언론사 성향 (feeds.json의 outletLeaning, 참고용)
export function leaningOf(outlet = "", table = {}) {
  for (const [lean, names] of Object.entries(table)) {
    if (lean.startsWith("_")) continue;
    if (names.some((n) => outlet.replace(/\s/g, "").toLowerCase().includes(n.replace(/\s/g, "").toLowerCase()))) return lean;
  }
  return null;
}

async function readFeed(url, max) {
  let feed;
  try {
    feed = await rss.parseURL(url);
  } catch (e) {
    if (!/429|5\d\d|ECONNRESET|socket hang up/i.test(e.message)) throw e;
    await new Promise((r) => setTimeout(r, 2000 + Math.random() * 2000)); // 잠시 후 한 번 더
    feed = await rss.parseURL(url);
  }
  return { title: (feed.title || url).trim(), entries: (feed.items || []).slice(0, max) };
}

// 한꺼번에 너무 많이 요청하면 Google이 막으므로 동시에 6개까지만, 전체 시간 제한 안에서
async function pool(tasks, size = 6) {
  const out = new Array(tasks.length);
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      const left = deadline - Date.now();
      if (left <= 0) {
        out[i] = { status: "rejected", reason: new Error("시간 초과로 건너뜀") };
        continue;
      }
      let timer;
      try {
        const limit = new Promise((_, rej) => (timer = setTimeout(() => rej(new Error("시간 초과로 건너뜀")), left)));
        out[i] = { status: "fulfilled", value: await Promise.race([tasks[i](), limit]) };
      } catch (reason) {
        out[i] = { status: "rejected", reason };
      } finally {
        clearTimeout(timer);
      }
    }
  };
  await Promise.all(Array.from({ length: size }, worker));
  return out;
}

export async function fetchAll(config) {
  const maxAge = Date.now() - config.maxAgeDays * 86400000;
  const favs = (config.substack.favorites || []).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const feeds = [
    ...config.feeds.map((f) => ({ ...f, url: feedUrl(f), max: f.max || config.maxPerFeed })),
    ...config.substack.feeds.map((url) => ({ url, kind: "newsletter", max: config.substack.maxPerFeed })),
  ];
  const results = await pool(feeds.map((f) => () => readFeed(f.url, f.include ? 200 : f.max)));
  const items = [];
  const errors = [];
  const byKey = new Map();

  results.forEach((r, i) => {
    const f = feeds[i];
    if (r.status === "rejected") return errors.push(`${f.name || f.url}: ${r.reason?.message}`);
    const host = new URL(f.url).hostname;
    const include = f.include ? new RegExp(f.include) : null;
    let taken = 0;
    for (const e of r.value.entries) {
      if (taken >= f.max) break;
      const date = new Date(e.isoDate || e.pubDate || Date.now());
      if (date.getTime() < maxAge) continue;

      let title = (e.title || "(제목 없음)").trim();
      if (include && !include.test(title)) continue;
      let outlet = f.kind === "newsletter" ? r.value.title : f.name || r.value.title;
      if (host === "news.google.com") {
        const [t, press] = splitPress(title);
        title = t;
        if (press) outlet = press;
      }

      // 같은 기사가 여러 피드에 뜨면 하나로 합치고 노출 수를 센다
      const key = title.replace(/\s/g, "").toLowerCase().slice(0, 40);
      if (byKey.has(key)) {
        const dup = byKey.get(key);
        dup.coverage++;
        (f.topics || []).forEach((t) => dup.feedTopics.add(t));
        if (f.group && !dup.group) Object.assign(dup, { group: f.group, subject: f.subject || null });
        continue;
      }
      taken++;

      const snippet = clean(e.contentSnippet || e.content || e.summary, f.kind === "newsletter" ? 500 : 300);
      let kind = f.kind;
      if (kind === "news" && INTERVIEW.test(title)) kind = "interview";
      else if (kind === "news" && REPORT.test(title)) kind = "report";

      const name = `${host} ${r.value.title}`.toLowerCase();
      const region = f.region || (/[가-힣]/.test(title) ? "kr" : "global");
      const item = {
        id: `${f.kind}-${e.guid || e.link || key}`,
        kind,
        region,
        group: f.group || null,
        subject: f.subject || null,
        feed: f.name || r.value.title,
        trust: f.trust || null,
        title,
        from: outlet,
        leaning: region === "kr" ? leaningOf(outlet, config.outletLeaning) : null,
        snippet: snippet === title ? "" : snippet,
        date: date.toISOString(),
        coverage: 1,
        favorite: f.kind === "newsletter" && favs.some((x) => name.includes(x)),
        link: e.link,
        feedTopics: new Set(f.topics || []),
      };
      byKey.set(key, item);
      items.push(item);
    }
  });

  for (const it of items) {
    const topics = tagTopics(`${it.title} ${it.snippet}`, config.topicKeywords);
    it.feedTopics.forEach((t) => topics.add(t));
    it.topics = [...topics];
    delete it.feedTopics;
  }
  return { items, errors };
}
