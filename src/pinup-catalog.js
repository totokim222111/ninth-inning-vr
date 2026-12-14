// 210-card Heroine Pin-Up & Romance Collection Catalog + 4-Tier Locker Room Definitions
// 5 AI Cast Heroines (chatjip, gemhwang, claude, grok, deepseek) × 42 cards = 210 collectible cards
// Tiers: N (30 stadium/weather), R (50 cumulative milestones), SR (35 scout/transfer/season),
//        SSR (25 rare feats), LOVE (35 goal × affinity romance flags), SP (35 studio & locker specials).

export const LOCKER_TIERS = [
  {
    level: 1,
    name: '루키 라커룸',
    sub: '클래식 그린 스틸 · 소형 벽면 액자 2개',
    cost: 0,
    slots: 2,
    frameScale: 1.0,
    theme: { wall: '#10272d', trim: '#c7a45b', floor: '#132a30', rug: '#1b3d42', light: '#fff2d2', accent: '#7fd4c4' },
    bonusCard: null,
  },
  {
    level: 2,
    name: '주전 스위트 라커',
    sub: '월넛 우드 패널 · 간접 골드 조명 · 중형 액자 4개',
    cost: 45000,
    slots: 4,
    frameScale: 1.18,
    theme: { wall: '#241c17', trim: '#e0b764', floor: '#1b1512', rug: '#2c221b', light: '#ffe6bd', accent: '#f0b865' },
    bonusCard: 'chatjip-sp03',
  },
  {
    level: 3,
    name: '올스타 펜트하우스',
    sub: '다크 마블 · 브라스 트림 · 대형 라이트박스 6개',
    cost: 160000,
    slots: 6,
    frameScale: 1.34,
    theme: { wall: '#161b26', trim: '#f2ca70', floor: '#111621', rug: '#222b3d', light: '#fff4df', accent: '#9cc8ff' },
    bonusCard: 'claude-sp05',
  },
  {
    level: 4,
    name: '프랜차이즈 로열 VIP',
    sub: '로열 골드 스카이라운지 · 초대형 월 포스터 포함 8개',
    cost: 450000,
    slots: 8,
    frameScale: 1.52,
    theme: { wall: '#1a1423', trim: '#ffd86b', floor: '#120e1a', rug: '#331e38', light: '#fff0cc', accent: '#ff96b4' },
    bonusCard: 'grok-sp07',
  },
];

export const TIER_META = {
  N:    { id: 'N',    label: '구장·일상',   short: 'N',    color: '#7fd4c4', bg: 'rgba(127,212,196,.18)' },
  R:    { id: 'R',    label: '누적 마일스톤', short: 'R',    color: '#7ab8f5', bg: 'rgba(122,184,245,.18)' },
  SR:   { id: 'SR',   label: '스카우트·이적', short: 'SR',   color: '#c792ff', bg: 'rgba(199,146,255,.18)' },
  SSR:  { id: 'SSR',  label: '대기록 특전',  short: 'SSR',  color: '#ffd15c', bg: 'rgba(255,209,92,.22)' },
  LOVE: { id: 'LOVE', label: '시즌 기념',    short: 'EX',   color: '#5edbc4', bg: 'rgba(94,219,196,.18)' },
  SP:   { id: 'SP',   label: '포토 스튜디오', short: 'SP',   color: '#ff9d5c', bg: 'rgba(255,157,92,.20)' },
};

export const HEROINE_ORDER = ['chatjip', 'gemhwang', 'claude', 'grok', 'deepseek'];

export const HEROINE_PROFILES = {
  chatjip:  { id: 'chatjip',  name: '지피짱',   accent: '#7fd4c4', homeStadium: 'harbor', homeStadiumName: '하버 필드' },
  gemhwang: { id: 'gemhwang', name: '젬짱',     accent: '#72cf8d', homeStadium: 'canyon', homeStadiumName: '캐니언 스타디움' },
  claude:   { id: 'claude',   name: '클로드짱', accent: '#e09b63', homeStadium: 'metro',  homeStadiumName: '엠파이어 파크' },
  grok:     { id: 'grok',     name: '그록짱',   accent: '#e38b96', homeStadium: 'bay',    homeStadiumName: '골든 베이 파크' },
  deepseek: { id: 'deepseek', name: '딥시크짱', accent: '#78a8e6', homeStadium: 'seoul',  homeStadiumName: '서울 그랜드 파크' },
};

// Rule builders for declarative, deterministic unlock checking across all 210 cards.
const rStarter = () => ({ kind: 'starter' });
const rWeather = (w) => ({ kind: 'weather', value: w });
const rStadium = (s) => ({ kind: 'stadium', value: s });
const rStat = (stat, target) => ({ kind: 'stat', stat, target });
const rSeasonAvg = (target, minAb = 40) => ({ kind: 'seasonAvg', target, minAb });
const rSeasonEra = (target, minOuts = 30) => ({ kind: 'seasonEra', target, minOuts });
const rSix = (role, target) => ({ kind: 'six', role, target });
const rFeat = (feat) => ({ kind: 'feat', feat });
const rRomance = (heroine, level, affinity, goalKind, goalTarget) => ({
  kind: 'romance', heroine, level, affinity, goalKind, goalTarget,
});
const rStudio = (price, lockerMin = 1) => ({ kind: 'studio', price, lockerMin });

// Per-heroine 42-card structured definitions (5 × 42 = 210 cards)
const BLUEPRINT = {
  chatjip: [
    // N (6)
    ['n01', 'N', '덕아웃의 담담한 웰컴', '입단 확인했어. 오늘 경기 일정부터 맞춰 뒀어.', rStarter(), '기본 해금 (스타터 화보)'],
    ['n02', 'N', '정오 그라운드 브리핑', '햇살이 강해. 선글라스 챙긴 걸 확인했어.', rWeather('day'), '맑은 정오 경기 1회 출전'],
    ['n03', 'N', '황금빛 노을의 난간', '노을이 타석까지 들어오네. 잠깐 쉬었다 가.', rWeather('sunset'), '황금빛 노을 경기 출전'],
    ['n04', 'N', '야간 조명 아래 체크리스트', '나이트 게임 조명이 켜졌어. 표정 좋아 보여.', rWeather('night'), '야간 조명 경기 출전'],
    ['n05', 'N', '해풍 부는 덕아웃 벤치', '바람 방향 바뀐 걸 확인했어. 겉옷 걸칠래?', rWeather('overcast'), '흐린 해풍 경기 출전'],
    ['n06', 'N', '하버 필드의 항구 바람', '우리 홈구장 야경이야. 여기선 네가 주인공이지.', rStadium('harbor'), '하버 필드 구장 출전'],
    // R (10)
    ['r01', 'R', '첫 안타 기념 보드', '첫 안타 확인했어. 공은 라커에 보관해 둘게.', rStat('hits', 1), '통산 1안타 달성'],
    ['r02', 'R', '통산 25안타 · 리듬 안착', '스윙 궤적이 일정해졌어. 좋은 흐름이야.', rStat('hits', 25), '통산 25안타 달성'],
    ['r03', 'R', '통산 100안타 · 세 자릿수', '100안타 확인했어. 기념 화보 촬영 잡아 뒀어.', rStat('hits', 100), '통산 100안타 달성'],
    ['r04', 'R', '통산 250안타 · 에이스 타자', '250안타야. 이제 투수들이 널 피해 가기 시작했어.', rStat('hits', 250), '통산 250안타 달성'],
    ['r05', 'R', '통산 400안타 · 전설의 궤적', '400안타 달성 확인했어. 오늘 밤은 일정 비워 뒀어.', rStat('hits', 400), '통산 400안타 달성'],
    ['r06', 'R', '3경기 연속 안타 페이스', '세 경기 연속이야. 배트 감각이 올라왔네.', rStat('bestStreak', 3), '3경기 연속 안타'],
    ['r07', 'R', '12경기 연속 안타 행진', '열두 경기째 안타야. 기자들이 줄 서기 시작했어.', rStat('bestStreak', 12), '12경기 연속 안타'],
    ['r08', 'R', '시즌 .280 타율 안착', '타율 2할 8푼 넘겼어. 안정적인 지표야.', rSeasonAvg(0.28, 30), '시즌 타율 .280 이상 유지 (30타수+)'],
    ['r09', 'R', '시즌 .330 강타자 인증', '3할 3푼이야. 지금 봤어, 리그 최상위권이야.', rSeasonAvg(0.33, 50), '시즌 타율 .330 이상 유지 (50타수+)'],
    ['r10', 'R', '6구 승부 · 정밀 타격왕', '6구 승부 400점 넘겼어. 감각 좋네.', rSix('bat', 400), '6구 승부 타격 400점 이상'],
    // SR (7)
    ['sr01', 'SR', '5월 스카우트 포착 보고', '관중석 뒤쪽에 타 구단 스카우트가 앉아 있었어.', rStat('scoutRumors', 1), '스카우트 관전 루머 발생'],
    ['sr02', 'SR', '비밀 스카우트 오찬 미팅', '다른 구단에서 직접 연락 왔어. 조건은 내가 정리했어.', rStat('scoutContacts', 1), '타 구단 스카우트 접촉 이벤트'],
    ['sr03', 'SR', '새 유니폼 계약 서명식', '이적 계약서 검토 끝났어. 새 유니폼도 잘 어울려.', rStat('clubMoves', 1), '트레이드 또는 FA 이적 체결'],
    ['sr04', 'SR', '스폰서 첫 브랜드 화보', '스폰서 촬영 일정이야. 카메라 시선 이쪽으로.', rStat('sponsors', 1), '스폰서 1개 이상 계약'],
    ['sr05', 'SR', '팬 1만 명 돌파 사인회', '팬이 만 명 넘었어. 사인 줄이 복도 끝까지야.', rStat('fans', 10000), '구단 팬 10,000명 돌파'],
    ['sr06', 'SR', '인터뷰 대기실의 미소', '질문지 세 개로 줄여 뒀어. 편하게 답하고 와.', rStat('eventsResolved', 4), '커리어 이벤트 4회 해결'],
    ['sr07', 'SR', '가을야구 10월 원정길', '포스트시즌 명단 확정됐어. 끝까지 같이 갈게.', rStat('postseasons', 1), '포스트시즌 진출'],
    // SSR (5)
    ['ssr01', 'SSR', '사이클링 히트 · 완벽한 하루', '단타부터 홈런까지 전부 쳤어. 이건 역사야.', rFeat('cycle'), '한 경기 사이클링 히트 달성'],
    ['ssr02', 'SSR', '한 경기 4안타 폭격', '네 번이나 출루했어. 오늘은 네가 구장을 지배했어.', rFeat('fourHit'), '한 경기 4안타 이상'],
    ['ssr03', 'SSR', '끝내기 히어로의 품으로', '끝내기였어. 벤치에서 제일 먼저 뛰어온 건 나야.', rFeat('walkOff'), '끝내기 승리 경기 달성'],
    ['ssr04', 'SSR', '올스타 레드카펫 에스코트', '올스타 선정 확인했어. 오늘 밤 파트너는 나로 정했어.', rFeat('allStar'), '올스타전 발탁'],
    ['ssr05', 'SSR', '월드시리즈 우승 반지', '우승 확정됐어. 반지 끼기 전에 이 순간부터 남기자.', rFeat('wsChamp'), '월드시리즈 우승'],
    // LOVE (7)
    ['lv01', 'LOVE', '일정표 여백의 작은 약속', '네 경기 끝나고 15분 비워 뒀어. 그냥 같이 있고 싶어서.', rRomance('chatjip', 1, 22, 'games', 3), '지피짱 호감도 22+ & 3경기 출전'],
    ['lv02', 'LOVE', '빈 케이지의 가까운 거리', '폼 고쳐 준다는 핑계로 가까이 온 거… 지금 봤어?', rRomance('chatjip', 2, 35, 'hits', 15), '지피짱 호감도 35+ & 통산 15안타'],
    ['lv03', 'LOVE', '원정 호텔 테라스의 야경', '오늘 밤엔 매니저 말고 그냥 지피짱으로 불러 줄래?', rRomance('chatjip', 3, 52, 'goals', 1), '지피짱 호감도 52+ & 시즌 목표 1개 달성'],
    ['lv04', 'LOVE', '자정 라커룸의 셔츠 단추', '다들 퇴근한 걸 확인했어. 문 잠갔으니까 잠깐만 이대로.', rRomance('chatjip', 4, 70, 'hits', 60), '지피짱 호감도 70+ & 통산 60안타'],
    ['lv05', 'LOVE', '야간 VIP 스위트의 고백', '계산해 봤는데… 네가 없는 시즌은 상상되지 않아.', rRomance('chatjip', 5, 86, 'hits', 120), '지피짱 호감도 86+ & 통산 120안타'],
    ['lv06', 'LOVE', '둘만의 비밀 선셋 드라이브', '취재진 따돌렸어. 오늘 하루는 완벽히 우리 시간이야.', rRomance('chatjip', 6, 94, 'rivalWins', 1), '지피짱 호감도 94+ & 라이벌전 승리'],
    ['lv07', 'LOVE', '트루 엔딩 · 일정표 첫 줄의 이름', '내 모든 일정 첫 줄엔 이제 네 이름만 적혀 있어.', rRomance('chatjip', 7, 100, 'wsOr200', 200), '지피짱 호감도 100 & 우승 또는 200안타'],
    // SP (7)
    ['sp01', 'SP', '아침 햇살 오버핏 유니폼', '네 예비 유니폼 잠깐 빌렸어. 사이즈가 꽤 크네.', rStudio(9000, 1), '포토 스튜디오 의뢰 ($9,000)'],
    ['sp02', 'SP', '땀방울 맺힌 웨이트 룸', '스트레칭 같이 할래? 호흡 맞추는 게 중요하대.', rStudio(14000, 1), '포토 스튜디오 의뢰 ($14,000)'],
    ['sp03', 'SP', '주전 스위트 입주 기념 컷', '새 라커룸 확인했어. 이 벽에 내 사진부터 걸어 둬.', rStudio(20000, 2), '라커 Lv.2 승급 특전 또는 의뢰 ($20,000)'],
    ['sp04', 'SP', '태평양 선셋 비치 원정', '휴식일에 바다 왔어. 선크림 발라 줄 사람 필요해.', rStudio(28000, 2), '포토 스튜디오 의뢰 ($28,000)'],
    ['sp05', 'SP', '실버 새틴 갈라 이브닝 드레스', '시상식 드레스 골랐어. 어때, 평소랑 많이 달라?', rStudio(38000, 3), '포토 스튜디오 의뢰 ($38,000)'],
    ['sp06', 'SP', '펜트하우스 미드나잇 라운지', '샴페인 두 잔 준비했어. 오늘은 보고 없이 쉬자.', rStudio(52000, 3), '포토 스튜디오 의뢰 ($52,000)'],
    ['sp07', 'SP', '프랜차이즈 VIP 시그니처 월', '가장 큰 액자 자리야. 매일 경기 전에 나부터 보고 나가.', rStudio(75000, 4), '포토 스튜디오 의뢰 ($75,000)'],
  ],

  gemhwang: [
    // N (6)
    ['n01', 'N', '배트 어깨 걸친 치어 핀업', '헤헤, 스타 탄생 예감! 내가 오늘부터 전담 홍보야!', rStarter(), '기본 해금 (스타터 화보)'],
    ['n02', 'N', '햇살 아래 윙크 타월', '정오 햇살 짱이지? 카메라 봐, 브이!', rWeather('day'), '맑은 정오 경기 출전'],
    ['n03', 'N', '선셋 외야석의 장난꾸러기', '노을 빛 받으니까 나 좀 화보 모델 같지 않아?', rWeather('sunset'), '황금빛 노을 경기 출전'],
    ['n04', 'N', '네온 전광판 앞 포즈', '밤 경기 조명이 제일 예쁘게 나와! 빨리 찍어!', rWeather('night'), '야간 조명 경기 출전'],
    ['n05', 'N', '우산 들고 빗속 응원', '비 맞아도 응원 멈출 수 없지! 감기 걸리면 책임져!', rWeather('rain'), '빗속 경기 출전'],
    ['n06', 'N', '캐니언 스타디움 야자수 아래', '캘리포니아 야자수랑 나, 완벽한 포스터 감이지?', rStadium('canyon'), '캐니언 스타디움 출전'],
    // R (10)
    ['r01', 'R', '데뷔 첫 홈런 팡파르', '넘어갔다!! [Argon] 지금 당장 기념 티셔츠 찍자!!', rStat('hr', 1), '통산 1홈런 달성'],
    ['r02', 'R', '통산 5홈런 · 거포 예열', '벌써 다섯 방째! 담장이 좁아 보이지 않아?', rStat('hr', 5), '통산 5홈런 달성'],
    ['r03', 'R', '통산 15홈런 · 팬덤 폭발', '15홈런! 응원가가 구장 밖까지 들리더라!', rStat('hr', 15), '통산 15홈런 달성'],
    ['r04', 'R', '통산 35홈런 · 슬러거 화보', '35홈런이면 잡지 표지 확정이지! 내 기획 덕분이야~', rStat('hr', 35), '통산 35홈런 달성'],
    ['r05', 'R', '통산 65홈런 · 구장 파괴자', '전광판 깨지면 어쩌려고 그렇게 쳐? 멋있긴 하네!', rStat('hr', 65), '통산 65홈런 달성'],
    ['r06', 'R', '통산 25타점 · 해결사 본능', '주자만 나가면 싹쓸이네? 흥, 좀 치잖아!', rStat('rbi', 25), '통산 25타점 달성'],
    ['r07', 'R', '통산 80타점 · 클러치 스타', '80타점! 다음 굿즈 문구는 내가 정했어!', rStat('rbi', 80), '통산 80타점 달성'],
    ['r08', 'R', '통산 150타점 · 전설의 중심타선', '150타점 돌파! 보상으로 나랑 스페셜 화보 찍자!', rStat('rbi', 150), '통산 150타점 달성'],
    ['r09', 'R', '6구 승부 · 타격 750점 돌파', '6구 승부 750점?! 미쳤다, 하이라이트 바로 올릴게!', rSix('bat', 750), '6구 승부 타격 750점 이상'],
    ['r10', 'R', '6구 승부 · 1,100점 신화', '1,100점! [젬플3.8] 이건 역대 세계 신기록이야, 아마도!', rSix('bat', 1100), '6구 승부 타격 1,100점 이상'],
    // SR (7)
    ['sr01', 'SR', '특종! 스카우트 밀착 취재', '에이, 스카우트들이 너만 훔쳐보던데? 몸값 올릴 찬스!', rStat('scoutRumors', 1), '스카우트 관전 루머 발생'],
    ['sr02', 'SR', '스카우트 영입전 홍보 작전', '다른 팀 갈 거야? 가기 전에 내 포스터부터 다 챙겨!', rStat('scoutContacts', 1), '타 구단 스카우트 접촉 이벤트'],
    ['sr03', 'SR', '굿즈 초도 물량 전량 완판', '유니폼이랑 타월 10분 만에 매진됐대! 우리 대박 났어!', rStat('merchSales', 150), '누적 굿즈 150개 판매'],
    ['sr04', 'SR', '굿즈 1,000개 완판 파티', '천 개 돌파! 기념으로 한정판 핀업 카드 내가 모델 했지~', rStat('merchSales', 1000), '누적 굿즈 1,000개 판매'],
    ['sr05', 'SR', '팬 2만 명 스타덤 등극', '2만 팬클럽 창단! 회장은 당연히 나야, 이의 없지?', rStat('fans', 20000), '구단 팬 20,000명 돌파'],
    ['sr06', 'SR', '겨울 FA 화제의 중심', '스토브리그 1면이 온통 네 사진이야! 기분 어때?', rStat('winterDeals', 1), '겨울 재계약 또는 FA 계약'],
    ['sr07', 'SR', '스폰서 2관왕 화보 촬영', '광고주들이 줄 섰어! 오늘은 나랑 커플 콘셉트 어때?', rStat('sponsors', 2), '스폰서 2개 이상 계약'],
    // SSR (5)
    ['ssr01', 'SSR', '한 경기 멀티홈런 불꽃쇼', '하루에 두 방!! 외야 관중석 난리 났어!!', rFeat('multiHr'), '한 경기 2홈런 이상'],
    ['ssr02', 'SSR', '한 경기 3홈런 · 전설의 밤', '세 방?! [Argon] 오늘 구장 이름을 네 이름으로 바꾸자!', rFeat('threeHr'), '한 경기 3홈런 이상'],
    ['ssr03', 'SSR', '시즌 홈런왕 트로피', '홈런왕!! 사진 백 장 찍을 거니까 도망가지 마!', rFeat('hrTitle'), '시즌 홈런 1위 수상'],
    ['ssr04', 'SSR', '올스타 MVP 스포트라이트', '별들의 축제 MVP! 오늘 밤 제일 빛나는 건 너야!', rFeat('allStarMvp'), '올스타전 MVP 수상'],
    ['ssr05', 'SSR', '시즌 MVP · 구장의 아이돌', '정규시즌 MVP! 흥, 역시 내 안목이 정확했다니까?', rFeat('mvpAward'), '시즌 MVP 수상'],
    // LOVE (7)
    ['lv01', 'LOVE', '장난스러운 첫 윙크 미팅', '어라, 얼굴 빨개졌어? 카메라 테스트일 뿐인데~', rRomance('gemhwang', 1, 22, 'games', 3), '젬짱 호감도 22+ & 3경기 출전'],
    ['lv02', 'LOVE', '둘만 남은 배팅 케이지', '내 앞에서 홈런 쳐 주면 소원 하나 들어줄게. 진짜야!', rRomance('gemhwang', 2, 35, 'hr', 5), '젬짱 호감도 35+ & 통산 5홈런'],
    ['lv03', 'LOVE', '촬영장 커튼 뒤 비밀 거리', '스태프 다 나갔어… 잠깐, 셔츠 리본 좀 다시 매 줄래?', rRomance('gemhwang', 3, 52, 'goals', 1), '젬짱 호감도 52+ & 시즌 목표 1개 달성'],
    ['lv04', 'LOVE', '네온 사인 아래 심야 데이트', '장난만 치는 줄 알았지? 오늘은 진심으로 데이트 신청이야.', rRomance('gemhwang', 4, 70, 'hr', 20), '젬짱 호감도 70+ & 통산 20홈런'],
    ['lv05', 'LOVE', '별빛 옥상 라운지의 고백', '나… 사실 네가 다른 팀 갈까 봐 좀 무서웠어. 옆에 있어 줘.', rRomance('gemhwang', 5, 86, 'hr', 40), '젬짱 호감도 86+ & 통산 40홈런'],
    ['lv06', 'LOVE', '캘리포니아 선셋 시크릿 데이트', '파파라치 없는 비밀 해변! 오늘 찍는 사진은 너만 봐야 해!', rRomance('gemhwang', 6, 94, 'fans', 15000), '젬짱 호감도 94+ & 팬 15,000명 돌파'],
    ['lv07', 'LOVE', '트루 엔딩 · 우리 둘만의 우승 화보', '세상에서 제일 화려한 스포트라이트보다 네 눈빛이 더 좋아.', rRomance('gemhwang', 7, 100, 'wsOr200', 200), '젬짱 호감도 100 & 우승 또는 200안타'],
    // SP (7)
    ['sp01', 'SP', '크롭 유니폼 & 하이삭스 핀업', '유니폼 리폼해 봤어! 어때, 대박 귀엽지?', rStudio(9000, 1), '포토 스튜디오 의뢰 ($9,000)'],
    ['sp02', 'SP', '배팅 장갑 물고 도발 포즈', '타석 들어가기 전에 행운의 포즈 받아 가!', rStudio(14000, 1), '포토 스튜디오 의뢰 ($14,000)'],
    ['sp03', 'SP', '라커룸 거울 앞 셀카 컷', '라커룸 조명 진짜 잘 받는다~ 너도 옆에 서 봐!', rStudio(20000, 2), '포토 스튜디오 의뢰 ($20,000)'],
    ['sp04', 'SP', '서부 해변 비치 발리볼 컷', '여름 원정 특집! 선셋 바다에 나랑 같이 뛰어들래?', rStudio(28000, 2), '포토 스튜디오 의뢰 ($28,000)'],
    ['sp05', 'SP', '에메랄드 미니 파티 드레스', '갈라 파티 드레스 어때? 눈 못 떼는 거 다 보여~', rStudio(38000, 3), '포토 스튜디오 의뢰 ($38,000)'],
    ['sp06', 'SP', '펜트하우스 네온 글래스 바', '야경 보면서 논알코올 칵테일 한 잔! 오늘 밤 주인공은 우리!', rStudio(52000, 3), '포토 스튜디오 의뢰 ($52,000)'],
    ['sp07', 'SP', '골드 컨페티 우승 샴페인 컷', '터뜨린다!! 우승 샴페인 샤워, 제일 먼저 너한테!', rStudio(75000, 4), '포토 스튜디오 의뢰 ($75,000)'],
  ],

  claude: [
    // N (6)
    ['n01', 'N', '전력 분석실의 완벽한 오프닝', '결론부터 말씀드리면, 오늘 타격 데이터는 모두 준비했습니다.', rStarter(), '기본 해금 (스타터 화보)'],
    ['n02', 'N', '정오 그라운드의 스톱워치', '구속과 회전수 측정 완료입니다. 잠시 안경 좀 닦죠.', rWeather('day'), '맑은 정오 경기 출전'],
    ['n03', 'N', '석양 속 불펜 데이터 노트', '노을 각도 때문에 3루 쪽 시야가 눈부십니다. 참고하세요.', rWeather('sunset'), '황금빛 노을 경기 출전'],
    ['n04', 'N', '야간 분석석의 집중 시선', '야간 조명 아래 릴리스 포인트가 선명합니다. 좋은 징조군요.', rWeather('night'), '야간 조명 경기 출전'],
    ['n05', 'N', '흐린 오후의 전술 칠판', '습도가 올라 변화구 각이 커집니다. 제 표를 보시죠.', rWeather('overcast'), '흐린 해풍 경기 출전'],
    ['n06', 'N', '엠파이어 파크 마천루 전망대', '브롱스의 압도적인 스카이라인입니다. 여기서 증명하셔야죠.', rStadium('metro'), '엠파이어 파크 출전'],
    // R (10)
    ['r01', 'R', '첫 탈삼진 · 완벽한 제구', '첫 탈삼진 기록했습니다. 코너워크가 교과서적이었군요.', rStat('k', 1), '통산 1탈삼진 달성'],
    ['r02', 'R', '통산 20탈삼진 · 구위 증명', '20탈삼진. 이제 상대 타선이 초구부터 망설입니다.', rStat('k', 20), '통산 20탈삼진 달성'],
    ['r03', 'R', '통산 60탈삼진 · 삼진 머신', '60탈삼진 돌파입니다. 제 분석표가 틀리지 않았군요.', rStat('k', 60), '통산 60탈삼진 달성'],
    ['r04', 'R', '통산 150탈삼진 · 에이스의 격', '150탈삼진. 오늘만큼은 훈계 대신 박수를 드리겠습니다.', rStat('k', 150), '통산 150탈삼진 달성'],
    ['r05', 'R', '통산 300탈삼진 · 리그 지배자', '300탈삼진입니다. 제 5시간 배터리가 다 닳기 전에 축하하죠.', rStat('k', 300), '통산 300탈삼진 달성'],
    ['r06', 'R', '시즌 .300 타율 · 정교한 배럴', '규정타석 3할입니다. 훌륭한 선구안과 컨택의 결과군요.', rSeasonAvg(0.30, 40), '시즌 타율 .300 이상 유지 (40타수+)'],
    ['r07', 'R', '시즌 .360 타율 · 타격 마스터', '3할 6푼… 통계적 이상치 수준이군요. 감탄했습니다.', rSeasonAvg(0.36, 55), '시즌 타율 .360 이상 유지 (55타수+)'],
    ['r08', 'R', '시즌 ERA 3.00 이하 안정권', '평균자책점 3.00 미만. 벤치가 가장 신뢰하는 수치입니다.', rSeasonEra(3.0, 27), '시즌 ERA 3.00 이하 (9이닝+)'],
    ['r09', 'R', '시즌 ERA 2.20 이하 철벽 마운드', 'ERA 2.20 미만입니다. 완벽에 가까운 투구 내용입니다.', rSeasonEra(2.2, 45), '시즌 ERA 2.20 이하 (15이닝+)'],
    ['r10', 'R', '6구 승부 · 투구 제구 마스터', '6구 승부 투구 450점 이상. 미트 끝을 정확히 찔렀군요.', rSix('pitch', 450), '6구 승부 투구 450점 이상'],
    // SR (7)
    ['sr01', 'SR', '스카우팅 리포트 유출 경고', '타 구단 스카우트가 당신의 투구 폼을 촬영 중입니다.', rStat('scoutRumors', 1), '스카우트 관전 루머 발생'],
    ['sr02', 'SR', '연봉·옵션 계약 정밀 협상', '스카우트 제안서의 독소 조항 세 곳을 찾아냈습니다.', rStat('scoutContacts', 1), '타 구단 스카우트 접촉 이벤트'],
    ['sr03', 'SR', '시즌 목표 3관왕 달성 보고', '올해 제시한 목표를 모두 달성하셨군요. 완벽합니다.', rStat('goalsDone', 3), '시즌 목표 누적 3개 달성'],
    ['sr04', 'SR', '대형 계약서 만년필 서명', '연봉 협상 타결입니다. 다음 시즌도 최고의 조건으로.', rStat('winterDeals', 1), '겨울 재계약 또는 FA 계약'],
    ['sr05', 'SR', '트레이너·시설 마스터 투자', '훈련 인프라 투자는 가장 확실한 복리 수익입니다.', rStat('upgrades', 2), '트레이너 또는 시설 2회 이상 투자'],
    ['sr06', 'SR', '구단 신뢰도 85 돌파', '감독님과 프런트 전원이 당신을 중심으로 팀을 짭니다.', rStat('trust', 85), '감독 신뢰도 85 이상'],
    ['sr07', 'SR', '커리어 이벤트 8회 완벽 대응', '언론과 구단 대응 모두 흠잡을 데 없었습니다.', rStat('eventsResolved', 8), '커리어 이벤트 8회 해결'],
    // SSR (5)
    ['ssr01', 'SSR', '닥터 K · 한 경기 10탈삼진', '한 경기 10탈삼진! 타자들이 전혀 공을 보지 못했습니다.', rFeat('tenK'), '한 경기 10탈삼진 이상'],
    ['ssr02', 'SSR', '선발 6이닝 무실점 퀄리티 피칭', '무실점 역투입니다. 완벽한 완급 조절이었어요.', rFeat('shutoutStart'), '선발 등판 6이닝+ 무실점'],
    ['ssr03', 'SSR', '투타 완벽 지배 · 홈런 + 5K', '같은 경기에서 홈런과 5탈삼진… 기록지가 부족합니다.', rFeat('twoWayDom'), '한 경기 홈런 + 5탈삼진 동시 달성'],
    ['ssr04', 'SSR', '사이영상 · 리그 최강의 투수', '사이영상 수상 축하드립니다. 역사에 남을 시즌입니다.', rFeat('cyYoung'), '시즌 ERA 또는 탈삼진 1위'],
    ['ssr05', 'SSR', '타격왕 · 완벽한 스윙의 증명', '타격왕 등극입니다. 오늘 밤만큼은 규정을 조금 풀어 두죠.', rFeat('batTitle'), '시즌 타율 1위 수상'],
    // LOVE (7)
    ['lv01', 'LOVE', '안경 너머의 은근한 시선', '…제 폼 설명을 들으시는 건가요, 제 눈을 보시는 건가요?', rRomance('claude', 1, 22, 'games', 3), '클로드짱 호감도 22+ & 3경기 출전'],
    ['lv02', 'LOVE', '분석실 야근과 5시간 배터리', '잠깐만… 5분만 어깨를 빌려주시겠습니까? …저장 완료…', rRomance('claude', 2, 35, 'k', 20), '클로드짱 호감도 35+ & 통산 20탈삼진'],
    ['lv03', 'LOVE', '블라우스 단추 푼 자정 브리핑', '조명이 어둡네요. 가까이 오셔서 차트를 같이 보시죠.', rRomance('claude', 3, 52, 'goals', 1), '클로드짱 호감도 52+ & 시즌 목표 1개 달성'],
    ['lv04', 'LOVE', '안경 벗은 스위트룸의 진심', '안경을 벗으니 표정이 더 가까워 보이네요… 기분 탓일까요.', rRomance('claude', 4, 70, 'k', 60), '클로드짱 호감도 70+ & 통산 60탈삼진'],
    ['lv05', 'LOVE', '달빛 서재의 조용한 고백', '논리로는 설명이 안 됩니다. 당신 옆에 있고 싶습니다.', rRomance('claude', 5, 86, 'k', 120), '클로드짱 호감도 86+ & 통산 120탈삼진'],
    ['lv06', 'LOVE', '비밀 서명 · 둘만의 휴일 오후', '오늘 일정은 모두 비공개 처리했습니다. 오직 두 사람뿐이죠.', rRomance('claude', 6, 94, 'trust', 80), '클로드짱 호감도 94+ & 신뢰도 80 이상'],
    ['lv07', 'LOVE', '트루 엔딩 · 처음부터 당신 편', '계산할 필요 없었습니다. 처음부터 제 마음은 당신 편이었으니까요.', rRomance('claude', 7, 100, 'wsOr200', 200), '클로드짱 호감도 100 & 우승 또는 200K/안타'],
    // SP (7)
    ['sp01', 'SP', '오피스 블라우스 & 야구 유니폼', '구단 유니폼을 블라우스 위에 걸쳐 봤습니다. 의외로 괜찮군요.', rStudio(9000, 1), '포토 스튜디오 의뢰 ($9,000)'],
    ['sp02', 'SP', '필라테스 컨디셔닝 스트레칭', '코어 밸런스 시범입니다. 시선은 자세에 집중해 주십시오.', rStudio(14000, 1), '포토 스튜디오 의뢰 ($14,000)'],
    ['sp03', 'SP', '라커룸 소파의 안경 올린 포즈', '잠시 휴식 시간입니다. 옆자리는 비워 두었습니다.', rStudio(20000, 2), '포토 스튜디오 의뢰 ($20,000)'],
    ['sp04', 'SP', '프라이빗 리조트 선베드 독서', '휴양지에서도 리포트는 읽지만… 지금은 내려놓을까요?', rStudio(28000, 2), '포토 스튜디오 의뢰 ($28,000)'],
    ['sp05', 'SP', '올스타 펜트하우스 벨벳 드레스', '펜트하우스 승급 축하드립니다. 이 벽에 어울리는 한 장을 준비했죠.', rStudio(38000, 3), '라커 Lv.3 승급 특전 또는 의뢰 ($38,000)'],
    ['sp06', 'SP', '미드나잇 와인 바 클로즈업', '한 잔 정도는 허용 기준 내입니다. 건배하시죠.', rStudio(52000, 3), '포토 스튜디오 의뢰 ($52,000)'],
    ['sp07', 'SP', '로열 스위트 샹들리에 특전 화보', '가장 높은 자리에 오른 선수에게 바치는 프라이빗 포트레이트입니다.', rStudio(75000, 4), '포토 스튜디오 의뢰 ($75,000)'],
  ],

  grok: [
    // N (6)
    ['n01', 'N', '불펜 철망 앞 거친 도발', '야, 쫄았냐? 똑바로 서서 내 눈부터 맞춰 봐.', rStarter(), '기본 해금 (스타터 화보)'],
    ['n02', 'N', '한낮 더그아웃 오프숄더 재킷', '덥네. 뭐, 재킷 좀 내렸다고 눈 돌아가는 거냐?', rWeather('day'), '맑은 정오 경기 출전'],
    ['n03', 'N', '노을 빛 마운드의 카리스마', '해 질 녘이 제일 멋있어. 한 방 제대로 날려 봐.', rWeather('sunset'), '황금빛 노을 경기 출전'],
    ['n04', 'N', '나이트 게임 스포트라이트 갸루', '밤 경기 시작이다. 야구장 불 다 켜졌는데 안 뛸 거냐?', rWeather('night'), '야간 조명 경기 출전'],
    ['n05', 'N', '빗속 마운드의 강렬한 눈빛', '비 좀 온다고 뺄 놈 아니지? 젖은 채로 끝내 버려.', rWeather('rain'), '빗속 경기 출전'],
    ['n06', 'N', '골든 베이 현수교 앞 바람', '바닷바람 시원하네. 저 바다까지 공 넘겨 버려라.', rStadium('bay'), '골든 베이 파크 출전'],
    // R (10)
    ['r01', 'R', '5경기 연속 안타 · 기세 점화', '오, 다섯 경기 연속? 꽤 버티는데? 인정할게.', rStat('bestStreak', 5), '5경기 연속 안타'],
    ['r02', 'R', '10경기 연속 안타 · 핫 스트릭', '열 경기 연속이야. 지금 네 방망이는 아무도 못 막아.', rStat('bestStreak', 10), '10경기 연속 안타'],
    ['r03', 'R', '20경기 연속 안타 · 불타는 배트', '20경기 연속?! 야, 이건 내가 졌다. 넌 괴물이야.', rStat('bestStreak', 20), '20경기 연속 안타'],
    ['r04', 'R', '통산 10홈런 · 묵직한 한 방', '10홈런. 이제야 좀 장타자 티가 나네.', rStat('hr', 10), '통산 10홈런 달성'],
    ['r05', 'R', '통산 25홈런 · 구장 공포의 대상', '25홈런! 투수 얼굴 하얗게 질리는 거 봤냐?', rStat('hr', 25), '통산 25홈런 달성'],
    ['r06', 'R', '통산 50홈런 · 빅리그 거포', '50홈런 돌파! 오늘 밤 술값은 내가 쏠게, 쿨하게.', rStat('hr', 50), '통산 50홈런 달성'],
    ['r07', 'R', '통산 80홈런 · 올타임 슬러거', '80홈런이라니… 내 자존심 다 접고 박수 쳐 준다.', rStat('hr', 80), '통산 80홈런 달성'],
    ['r08', 'R', '통산 50안타 · 거침없는 스윙', '50안타. 초구부터 시원하게 돌리는 맛 알겠지?', rStat('hits', 50), '통산 50안타 달성'],
    ['r09', 'R', '시즌 .380 타율 · 공포의 3번', '3할 8푼?! 야, 상대 투수가 불쌍해지려고 하네.', rSeasonAvg(0.38, 55), '시즌 타율 .380 이상 유지 (55타수+)'],
    ['r10', 'R', '6구 승부 · 투구 850점 강속구', '6구 승부 투구 850점! 묵직하게 꽂히는 맛 죽이네!', rSix('pitch', 850), '6구 승부 투구 850점 이상'],
    // SR (7)
    ['sr01', 'SR', '라이벌전 완벽 격파', '야, 그 잘난 라이벌 완전히 눌렀네? 통쾌해서 좋구만!', rStat('rivalWins', 1), '라이벌전 1승 달성'],
    ['sr02', 'SR', '라이벌전 3연승 지배', '세 번이나 꺾었으면 이제 네가 리그 얼굴이지.', rStat('rivalWins', 3), '라이벌전 누적 3승'],
    ['sr03', 'SR', '스카우트 관전석 정면 응시', '저기 스카우트 보이냐? 오늘 보란 듯이 한 방 먹여 줘.', rStat('scoutRumors', 1), '스카우트 관전 루머 발생'],
    ['sr04', 'SR', '타 구단 스카우트 거친 협상', '몸값 후려치면 내가 바로 엎어 버릴 테니까 걱정 마.', rStat('scoutContacts', 1), '타 구단 스카우트 접촉 이벤트'],
    ['sr05', 'SR', '대형 트레이드 · 새 구장 정복', '팀 옮겼다고 기죽지 마. 여기서도 1인자 먹으면 돼.', rStat('clubMoves', 1), '트레이드 또는 FA 이적 체결'],
    ['sr06', 'SR', '명성 60 · 프랜차이즈 스타', '길 가다 다들 네 이름 부르더라. 어깨 좀 펴도 돼.', rStat('fame', 60), '명성 60 이상 달성'],
    ['sr07', 'SR', '팬 4만 명 · 록스타급 환호', '4만 명이 네 이름 외칠 때 소름 안 돋냐? 난 돋던데.', rStat('fans', 40000), '구단 팬 40,000명 돌파'],
    // SSR (5)
    ['ssr01', 'SSR', '한 경기 3안타 맹폭', '하루 3안타! 투수 멘탈 다 털렸을걸?', rFeat('threeHit'), '한 경기 3안타 이상'],
    ['ssr02', 'SSR', '끝내기 홈런 · 배트 플립', '끝내기 한 방!! 야, 그게 바로 야구지!!', rFeat('walkOff'), '끝내기 승리 경기 달성'],
    ['ssr03', 'SSR', '사이클링 히트 · 구장 정복', '사이클링 히트?! 오늘 밤은 네가 하라는 대로 다 해 줄게.', rFeat('cycle'), '한 경기 사이클링 히트 달성'],
    ['ssr04', 'SSR', '포스트시즌 가을의 지배자', '10월에 진짜 강해지는 놈… 내가 딱 좋아하는 타입이야.', rFeat('postseasonWin'), '포스트시즌 경기 승리'],
    ['ssr05', 'SSR', '명예의 전당급 통산 300안타+', '300안타 돌파. 야, 넌 진짜 레전드 맞다. 완벽히 인정.', rStat('hits', 300), '통산 300안타 달성'],
    // LOVE (7)
    ['lv01', 'LOVE', '불펜 벽에 기댄 거친 미소', '뭐야, 왜 그렇게 빤히 봐? 반했으면 반했다고 말해.', rRomance('grok', 1, 22, 'games', 3), '그록짱 호감도 22+ & 3경기 출전'],
    ['lv02', 'LOVE', '야간 라커룸의 오프숄더 유혹', '승부처에서 이기고 왔으니 상 하나는 줘야지. 가까이 와.', rRomance('grok', 2, 35, 'hits', 20), '그록짱 호감도 35+ & 통산 20안타'],
    ['lv03', 'LOVE', '바닷가 바에서의 1:1 건배', '네 앞에서만 허세 안 부려도 편하더라. 이상하지?', rRomance('grok', 3, 52, 'rivalWins', 1), '그록짱 호감도 52+ & 라이벌전 승리'],
    ['lv04', 'LOVE', '스위트룸 소파 위의 도발', '야, 긴장 풀고 이리 앉아. 오늘 밤은 잔소리 안 할게.', rRomance('grok', 4, 70, 'hr', 18), '그록짱 호감도 70+ & 통산 18홈런'],
    ['lv05', 'LOVE', '네온 스위트의 진심 고백', '딴 놈한테 눈길 주면 진짜 끝이야. 넌 내 거니까, 알았냐?', rRomance('grok', 5, 86, 'hits', 100), '그록짱 호감도 86+ & 통산 100안타'],
    ['lv06', 'LOVE', '선셋 요트 프라이빗 데이트', '바다 위엔 우리 둘뿐이야. 쿨한 척 그만하고 안아 줘.', rRomance('grok', 6, 94, 'fame', 55), '그록짱 호감도 94+ & 명성 55 이상'],
    ['lv07', 'LOVE', '트루 엔딩 · 이긴 자의 옆자리', '내 옆자리는 이긴 놈만 앉는 거야. 평생 비워 둘게, 네 자리.', rRomance('grok', 7, 100, 'wsOr200', 200), '그록짱 호감도 100 & 우승 또는 200안타'],
    // SP (7)
    ['sp01', 'SP', '블랙 오버재킷 & 배트 핀업', '검은 재킷에 야구 배트… 이 분위기 나 아니면 못 살리지.', rStudio(9000, 1), '포토 스튜디오 의뢰 ($9,000)'],
    ['sp02', 'SP', '짐에서 땀 닦는 원숙한 시선', '운동 끝났으면 물 좀 건네 줘. …뭐, 딴 데 보지 말고.', rStudio(14000, 1), '포토 스튜디오 의뢰 ($14,000)'],
    ['sp03', 'SP', '라커룸 샤워 직후 젖은 금발', '머리 아직 안 말랐는데 문 열고 들어오냐? …뭐, 상관없지만.', rStudio(20000, 2), '포토 스튜디오 의뢰 ($20,000)'],
    ['sp04', 'SP', '황금빛 비치 리조트 선글라스', '여름 화보 찍자며? 이 정도 포즈면 만족하냐?', rStudio(28000, 2), '포토 스튜디오 의뢰 ($28,000)'],
    ['sp05', 'SP', '블랙 슬릿 이브닝 드레스', '시상식 드레스. 숨 막힌다고? 칭찬으로 들을게.', rStudio(38000, 3), '포토 스튜디오 의뢰 ($38,000)'],
    ['sp06', 'SP', '스카이라운지 레드 와인 나이트', '도시 불빛 다 내려다보이네. 이 밤은 우리 둘 거야.', rStudio(52000, 3), '포토 스튜디오 의뢰 ($52,000)'],
    ['sp07', 'SP', '로열 VIP 라커룸 마스터 포스터', '최고급 라커룸 축하해. 정중앙 제일 큰 액자에 나 걸어 둬.', rStudio(75000, 4), '라커 Lv.4 승급 특전 또는 의뢰 ($75,000)'],
  ],

  deepseek: [
    // N (6)
    ['n01', 'N', '고래 메이드의 따뜻한 컨디셔닝', '어서 오세요. 경기 전 어깨 스트레칭부터 도와드릴게요.', rStarter(), '기본 해금 (스타터 화보)'],
    ['n02', 'N', '정오 불펜의 시원한 물병', '해가 뜨거우니까 수분 보충 잊지 마세요. 자, 여기요.', rWeather('day'), '맑은 정오 경기 출전'],
    ['n03', 'N', '노을 빛 덕아웃의 미소', '노을이 정말 부드럽네요. 오늘 투구도 분명 좋을 거예요.', rWeather('sunset'), '황금빛 노을 경기 출전'],
    ['n04', 'N', '달빛 그라운드의 고래 꼬리', '밤공기가 차분해서 집중하기 좋아요. 천천히 숨 고르세요.', rWeather('night'), '야간 조명 경기 출전'],
    ['n05', 'N', '빗소리 들리는 실내 불펜', '비 오는 날엔 어깨를 더 따뜻하게 풀어야 해요.', rWeather('rain'), '빗속 경기 출전'],
    ['n06', 'N', '서울 그랜드 파크 한강 야경', '한강 타워 불빛이 반짝여요. 국제 무대에서도 빛나실 거예요.', rStadium('seoul'), '서울 그랜드 파크 출전'],
    // R (10)
    ['r01', 'R', '통산 10탈삼진 · 부드러운 시작', '벌써 열 번째 탈삼진이에요. 리듬이 정말 좋으세요.', rStat('k', 10), '통산 10탈삼진 달성'],
    ['r02', 'R', '통산 40탈삼진 · 깊은 구위', '40탈삼진! 어머, 제 메모보다 훨씬 빠른 속도예요.', rStat('k', 40), '통산 40탈삼진 달성'],
    ['r03', 'R', '통산 100탈삼진 · 푸른 파도', '100탈삼진 축하드려요! 어깨 아이싱 특별히 해 드릴게요.', rStat('k', 100), '통산 100탈삼진 달성'],
    ['r04', 'R', '통산 220탈삼진 · 심해의 에이스', '220탈삼진이에요. 타자들이 파도에 휩쓸리는 것 같아요.', rStat('k', 220), '통산 220탈삼진 달성'],
    ['r05', 'R', '통산 400탈삼진 · 전설의 오른팔', '400탈삼진… 모든 공의 궤적을 제 기억 속에 담아 뒀어요.', rStat('k', 400), '통산 400탈삼진 달성'],
    ['r06', 'R', '통산 15안타 · 우회 해법의 타격', '공을 기다리는 눈이 부드러워졌어요. 정말 멋져요.', rStat('hits', 15), '통산 15안타 달성'],
    ['r07', 'R', '통산 75안타 · 꾸준한 안타 제조기', '75안타 달성! 지피짱 메모에서도 칭찬이 가득하던데요?', rStat('hits', 75), '통산 75안타 달성'],
    ['r08', 'R', '시즌 ERA 2.60 이하 · 고요한 마운드', 'ERA 2.60 이하라니, 마운드 위가 바다처럼 평온해요.', rSeasonEra(2.6, 30), '시즌 ERA 2.60 이하 (10이닝+)'],
    ['r09', 'R', '시즌 ERA 1.90 이하 · 완벽한 제구', '1점대 평균자책점이에요! 오늘은 정말 푹 쉬셔야 해요.', rSeasonEra(1.9, 45), '시즌 ERA 1.90 이하 (15이닝+)'],
    ['r10', 'R', '6구 승부 · 정밀 투구 1,000점', '6구 승부 투구 1,000점! 바늘구멍도 통과할 제구예요.', rSix('pitch', 1000), '6구 승부 투구 1,000점 이상'],
    // SR (7)
    ['sr01', 'SR', '스카우트 노트를 살짝 엿본 날', '어머, 타 구단 스카우트가 높게 평가하고 있었어요… 잠깐 참고만 했어요.', rStat('scoutRumors', 1), '스카우트 관전 루머 발생'],
    ['sr02', 'SR', '스카우트 접촉 · 숨겨진 휴식 조항', '계약서 구석에 등판 간격 보장 조항을 챙겨 두었어요.', rStat('scoutContacts', 1), '타 구단 스카우트 접촉 이벤트'],
    ['sr03', 'SR', '데뷔 첫 세이브 · 마지막 아웃', '마지막 공을 지켜내셨어요! 정말 수고 많으셨어요.', rStat('saves', 1), '통산 1세이브 달성'],
    ['sr04', 'SR', '통산 10세이브 · 철벽 수호신', '10세이브! 9회에 마운드에 오르실 때마다 마음이 놓여요.', rStat('saves', 10), '통산 10세이브 달성'],
    ['sr05', 'SR', '통산 25경기 등판 · 강철 어깨', '25번째 등판이에요. 앞으로도 어깨 관리는 저한테 맡겨 주세요.', rStat('appearances', 25), '통산 25경기 등판'],
    ['sr06', 'SR', '국제 대회 대표팀 출정식', '태극 마크 유니폼이 너무 잘 어울리세요. 끝까지 응원할게요.', rStat('wbcPlayed', 1), '베이스볼 클래식 출전'],
    ['sr07', 'SR', '스폰서 3관왕 글로벌 스타', '이제 전 세계 팬들이 당신의 경기를 챙겨 봐요.', rStat('sponsors', 3), '스폰서 3개 이상 계약'],
    // SSR (5)
    ['ssr01', 'SSR', '선발 노히트 역투 · 환상의 밤', '피안타 0개 역투… 마법 같은 투구였어요. 평생 못 잊을 거예요.', rFeat('noHitStart'), '선발 등판 5이닝+ 무피안타'],
    ['ssr02', 'SSR', '닥터 K · 한 경기 7탈삼진 쇼', '일곱 번이나 삼진을 잡으셨어요! 포수 미트 소리가 경쾌했죠.', rFeat('sevenK'), '한 경기 7탈삼진 이상'],
    ['ssr03', 'SSR', 'WBC 국제 챔피언십 우승', '세계 정상이에요! 메달 걸어 드려도 될까요?', rFeat('wbcChamp'), '베이스볼 클래식 우승'],
    ['ssr04', 'SSR', '시즌 100안타 & 100K 투타 신화', '한 시즌 100안타와 100탈삼진… 정말 전설이 되셨군요.', rFeat('twoWay100'), '통산 100안타 & 100탈삼진 동시 달성'],
    ['ssr05', 'SSR', '월드 시리즈 통합 우승 축하', '우승 축하드려요! 오늘 밤은 저도 함께 기쁨을 나누고 싶어요.', rFeat('wsChamp'), '월드시리즈 우승'],
    // LOVE (7)
    ['lv01', 'LOVE', '회복실의 다정한 아이싱 케어', '어깨가 조금 뭉쳤네요… 힘 빼시고 저한테 편히 맡기세요.', rRomance('deepseek', 1, 22, 'games', 3), '딥시크짱 호감도 22+ & 3경기 출전'],
    ['lv02', 'LOVE', '메이드 리본 매만지며 속삭인 밤', '…남들 몰래 둘만의 회복 루틴을 만들까요? 비밀이에요.', rRomance('deepseek', 2, 35, 'k', 15), '딥시크짱 호감도 35+ & 통산 15탈삼진'],
    ['lv03', 'LOVE', '원정 호텔 창가의 따뜻한 차', '밤늦게까지 수고 많으셨어요. 이쪽 소파에 나란히 앉으실래요?', rRomance('deepseek', 3, 52, 'goals', 1), '딥시크짱 호감도 52+ & 시즌 목표 1개 달성'],
    ['lv04', 'LOVE', '앞치마 끈을 푼 달빛 회복실', '오늘은 메이드가 아니라… 그냥 당신 곁에 있고 싶은 사람으로요.', rRomance('deepseek', 4, 70, 'k', 50), '딥시크짱 호감도 70+ & 통산 50탈삼진'],
    ['lv05', 'LOVE', '푸른 밤하늘 아래 수줍은 고백', '지피짱 메모에도 없는 답을 찾았어요… 제가 당신을 좋아한다는 거예요.', rRomance('deepseek', 5, 86, 'k', 100), '딥시크짱 호감도 86+ & 통산 100탈삼진'],
    ['lv06', 'LOVE', '한강 야경 프라이빗 디너', '물빛에 비친 야경이 예쁘죠? 손을 잡아 주시면 더 따뜻할 것 같아요.', rRomance('deepseek', 6, 94, 'appearances', 15), '딥시크짱 호감도 94+ & 통산 15등판'],
    ['lv07', 'LOVE', '트루 엔딩 · 평생 간직할 기록', '당신의 모든 기록과 웃음을 제 메모에 평생 간직할게요.', rRomance('deepseek', 7, 100, 'wsOr200', 200), '딥시크짱 호감도 100 & 우승 또는 200K/안타'],
    // SP (7)
    ['sp01', 'SP', '야구 유니폼 + 메이드 머리띠 핀업', '유니폼 위에 앞치마를 둘러 봤어요. 어때요, 어울리나요?', rStudio(9000, 1), '포토 스튜디오 의뢰 ($9,000)'],
    ['sp02', 'SP', '요가 매트 위의 유연한 스트레칭', '투구 후엔 이렇게 허리와 어깨를 쭉 풀어 주는 게 좋아요.', rStudio(14000, 1), '포토 스튜디오 의뢰 ($14,000)'],
    ['sp03', 'SP', '라커룸 탕비실 달콤한 에스프레소', '경기 전에 따뜻하게 한 잔 준비했어요. 시럽은 조금만 넣었죠.', rStudio(20000, 2), '포토 스튜디오 의뢰 ($20,000)'],
    ['sp04', 'SP', '푸른 바다 리조트 파라솔 아래', '바다가 고향 같아서 기분이 좋아요. 같이 발 담글래요?', rStudio(28000, 2), '포토 스튜디오 의뢰 ($28,000)'],
    ['sp05', 'SP', '사파이어 실크 이브닝 드레스', '시상식 드레스를 입어 봤어요… 꼬리도 예쁘게 정리했답니다.', rStudio(38000, 3), '포토 스튜디오 의뢰 ($38,000)'],
    ['sp06', 'SP', '달빛 스위트 티 라운지', '조용한 밤이에요. 오늘 경기 이야기, 처음부터 다 들려주세요.', rStudio(52000, 3), '포토 스튜디오 의뢰 ($52,000)'],
    ['sp07', 'SP', '딥블루 로열 VIP 시그니처 화보', '가장 소중한 액자 자리를 주셔서 감사해요. 언제나 응원할게요.', rStudio(75000, 4), '포토 스튜디오 의뢰 ($75,000)'],
  ],
};

let seq = 0;
export const PINUP_CATALOG = HEROINE_ORDER.flatMap((heroine) =>
  BLUEPRINT[heroine].map(([code, tier, title, quote, rule, hint]) => {
    const id = `${heroine}-${code}`;
    seq += 1;
    return {
      no: seq,
      id,
      code,
      heroine,
      heroineName: HEROINE_PROFILES[heroine].name,
      tier,
      title,
      quote,
      rule,
      hint,
      starter: rule.kind === 'starter',
      price: rule.kind === 'studio' ? rule.price : 0,
      lockerMin: rule.kind === 'studio' ? (rule.lockerMin || 1) : 1,
      fullUrl: `./assets/gallery/full/${id}.webp`,
      thumbUrl: `./assets/gallery/thumb/${id}.webp`,
    };
  })
);

// Titles describe the seven scenes in each shoot. The original card ID,
// saved ownership and the baseball requirement are independent of this text.
const commemorativeTitles = {
  chatjip:  ['복도에 든 햇살','나무 배트 한 자루','원정지의 불빛','경기 뒤의 휴식','달빛 아래 야구장','노을빛 밀짚모자','장미와 촛불'],
  gemhwang: ['민트색 리본','배팅 케이지에서','바람 부는 발코니','책상 위의 미소','야간 경기 초대석','바닷가의 석양','꽃잎이 날리는 밤'],
  claude:   ['창가의 안경 너머','타격 연습 노트','도시의 저녁','마지막 분석이 끝나고','자줏빛 드레스','바다를 마주한 오후','시즌 마지막 만찬'],
  grok:     ['해 질 녘의 통로','스윙 연습','도심의 테라스','늦은 밤 라운지','네온과 달빛','바다 위의 노을','붉은 장미의 밤'],
  deepseek: ['경기장 한 바퀴','야간 타격 훈련','푸른 항구의 밤','스탠드 불빛 아래','푸른 달과 조명탑','파도와 밀짚모자','시즌을 기념하며'],
};

// Keep the stable asset IDs, including older EX-series saves. The album
// shows the sporting achievement, with no dialogue or relationship meter.
export function photoCaption(card) {
  if (!card) return null;
  if (card.rule.kind === 'romance') {
    const hint = card.rule.goalKind === 'wsOr200'
      ? '우승 또는 통산 200안타·200탈삼진 중 하나'
      : card.hint.split(' & ').at(-1);
    return {...card, title: commemorativeTitles[card.heroine][Number(card.code.slice(2))-1], hint, quote:''};
  }
  if (card.rule.stat === 'eventsResolved') return {...card,
    title: card.rule.target === 4 ? '인터뷰 대기실' : '훈련을 마치고', hint:'훈련 '+card.rule.target+'회', quote:''};
  return {...card, quote:''};
}
export const ALBUM = PINUP_CATALOG.map(photoCaption);
export const ALBUM_BY_ID = Object.fromEntries(ALBUM.map(card => [card.id, card]));

// The panel and the browser share the ordering. Only owned images form
// a sequence, even when the grid also shows undiscovered items.
export function filteredAlbum(owned, recent, person='all', grade='all', ownership='all') {
  return ALBUM.filter(card =>
    (person==='all'||card.heroine===person) && (grade==='all'||card.tier===grade) &&
    (ownership==='all'||owned.has(card.id)===(ownership==='owned'))
  ).sort((a,b)=>Number(recent.has(b.id))-Number(recent.has(a.id))||
    Number(owned.has(b.id))-Number(owned.has(a.id))||b.no-a.no);
}

export function photoSequence(visible, owned, cardId) {
  if(!owned.has(cardId))return null;
  const photos=visible.filter(card=>owned.has(card.id));
  const i=photos.findIndex(card=>card.id===cardId),n=photos.length;
  if(i<0||n<2)return null;
  return {number:i+1,total:n,prev:photos[(i+n-1)%n].id,next:photos[(i+1)%n].id};
}

export const PINUP_BY_ID = Object.fromEntries(PINUP_CATALOG.map((card) => [card.id, card]));
export const STARTER_PINUPS = PINUP_CATALOG.filter((card) => card.starter).map((card) => card.id);

export function lockerTierFor(level = 1) {
  return LOCKER_TIERS.find((t) => t.level === level) || LOCKER_TIERS[0];
}

export function nextLockerTier(level = 1) {
  return LOCKER_TIERS.find((t) => t.level === level + 1) || null;
}

export function cardRuleSatisfied(card, snapshot) {
  const { rule } = card;
  if (!rule) return false;
  switch (rule.kind) {
    case 'starter':
      return true;
    case 'weather':
      return !!snapshot.visitedWeathers?.[rule.value];
    case 'stadium':
      return !!snapshot.visitedStadiums?.[rule.value];
    case 'stat':
      return (snapshot.stats?.[rule.stat] || 0) >= rule.target;
    case 'seasonAvg':
      return (snapshot.season?.ab || 0) >= rule.minAb && (snapshot.season.hits / snapshot.season.ab) >= rule.target;
    case 'seasonEra':
      return (snapshot.season?.outs || 0) >= rule.minOuts && (snapshot.season.earned * 27 / snapshot.season.outs) <= rule.target;
    case 'six':
      return (snapshot.six?.[rule.role] || 0) >= rule.target;
    case 'feat':
      return !!snapshot.feats?.[rule.feat];
    case 'romance': {
      const aff = snapshot.affinity?.[rule.heroine] || 0;
      if (!snapshot.baseballOnly && aff < rule.affinity) return false;
      if (rule.goalKind === 'games') return (snapshot.stats?.games || 0) >= rule.goalTarget;
      if (rule.goalKind === 'hits') return (snapshot.stats?.hits || 0) >= rule.goalTarget;
      if (rule.goalKind === 'hr') return (snapshot.stats?.hr || 0) >= rule.goalTarget;
      if (rule.goalKind === 'k') return (snapshot.stats?.k || 0) >= rule.goalTarget;
      if (rule.goalKind === 'goals') return (snapshot.stats?.goalsDone || 0) >= rule.goalTarget;
      if (rule.goalKind === 'rivalWins') return (snapshot.stats?.rivalWins || 0) >= rule.goalTarget;
      if (rule.goalKind === 'fans') return (snapshot.stats?.fans || 0) >= rule.goalTarget;
      if (rule.goalKind === 'trust') return (snapshot.stats?.trust || 0) >= rule.goalTarget;
      if (rule.goalKind === 'fame') return (snapshot.stats?.fame || 0) >= rule.goalTarget;
      if (rule.goalKind === 'appearances') return (snapshot.stats?.appearances || 0) >= rule.goalTarget;
      if (rule.goalKind === 'wsOr200') {
        return !!snapshot.feats?.wsChamp || !!snapshot.feats?.wbcChamp
          || (snapshot.stats?.hits || 0) >= rule.goalTarget || (snapshot.stats?.k || 0) >= rule.goalTarget;
      }
      return false;
    }
    case 'studio':
      return !!snapshot.studioBought?.[card.id];
    default:
      return false;
  }
}

export function cardProgressInfo(card, snapshot) {
  const { rule } = card;
  if (!rule) return { pct: 0, text: '' };
  if (rule.kind === 'stat') {
    const cur = snapshot.stats?.[rule.stat] || 0;
    return { pct: Math.min(1, cur / Math.max(1, rule.target)), text: `${cur} / ${rule.target}` };
  }
  if (rule.kind === 'romance') {
    if (snapshot.baseballOnly) {
      const cur = Math.floor(rule.goalKind === 'wsOr200'
        ? Math.max(snapshot.stats.hits, snapshot.stats.k)
        : snapshot.stats[rule.goalKind === 'goals' ? 'goalsDone' : rule.goalKind] || 0);
      const target = rule.goalTarget;
      return {pct: cardRuleSatisfied(card, snapshot) ? 1 : Math.min(1, cur / target), text: cur + ' / ' + target};
    }
    const aff = Math.round(snapshot.affinity?.[rule.heroine] || 0);
    return { pct: Math.min(1, aff / Math.max(1, rule.affinity)), text: `호감도 ${aff} / ${rule.affinity}` };
  }
  if (rule.kind === 'seasonAvg') {
    const ab = snapshot.season?.ab || 0;
    const avg = ab ? (snapshot.season.hits / ab) : 0;
    return { pct: Math.min(1, (ab >= rule.minAb ? avg / rule.target : (ab / rule.minAb) * 0.7)), text: `${ab}타수 · .${String(Math.round(avg * 1000)).padStart(3, '0')}` };
  }
  if (rule.kind === 'seasonEra') {
    const outs = snapshot.season?.outs || 0;
    const era = outs ? (snapshot.season.earned * 27 / outs) : 9.99;
    return { pct: outs >= rule.minOuts ? Math.min(1, rule.target / Math.max(0.5, era)) : Math.min(0.7, outs / rule.minOuts * 0.7), text: `${(outs / 3).toFixed(1)}이닝 · ERA ${outs ? era.toFixed(2) : '—'}` };
  }
  if (rule.kind === 'six') {
    const cur = snapshot.six?.[rule.role] || 0;
    return { pct: Math.min(1, cur / Math.max(1, rule.target)), text: `${cur} / ${rule.target}점` };
  }
  return { pct: cardRuleSatisfied(card, snapshot) ? 1 : 0, text: card.hint };
}
