import {arcs} from './career-edition.js';
const storyActive=c=>!!(arcs&&c?.pro&&!c.pro.meta?.baseballOnly);
import {HEROINE_ORDER} from './pinup-catalog.js';

export const isMultiCutEvent = ev => Array.isArray(ev?.steps) && ev.steps.length > 0;

function enterStep(session) {
  const step = session.steps[session.stepIndex];
  Object.assign(session.speakers, step.speakers);
  if (step.mood) session.mood = step.mood;
  if (Object.hasOwn(step, 'cg')) session.cg = step.cg;
}

export function createSceneSession(ev) {
  const steps = isMultiCutEvent(ev) ? ev.steps : [{
    speakerId: ev.speakerId, text: ev.prompt, choices: ev.choices, expr: ev.clip,
    speakers: {left: ev.speakerId}, cg: ev.pinupId ?? null,
  }];
  const session = {
    steps, stepIndex: 0, speakers: {left: null, right: null},
    mood: 'day', cg: null, effectsList: [], flags: [], transcript: [], finished: false,
  };
  enterStep(session);
  return session;
}

export function sceneSnapshot(session) {
  const {steps, stepIndex, speakers, mood, cg, finished, effectsList, flags, transcript} = session;
  let remaining = 0, index = stepIndex;
  const visited = new Set();
  while (!finished && steps[index] && !visited.has(index)) {
    visited.add(index);
    const step = steps[index];
    index = stepTarget(steps, step.choices?.[0]?.nextStep ?? step.nextStep ?? index + 1);
    remaining++;
  }
  return {
    done: finished, step: finished ? null : steps[stepIndex], stepIndex, totalSteps: steps.length,
    cutNumber: transcript.length + Number(!finished), cutTotal: transcript.length + remaining,
    speakers: {...speakers}, mood, cg,
    outcome: finished ? {effectsList: [...effectsList], flags: [...flags], transcript: [...transcript]} : null,
  };
}

const stepTarget = (steps, target) => typeof target === 'string' ? steps.findIndex(cut => cut.id === target) : target;

export function advanceScene(session, choiceIndex = null) {
  if (session.finished) return sceneSnapshot(session);
  const step = session.steps[session.stepIndex];
  const chosen = Number.isInteger(choiceIndex) ? step.choices?.[choiceIndex] : null;
  if (step.choices?.length && !chosen) return sceneSnapshot(session);
  const target = (chosen ? chosen.nextStep : step.nextStep) ?? session.stepIndex + 1;
  const nextIndex = stepTarget(session.steps, target);
  if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex > session.steps.length) {
    throw new RangeError('Invalid scene transition');
  }
  const speakerId = step.speakerId;
  if (step.effects) session.effectsList.push({speakerId, effects: step.effects});
  if (chosen?.effects) session.effectsList.push({speakerId, effects: chosen.effects});
  for (const flag of [step.flag, chosen?.flag]) if (flag && !session.flags.includes(flag)) session.flags.push(flag);
  session.transcript.push({speakerId, text: step.text, choiceLabel: chosen?.label, reply: chosen?.reply, clip: chosen?.clip ?? step.expr});
  session.finished = nextIndex === session.steps.length;
  if (!session.finished) {
    session.stepIndex = nextIndex;
    enterStep(session);
  }
  return sceneSnapshot(session);
}

export function ensureMessengerState(c) {
  const messenger = ((c.pro.meta ??= {}).messenger ??= {});
  messenger.threads ??= {};
  messenger.unread ??= {};
  messenger.seq ??= 0;
  messenger.sent ??= {};
  for (const id of HEROINE_ORDER) {
    messenger.threads[id] ??= [];
    messenger.unread[id] ??= 0;
  }
  return messenger;
}

function appendMessage(state, heroineId, message) {
  const thread = state.threads[heroineId];
  thread.push({id: ++state.seq, ...message});
  if (thread.length > 24) {
    const removed = thread.shift();
    if (removed.unread) state.unread[heroineId] = Math.max(0, state.unread[heroineId] - 1);
  }
}

const replyLines = {
  chatjip: ['응. 다음 일정에 반영했어.', '확인했어. 기록은 내가 챙길게.'],
  gemhwang: ['좋아! 다음에도 제일 먼저 나한테 알려 줘.', '히히, 그럼 내가 기념 문구 하나 생각해 둘게!'],
  claude: ['확인했습니다. 다음 경기 준비에 반영하겠습니다.', '좋습니다. 자료를 정리해 두겠습니다.'],
  grok: ['그래. 다음에 말 바꾸기 없기다.', '하, 좋아. 다음 경기에서도 보여 줘.'],
  deepseek: ['네, 오늘은 여기까지만 하고 편히 쉬세요.', '좋아요. 다음에 같이 천천히 살펴봐요.'],
};

const betLines = {
  chatjip: ['약속 지킨 거 확인했어.', '목표까지 못 간 건 확인했어. 다음 경기 일정은 그대로야.'],
  gemhwang: ['봤어? 약속 달성! 이 정도면 자랑해도 되겠지?', '약속은 빗나갔네! 다음엔 내가 응원 문구부터 바꿔 볼까?'],
  claude: ['경기 전 합의한 목표를 달성했습니다.', '목표에 미달했습니다. 다음 경기에서는 조건부터 검토하죠.'],
  grok: ['야, 진짜 약속을 지켰네. 오늘은 큰소리 좀 쳐도 돼.', '약속은 못 지켰네. 나도 쉽게 될 줄 알았어. 틀렸다, 인정.'],
  deepseek: ['약속을 지키셨네요. 오늘은 마음 편히 쉬셔도 돼요.', '오늘은 아쉬웠죠. 다음엔 시작하기 전에 몸부터 풀어 봐요.'],
};

const milestoneMessages = {
  debut: ['chatjip', '첫 경기 기록 확인했어. 다음 원정표 위에 오늘 날짜도 붙여 둘게.',
    ['첫 경기 표를 남겨 줘', '확인했어. 원정표 뒤쪽에 같이 꽂아 뒀어.']],
  hr: ['gemhwang', '시즌 첫 홈런! 이번엔 거리 안 지어냈어. 공 넘어갈 때 관중석 소리부터 들어 볼래?',
    ['관중석 소리를 남겨 줘', '좋아! 내 고함만 조금 줄이면 원본 그대로야.']],
  ten_k: ['claude', '한 경기 두 자릿수 탈삼진입니다. 마지막 삼진까지 어떤 코스를 택했는지 따로 보관했습니다.',
    ['마지막 삼진부터 볼까요?', '좋습니다. 앞선 두 공을 함께 보시면 의도가 더 분명할 겁니다.']],
  rival: ['grok', ({rival, win}) => {
    const name = rival.name || '그 녀석';
    return (rival.won ?? win) ? name + ' 앞에서 네가 할 말은 경기로 다 했네.' :
      '오늘은 한 수 내줬네. ' + name + '한테 노릴 코스 하나만 다시 골라 봐.';
  },
    ['그 녀석과 다시 붙을 때 보자', '그래. 그때는 내 말 듣기 전에 네가 고른 코스부터 봐.']],
  postseason: ['chatjip', '가을야구 원정표가 왔어. 돌아오는 날짜는 아직 비어 있어. 캐리어부터 꺼내 둬.',
    ['이번엔 출발 시간부터 확인하자', '두 번 확인했어. 일찍 와도 같이 기다려 줄게.']],
  allstar: ['gemhwang', '올스타 초청장이야! 이번엔 내 추측 아니고 명단에 진짜 네 이름 적혀 있어.',
    ['초청장은 원본으로 남겨 줘', '오케이! 왕관 그려 넣기 전에 한 장 복사해 둘게.']],
  wbc: ['deepseek', '대표팀에서 연락이 왔어요. 낯선 불펜에서도 하실 수 있게 회복 동작 두 개를 적어 뒀어요.',
    ['원정 가방에 넣어 둘게요', '가방 바깥 주머니가 편해요. 공보다 먼저 손에 닿는 곳이니까요.']],
  slump: ['deepseek', '요 며칠 타석이 길게 느껴지셨죠. 오늘은 영상 대신 발자국만 보고 타석을 돌아보는 건 어떨까요?',
    ['발 위치부터 맞춰 볼게요', '좋아요. 지우기 전에 두 발 사이 거리만 함께 재 봐요.']],
  hot: ['grok', '안타가 계속 나오니까 다들 네 배트만 보더라. 난 안 휘두른 공도 봤어.',
    ['다음에도 내 코스를 기다릴게', '그래. 기록 지키겠다고 네 코스 밖까지 따라가진 마.']],
};

export function syncStoryMessages(c, report = {}) {
  if (!storyActive(c)) return [];
  const state = ensureMessengerState(c), p = c.pro, meta = p.meta;
  const year = report.year ?? p.world.year;
  const added = [];
  const send = (id, heroineId, kind, text, replies) => {
    if (state.sent[id]) return;
    state.sent[id] = true;
    appendMessage(state, heroineId, {storyId: id, from: 'heroine', kind, text, replies, unread: true});
    state.unread[heroineId]++;
    added.push({heroineId, kind, id});
  };
  const beat = (kind, scope = year) => {
    const [heroineId, line, [label, answer]] = milestoneMessages[kind];
    send(kind + '-' + scope, heroineId, kind, typeof line === 'function' ? line(report) : line,
      [{label, answer, effects: {affinity: 1}}]);
  };
  for (const heroineId of HEROINE_ORDER) {
    const seen = meta.arcsSeen?.[heroineId] || 0;
    const chapter = meta.pendingEvents?.find(event => event.arcHeroine === heroineId)?.chapter;
    const gates = [chapter === 1, seen === 1, chapter === 3, chapter === 4, chapter === 5];
    arcs.ARC_MESSAGES[heroineId].forEach(([text, ...choices], i) => {
      if (!gates[i]) return;
      const id = `msg-${heroineId}-${i + 1}`;
      const carry = i ? arcs.ARC_MESSAGES[heroineId][i - 1].slice(1)
        .find((_, index) => meta.storyFlags?.[`msg-${heroineId}-${i}-reply-${index + 1}`])?.[2] : null;
      send(id, heroineId, 'arc', carry ? carry + ' ' + text : text,
        choices.map(([label, answer]) => ({label, answer, effects: {affinity: 1}})));
    });
  }
  if (report.debut || report.id && !report.allStar && !report.wbc && p.gamesPlayed === 1) beat('debut', 'career');
  if ((report.firstSeasonHr ?? report.hr > 0) && !report.allStar && !report.wbc) beat('hr');
  if (report.k >= 10 && !report.allStar && !report.wbc) beat('ten_k');
  if (report.rival) beat('rival');
  if (report.postseason || p.world.post?.seeds?.flat().includes(p.team)) beat('postseason');
  if (meta.allStar?.status === 'invited' && meta.allStar.tournamentYear === year) beat('allstar');
  if (meta.wbc?.status === 'invited' && meta.wbc.tournamentYear === year) beat('wbc');
  const bet = report.bet;
  if (bet && betLines[bet.heroineId]) {
    const kind = bet.won ? 'bet_win' : 'bet_loss';
    const [label, answer] = replyLines[bet.heroineId];
    send(`${kind}-${year}-${bet.heroineId}`, bet.heroineId, kind,
      [bet.desc, bet.summary, betLines[bet.heroineId][bet.won ? 0 : 1]].filter(Boolean).join(' · '),
      [{label: '이번 약속은 기억해 둘게', answer: bet.won ? label : answer, effects: {affinity: 1}}]);
  }
  if (!report.allStar && !report.wbc && (report.pa > 0 || report.slump || report.hot) &&
      (report.id == null || report.id !== state.lastFormMatch)) {
    const form = report.slump ? 'slump' : report.hot ? 'hot' : null;
    if (form && (state.form !== form || state.formYear !== year)) {
      state.formSeq = (state.formSeq || 0) + 1;
      beat(form, year + '-' + (report.id ?? state.formSeq));
    }
    state.form = form;
    state.formYear = year;
    state.lastFormMatch = report.id;
  }
  return added;
}

// Compatibility for callers supplying a played match alongside its report.
export function pushMatchMessages(c, g, report) {
  const match = g?.proMatch ?? {};
  return syncStoryMessages(c, {
    hr: match.hr, k: match.k, pa: match.pa, rival: match.rival, allStar: match.allStar, wbc: match.wbc, ...report,
    id: report.id ?? match.fixture?.id,
    bet: match.bet && c.pro.meta?.matchBet?.history?.find(item => item.id === match.bet.id),
  });
}

export function markThreadRead(c, heroineId) {
  if (!storyActive(c)) return false;
  const state = ensureMessengerState(c), thread = state.threads[heroineId];
  if (!HEROINE_ORDER.includes(heroineId)) return false;
  for (const msg of thread) if (msg.unread) msg.unread = false;
  state.unread[heroineId] = 0;
  return true;
}

export function unreadMessengerCount(c) {
  if (!storyActive(c)) return 0;
  const {unread} = ensureMessengerState(c);
  return HEROINE_ORDER.reduce((total, id) => total + unread[id], 0);
}

export function replyMessenger(c, heroineId, msgId, replyIndex) {
  if (!storyActive(c)) return false;
  if (!HEROINE_ORDER.includes(heroineId) || !Number.isInteger(replyIndex)) return false;
  const state = ensureMessengerState(c), meta = c.pro.meta;
  const message = state.threads[heroineId].find(msg => msg.id === msgId);
  const reply = !message?.answered && message?.replies?.[replyIndex];
  if (!reply) return false;
  message.answered = true;
  if (message.storyId) {
    meta.storyFlags ??= {};
    meta.storyFlags[message.storyId + '-reply-' + (replyIndex + 1)] = true;
  }
  appendMessage(state, heroineId, {from: 'player', text: reply.label});
  appendMessage(state, heroineId, {from: 'heroine', text: reply.answer});
  const {affinity, arm, fans} = reply.effects ?? {};
  if (affinity) {
    meta.affinity ??= {};
    meta.affinity[heroineId] = Math.min(100, (meta.affinity[heroineId] ?? 15) + affinity);
    if (meta.affinity[heroineId] > (meta.affinity[meta.favoriteHeroine] ?? 15)) meta.favoriteHeroine = heroineId;
  }
  if (arm) c.pro.arm = Math.max(0, (c.pro.arm ?? 0) + arm);
  if (fans) meta.fans = (meta.fans ?? 3200) + fans;
  if (message.unread) {
    message.unread = false;
    state.unread[heroineId] = Math.max(0, state.unread[heroineId] - 1);
  }
  return true;
}
