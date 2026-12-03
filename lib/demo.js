// --demo 실행용 가짜 데이터 (인터넷에 접속하지 않음)
const h = (hoursAgo) => new Date(Date.now() - hoursAgo * 3600000).toISOString();
const base = { coverage: 1, snippet: "", trust: null, favorite: false, group: null, subject: null, leaning: null, link: "https://news.google.com/" };
const kr = (id, kind, title, from, leaning, hrs, topics, extra = {}) => ({ ...base, id, kind, region: "kr", feed: "데모", title, from, leaning, date: h(hrs), topics, ...extra });
const gl = (id, kind, title, from, hrs, topics, extra = {}) => ({ ...base, id, kind, region: "global", feed: "demo", title, from, date: h(hrs), topics, ...extra });
const inst = (subject, extra = {}) => ({ group: "institution", subject, ...extra });

export function demoItems() {
  return [
    // 같은 사건, 여러 성향의 매체 → 교차 검증
    kr("k1", "news", "한국은행 기준금리 연 2.50% 동결…\"내년 인하 여지\"", "연합뉴스", "중도·공영", 2, ["finance", "economy"], { coverage: 3 }),
    kr("k1b", "news", "한은 기준금리 동결…총재 \"내년 경기 둔화 대비\"", "KBS", "중도·공영", 2.5, ["finance"]),
    kr("k1c", "news", "기준금리 동결, 서민 대출 부담 여전…가계 이자 고통 계속", "한겨레", "진보 성향", 3, ["finance"]),
    kr("k1d", "news", "기준금리 동결, 집값 자극 우려에 한은 '신중론' 유지", "조선일보", "보수 성향", 3, ["finance"]),
    kr("k1e", "news", "기준금리 동결에 원·달러 환율 1,380원대 하락", "한국경제", "경제지", 3.5, ["finance"]),
    kr("k4", "news", "반도체 수출 11월 역대 최대…AI 서버 수요 견인", "매일경제", "경제지", 6, ["ai", "economy"], { coverage: 2 }),
    kr("k5", "news", "반도체 수출 호조에 무역수지 8개월 연속 흑자", "MBC", "진보 성향", 7, ["economy", "ai"]),
    kr("k7", "interview", "[인터뷰] 스타트업 대표 \"생성형 AI로 고객 상담 70% 자동화\"", "조선비즈", "경제지", 9, ["ai"]),
    kr("k8", "news", "충격! 알고보니 연예인 A씨 결혼 발표", "스포츠조선", null, 5, []),
    // 국내 기관
    kr("i1", "report", "통화정책방향 (2026.12.3)", "한국은행 보도자료", null, 2, ["finance", "economy"], { ...inst("central_bank"), trust: "official", feed: "한국은행 보도자료" }),
    kr("i2", "news", "나이스신용평가, SK온 신용등급 전망 '부정적' 하향", "이데일리", "경제지", 20, ["finance"], inst("rating")),
    kr("i3", "report", "삼성증권 \"SK하이닉스 목표주가 상향…HBM 수요 견조\"", "머니투데이", "경제지", 10, ["finance", "ai"], inst("broker")),
    kr("i4", "news", "국민연금, 2차전지株 비중 축소…3분기 보유 지분 변화", "뉴스1", "중도·공영", 30, ["finance"], inst("pension")),
    kr("i5", "report", "[기재정정]주식등의대량보유상황보고서", "DART 전자공시 (주요)", null, 4, ["finance"], { ...inst("filing"), trust: "official", feed: "DART 전자공시 (주요)" }),
    // 해외
    gl("g1", "report", "Federal Reserve issues FOMC statement", "미 연준(Fed)", 10, ["finance", "economy"], { ...inst("central_bank"), trust: "official", feed: "미 연준(Fed)" }),
    gl("g2", "news", "Fed holds rates steady, signals cuts next year", "Reuters", 9, ["finance"]),
    gl("g4", "news", "Nvidia CEO testifies before Senate on AI chip exports", "Bloomberg", 5, ["ai"], { coverage: 2 }),
    gl("g5", "interview", "Interview: OpenAI executive on the next wave of AI agents", "The Verge", 12, ["ai"]),
    gl("g6", "news", "Moody's downgrades outlook on Japanese megabanks", "Financial Times", 30, ["finance"], inst("rating")),
    gl("g9", "report", "Short seller Grizzly Research takes short position in battery maker", "Bloomberg", 15, ["finance"], inst("short_seller")),
    gl("g10", "news", "Activist investor Elliott discloses 13D stake in chipmaker", "CNBC", 20, ["finance", "ai"], inst("hedge_fund")),
    gl("g7", "newsletter", "How the best PMs use AI agents in 2026", "Lenny's Newsletter", 10, ["ai"], { favorite: true, snippet: "A deep dive into workflows from 40 product leaders." }),
  ];
}
