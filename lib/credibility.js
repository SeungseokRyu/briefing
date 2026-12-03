// 신뢰도 추정 (0~100). 기사 내용의 진위를 검증하는 것이 아니라 "얼마나 믿고 읽어도 되는지"의 신호들을 합산한다.
//  - 출처 성격(공식 기관 / 연구기관 / 주요 언론 / 일반 / 연예지 / 개인 뉴스레터)
//  - 교차 보도: 같은 묶음에 다른 매체가 몇 곳  - 제목 자극성  - 의견 기사·인터뷰 여부
const INSTITUTION = [
  "한국은행", "KDI", "한국개발연구원", "금융연구원", "자본시장연구원", "산업연구원", "대외경제정책연구원", "통계청",
  "기획재정부", "금융위원회", "금융감독원", "과학기술정보통신부", "정책브리핑", "IMF", "OECD", "World Bank", "세계은행",
  "Federal Reserve", "연준", "ECB", "BIS", "McKinsey", "맥킨지", "BCG", "Goldman Sachs", "Morgan Stanley", "JPMorgan",
  "Brookings", "Pew Research", "Gartner", "가트너", "Deloitte", "PwC", "삼성증권", "미래에셋", "KB증권", "NH투자증권",
];
const MAJOR = [
  "연합뉴스", "연합인포맥스", "KBS", "MBC", "SBS", "YTN", "JTBC", "MBN", "한겨레", "경향신문", "조선일보", "중앙일보", "동아일보",
  "한국일보", "서울신문", "국민일보", "세계일보", "문화일보", "한국경제", "매일경제", "서울경제", "머니투데이", "이데일리",
  "뉴시스", "뉴스1", "조선비즈", "전자신문", "디지털타임스", "아시아경제", "헤럴드경제", "파이낸셜뉴스", "한경비즈니스",
  "지디넷코리아", "ZDNet", "블로터", "디지털데일리", "Reuters", "로이터", "Bloomberg", "블룸버그", "Associated Press", "AFP",
  "BBC", "Financial Times", "Wall Street Journal", "WSJ", "New York Times", "Washington Post", "The Economist", "CNBC",
  "CNN", "NPR", "The Guardian", "Axios", "Politico", "Nikkei", "닛케이", "The Verge", "TechCrunch", "Wired", "Ars Technica",
  "MarketWatch", "Barron's", "Fortune", "Forbes", "Business Insider", "Yahoo Finance", "ABC News", "CBS News", "NBC News",
];
const TABLOID = [
  "스포츠조선", "스포츠서울", "스포츠동아", "스포츠경향", "일간스포츠", "OSEN", "마이데일리", "텐아시아", "엑스포츠뉴스",
  "위키트리", "인사이트", "디스패치", "톱스타뉴스", "뉴스엔", "스타뉴스", "티브이데일리", "Daily Mail", "New York Post",
  "The Sun", "TMZ", "Daily Express", "Mirror",
];
const CLICKBAIT = /충격|경악|헉|결국|알고 ?보니|발칵|난리|대박|소름|폭로|\?\!|!!|ㄷㄷ|you won't believe|shocking|jaw-dropping/i;
const OPINION = /^\s*[\[［(]\s*(사설|칼럼|기고|오피니언|시론|기자수첩|데스크|논단)|^\s*opinion\s*[:|]/i;

// 출처 유형별 가감점과 이유 (feeds.json의 subject)
const SUBJECT = {
  central_bank: [5, "중앙은행 발표·결정 인용"],
  intl_org: [5, "국제기구 자료 인용"],
  rating: [5, "신용평가사 판단 인용"],
  policy: [3, "정부·공공기관 발표 인용"],
  research: [3, "연구기관 자료 인용"],
  filing: [3, "공시·거래 데이터 기반"],
  pension: [0, "기관 수급 데이터 (해석은 매체 몫)"],
  association: [0, "업계 단체 자료 · 업계 입장 반영"],
  broker: [-3, "증권사 의견 · 이해상충 가능"],
  ib: [-3, "IB 의견 · 이해상충 가능"],
  asset_manager: [-3, "운용사 의견 · 자사 상품 홍보 가능"],
  hedge_fund: [-5, "헤지펀드 주장 · 자기 포지션 이해관계"],
  short_seller: [-12, "공매도 기관 주장 · 주가 하락에 베팅한 당사자"],
};

const has = (list, name = "") => list.some((m) => name.toLowerCase().includes(m.toLowerCase()));

export function scoreCredibility(item, cluster) {
  const reasons = [];
  let s;
  if (item.trust === "official") {
    s = item.subject === "filing" ? 92 : 90;
    reasons.push(item.subject === "filing" ? `공식 공시 원문 (${item.feed})` : `공식 기관 발표 (${item.feed})`);
  } else if (item.kind === "newsletter") {
    s = 60;
    reasons.push("개인 뉴스레터 (분석·의견 성격)");
    if (item.favorite) (s += 10), reasons.push("즐겨찾는 필자");
  } else if (has(INSTITUTION, `${item.from} ${item.title}`) && item.kind === "report") {
    s = 82;
    reasons.push("연구·공공기관 자료 인용");
  } else if (has(MAJOR, item.from)) {
    s = 75;
    reasons.push(`주요 언론 (${item.from})`);
  } else if (has(TABLOID, item.from)) {
    s = 45;
    reasons.push(`연예·타블로이드 (${item.from})`);
  } else {
    s = 58;
    reasons.push(item.from ? `일반 매체 (${item.from})` : "출처 불명");
  }

  // 출처 유형: 누가 한 말인지에 따라 이해관계를 반영
  if (item.trust !== "official" && SUBJECT[item.subject]) {
    const [d, why] = SUBJECT[item.subject];
    s += d;
    reasons.push(why);
  }

  if (item.trust !== "official" && item.kind !== "newsletter" && cluster && !cluster.hub) {
    const peers = cluster.items.filter((x) => x.kind !== "newsletter" && x.from !== item.from);
    const others = new Set(peers.map((x) => x.from)).size;
    if (others) (s += Math.min(15, others * 5)), reasons.push(`다른 매체 ${others}곳도 보도`);
    else if (/단독|exclusive/i.test(item.title)) (s -= 5), reasons.push("단독 보도 · 교차 확인 안 됨");
    // 성향이 다른 매체끼리도 같은 내용을 보도했는가
    const leans = new Set(cluster.items.map((x) => x.leaning).filter(Boolean));
    if (leans.has("진보 성향") && leans.has("보수 성향")) (s += 5), reasons.push("진보·보수 매체 모두 보도");
    else if (others >= 2 && leans.size === 1 && !leans.has("중도·공영") && !leans.has("경제지"))
      (s -= 3), reasons.push(`한쪽 성향(${[...leans][0]}) 매체만 보도`);
  }
  if (item.coverage > 1) (s += 3), reasons.push(`${item.coverage}개 섹션에 노출`);
  if (item.kind === "interview") (s -= 5), reasons.push("인터뷰 (당사자 주장 포함)");
  if (CLICKBAIT.test(item.title)) (s -= 12), reasons.push("자극적인 제목");
  if (OPINION.test(item.title)) (s -= 8), reasons.push("의견 기사");

  return { credibility: Math.max(0, Math.min(100, Math.round(s))), credReasons: reasons };
}
