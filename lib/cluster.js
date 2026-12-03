// 연관 기사 묶기: 제목·요약의 단어가 겹치는 정도(희귀 단어일수록 가중치↑)로 주제 묶음을 만든다
const PARTICLES = ["에서", "으로", "까지", "부터", "에게", "은", "는", "이", "가", "을", "를", "의", "에", "로", "와", "과", "도", "만"];
const STOP = new Set([
  "기자", "뉴스", "종합", "속보", "단독", "오늘", "내일", "어제", "올해", "내년", "작년", "지난", "대한", "관련", "위해",
  "이번", "통해", "따른", "대해", "만에", "있다", "없다", "한다", "했다", "된다", "그리고", "하지만", "사진", "영상", "포토",
  "인터뷰", "보고서", "리포트", "대담", "발표", "공개", "밝혀", "강조", "예정", "가능성", "우려", "이유", "때문", "가운데",
  "the", "and", "for", "with", "how", "what", "why", "your", "you", "are", "this", "that", "from", "into", "about",
  "will", "its", "our", "has", "have", "was", "were", "who", "can", "new", "week", "more", "not", "but", "all",
  "in", "to", "on", "of", "is", "at", "by", "as", "an", "it", "be", "or", "if", "so", "do", "no", "up", "he", "she",
  "we", "they", "his", "her", "their", "them", "after", "over", "under", "says", "said", "say", "just", "than", "then",
  "now", "out", "off", "amid", "could", "would", "should", "may", "might", "been", "being", "does", "did", "get", "gets",
  "here", "there", "when", "where", "which", "while", "year", "years", "day", "days", "first", "last", "next", "one", "two",
  "most", "some", "many", "much", "very", "also", "back", "big", "top", "way", "make", "makes", "made", "take", "takes",
  "these", "those", "other", "only", "still", "even", "like", "inside", "against", "between", "before", "during", "through",
  "interview", "interviews", "report", "reports", "update", "live", "latest", "news", "video", "watch", "analysis", "speech",
]);

const ETC_LABEL = { news: "기타 뉴스", report: "기타 보고서", interview: "기타 인터뷰", newsletter: "기타 뉴스레터" };
const surface = new Map(); // 소문자 → 원래 표기 (묶음 이름에 사용)

export function tokenize(text = "") {
  // 공시 제목의 시장·정정 표시는 주제가 아니므로 제거
  text = String(text).replace(/\((유가|코스닥|코넥스|기타)\)|\[(기재정정|첨부정정|첨부추가|발행조건확정)\]/g, " ");
  // "2030년까지"처럼 숫자로 시작하는 한글 단어는 통째로 잡아서 버린다
  const words = (String(text).match(/[0-9.,]*[가-힣]{2,}|[A-Za-zÀ-ɏ][A-Za-z0-9À-ɏ]+/g) || []).filter((w) => !/^[0-9]/.test(w));
  const out = new Set();
  for (let w of words) {
    let k = w.toLowerCase();
    if (/[가-힣]/.test(k) && k.length >= 3) {
      const p = PARTICLES.find((x) => k.endsWith(x) && k.length - x.length >= 2);
      if (p) (k = k.slice(0, -p.length)), (w = w.slice(0, -p.length));
    }
    if (k.length >= 2 && !STOP.has(k)) {
      out.add(k);
      if (!surface.has(k) || /^[A-Z]/.test(w)) surface.set(k, w);
    }
  }
  return out;
}

export function clusterItems(items, config) {
  const N = items.length || 1;
  const docs = items.map((it) => tokenize(`${it.title} ${it.kind === "newsletter" ? it.snippet?.slice(0, 120) : ""}`));
  const df = new Map();
  docs.forEach((d) => d.forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  // 너무 흔한 단어(15% 넘는 기사에 등장)는 연결 근거에서 제외해 엉뚱한 기사끼리 이어지는 것을 막는다
  // (기사 수가 적을 때도 공통 단어 2개면 묶이도록 최소 가중치 1.3)
  const idf = (t) => {
    const n = df.get(t) || 1;
    return n > Math.max(5, N * 0.15) ? 0 : Math.max(1.3, Math.log(N / n));
  };
  const THRESH = 2.4;

  // 점수 높은 기사부터: 가장 비슷한 묶음에 넣고, 없으면 새 묶음
  const order = items.map((_, i) => i).sort((a, b) => items[b].score - items[a].score);
  const groups = [];
  for (const i of order) {
    let best = null;
    let bestSim = 0;
    for (const g of groups) {
      // 묶음 안에서 많이 쓰인 단어일수록 가중치 (한 기사에만 있던 단어로 줄줄이 이어지는 것 방지)
      let sim = 0;
      for (const t of docs[i]) if (g.tokens.has(t)) sim += idf(t) * (g.tokens.get(t) / g.members.length);
      if (sim > bestSim) (bestSim = sim), (best = g);
    }
    if (best && bestSim >= THRESH) {
      best.members.push(i);
      docs[i].forEach((t) => best.tokens.set(t, (best.tokens.get(t) || 0) + 1));
    } else {
      groups.push({ members: [i], tokens: new Map([...docs[i]].map((t) => [t, 1])) });
    }
  }

  // 혼자 남은 기사: 관심사 허브로, 아니면 '기타'로
  const clusters = [];
  const hubs = new Map();
  const hub = (key, label) => {
    if (!hubs.has(key)) {
      const c = { id: `c${clusters.length}`, label, members: [], tokens: new Map(), hub: true };
      hubs.set(key, c);
      clusters.push(c);
    }
    return hubs.get(key);
  };
  for (const g of groups) {
    if (g.members.length > 1) {
      clusters.push({ id: `c${clusters.length}`, label: labelOf(g.tokens, idf), members: g.members, tokens: g.tokens });
      continue;
    }
    const it = items[g.members[0]];
    const text = `${it.title} ${it.snippet}`.toLowerCase();
    const interest = config.interests.find((k) => text.includes(k.toLowerCase()));
    const subj = it.subject && config.subjects?.[it.subject];
    const c = subj
      ? hub(`s:${it.subject}`, subj)
      : interest
        ? hub(`i:${interest}`, interest)
        : hub(`etc:${it.kind}`, ETC_LABEL[it.kind] || "기타");
    c.members.push(g.members[0]);
    g.tokens.forEach((v, t) => c.tokens.set(t, (c.tokens.get(t) || 0) + v));
  }

  // 묶음끼리 연관선: 겹치는 희귀 단어 또는 같은 관심사
  const links = [];
  for (let a = 0; a < clusters.length; a++) {
    for (let b = a + 1; b < clusters.length; b++) {
      const shared = [...clusters[a].tokens.keys()].filter((t) => clusters[b].tokens.has(t));
      const w = shared.reduce((s, t) => s + idf(t), 0);
      const interest = config.interests.find(
        (k) => clusters[a].tokens.has(k.toLowerCase()) && clusters[b].tokens.has(k.toLowerCase())
      );
      if (w >= 2.6 || interest) {
        const top = shared.sort((x, y) => idf(y) - idf(x)).slice(0, 2).map((t) => surface.get(t) || t);
        links.push({ a: clusters[a].id, b: clusters[b].id, weight: w, reason: interest ? `관심사 ${interest}` : top.join(", ") });
      }
    }
  }
  // 묶음마다 연관선은 최대 3개
  links.sort((x, y) => y.weight - x.weight);
  const deg = new Map();
  const keptLinks = links.filter((l) => {
    if ((deg.get(l.a) || 0) >= 3 || (deg.get(l.b) || 0) >= 3) return false;
    deg.set(l.a, (deg.get(l.a) || 0) + 1);
    deg.set(l.b, (deg.get(l.b) || 0) + 1);
    return true;
  });

  return finalize(items, clusters.map((c) => ({ id: c.id, label: c.label, hub: !!c.hub, ids: c.members.map((i) => items[i].id) })), keptLinks);
}

function labelOf(tokens, idf) {
  return (
    [...tokens.entries()]
      .filter(([, n]) => n >= 2)
      .sort((x, y) => y[1] * idf(y[0]) - x[1] * idf(x[0]))
      .slice(0, 2)
      .map(([t]) => surface.get(t) || t)
      .join(" · ") || surface.get([...tokens.keys()][0]) || "묶음"
  );
}

// 주어진 기사들에 없는 id·빈 묶음·끊긴 연관선 정리
export function finalize(items, clusters, links) {
  const have = new Set(items.map((i) => i.id));
  const kept = clusters.map((c) => ({ ...c, ids: c.ids.filter((id) => have.has(id)) })).filter((c) => c.ids.length);
  const ids = new Set(kept.map((c) => c.id));
  return { clusters: kept, links: links.filter((l) => ids.has(l.a) && ids.has(l.b)) };
}

export function summarizeClusters(items, clusters) {
  const byId = new Map(items.map((i) => [i.id, i]));
  clusters = clusters.map((c) => ({ ...c }));
  for (const c of clusters) {
    const its = c.ids.map((id) => byId.get(id)).sort((a, b) => b.score - a.score);
    c.ids = its.map((i) => i.id);
    c.score = Math.round(its[0].score * 0.7 + Math.min(30, its.length * 6));
    c.credibility = Math.round(its.reduce((s, i) => s + i.credibility, 0) / its.length);
    c.outlets = new Set(its.map((i) => i.from)).size;
    delete c.related;
  }
  clusters.sort((a, b) => (a.hub === b.hub ? b.score - a.score : a.hub ? 1 : -1));
  return clusters;
}
