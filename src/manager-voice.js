// Real Korean voice playback + Web Audio AnalyserNode RMS lip-sync feed for Rig2D managers & team manager.
import { STORY_VOICED_LINES } from './story-voice-map.js';

const VOICE_ROOT = './assets/audio/voices/';

const HEROINE_VOICE_SLOTS = ['intro', 'greet', 'talk_a', 'talk_b', 'win', 'encourage', 'romance', 'pinup', 'scout',
  'bet', 'bet_win', 'jealous', 'crisis', 'confess', 'ending_win'];
const CATCHBALL_LINES = {
  catch_intro: '확인했어. 가볍게 몸부터 풀자. 내 미트 보고 던져.',
  catch_first: '받았어. 이제 내가 보낼게.',
  catch_good_1: '나이스 캐치. 미트가 먼저 와 있었어.',
  catch_good_2: '받았네. 그 위치 기억해 둬.',
  catch_streak: '세 공 연속이야. 지금 박자면 돼.',
  catch_hard_warn_1: '이번엔 조금 강하게 갈게. 미트 준비해.',
  catch_hard_warn_2: '빠른 공이야. 미트 먼저 내밀어.',
  catch_hard_ok_1: '빠른 공도 받았어. 반응 좋았어.',
  catch_hard_ok_2: '확인했어. 그 속도에도 미트가 안 밀리네.',
  catch_player_hard: '공에 힘이 실렸네. 받았어.',
  catch_player_wild: '공이 벗어났어. 다음엔 미트 쪽으로 줘.',
  catch_miss_1: '조금 늦었어. 다음 공은 끝까지 봐.',
  catch_miss_2: '놓친 건 확인했어. 괜찮아, 다시 줘.',
  catch_halfway: '절반 끝났어. 어깨에 힘 한 번 풀고 가자.',
  catch_finish_great: '기록 확인했어. 오늘 포구 안정적이었어. 수고했어.',
  catch_finish_ok: '오늘 분량 끝났어. 다음에도 여기서 맞춰 보자.'
};
const GEMHWANG_CATCHBALL_LINES = {
  catch_intro: '야호, 드디어 공원 캐치볼이네! 내 미트 잘 보고 멋지게 던져 봐!',
  catch_first: '오, 딱 들어왔어! 이제 내 차례니까 정신 바짝 차리고 받아!',
  catch_good_1: '나이스 캐치! 방금 건 나도 인정해 줄 만한 깔끔한 포구였어!',
  catch_good_2: '오호, 제법인데? 미트가 공보다 먼저 기다리고 있었잖아!',
  catch_streak: '세 번 연속 성공이야! 역시 나랑 호흡이 딱딱 맞는다니까?',
  catch_hard_warn_1: '이번엔 제대로 빠른 공 갈 거야! 쫄지 말고 미트 딱 대고 있어!',
  catch_hard_warn_2: '후후, 강속구 예고편이야! 깜짝 놀라지 말고 끝까지 눈 떼지 마!',
  catch_hard_ok_1: '와아, 내 강속구까지 잡았네? 반응 속도 진짜 장난 아닌데!',
  catch_hard_ok_2: '대박, 그 빠른 공에도 미트가 꿈쩍도 안 하네! 멋있다!',
  catch_player_hard: '우와, 공에 힘 좀 실렸는데? 그래도 내 미트는 못 뚫지!',
  catch_player_wild: '에이, 어디로 던진 거야! 내 얼굴 말고 미트 한가운데로 줘!',
  catch_miss_1: '아이쿠, 방금 건 살짝 늦었어! 다음 공은 내가 예쁘게 줄게!',
  catch_miss_2: '에이, 놓쳤다고 풀이 죽지 마! 바로 다음 공으로 만회하면 되지!',
  catch_halfway: '벌써 절반이나 했네! 어깨 한 번 툭툭 털고 후반전 가 보자!',
  catch_finish_great: '완전 대박! 오늘 포구 실력 최고였어! 다음에도 또 나랑 하자!',
  catch_finish_ok: '오늘 캐치볼 끝! 재밌었지? 다음엔 더 화끈하게 맞춰 보자!'
};
export const VOICE_SLOTS = [...HEROINE_VOICE_SLOTS, ...Object.keys(CATCHBALL_LINES)];
export const MANAGER_SLOTS = ['entry', 'press', 'win'];
// Transcripts from the two MiniMax H3 generation scripts (45 + 30 takes).
export const VOICED_LINES = {
  "chatjip": {
    "intro": "확인했어. 일정과 브랜딩을 맡은 지피짱이야. 필요한 보고만 담담하게 정리해 둘게.",
    "greet": "어, 왔어? 오늘 일정이랑 컨디션 확인했어. 무리하지 말고 바로 준비하면 돼.",
    "talk_a": "지금 봤어. 앞에서 내가 일정 시간을 잘못 적었네. 바로 고쳤어. 이제부터 그렇게 하지 않을게.",
    "talk_b": "반은 맞고 반은 틀려. 상대 투수 배합이 달라진 걸 확인했어. 낮은 공만 골라 내면 충분해.",
    "win": "승리 확인했어. 오늘 타석이랑 마운드 지표 둘 다 좋아. 수고했어, 잠깐 쉬었다 가.",
    "encourage": "방금 결과 확인했어. 누구나 흔들리는 날이 있어. 다음 타석부터 다시 맞추면 돼.",
    "romance": "오늘 경기 끝나고 일정 비워 뒀어. 이유는 따로 없어. 그냥 너랑 조금 더 같이 있고 싶어서.",
    "pinup": "기념 화보 촬영 완료했어. 라커룸 벽에 걸어 둔 걸 확인했어. 자꾸 쳐다보는 것도 지금 봤어.",
    "scout": "관중석 뒤에 다른 구단 스카우트가 앉아 있었어. 신경 쓰지 말고 평소대로 쳐. 조건은 내가 정리할게.",
    "bet": "확인했어. 오늘 경기 승부 약속을 등록해 뒀어. 목표를 달성하면 추가 보너스가 바로 들어와.",
    "bet_win": "약속 달성 확인했어. 내가 예상한 수치보다 조금 더 높네. 수고했어, 보상도 바로 정리할게.",
    "jealous": "지금 봤어. 다른 매니저 일정이 내 시간표랑 겹치네. 뭐, 누구를 먼저 고를지는 네 결정이야.",
    "crisis": "지금 상황 확인했어. 구단 규정대로라면 물러서야 맞아. 근데 이번엔 네 편에 서고 싶어.",
    "confess": "확인했어. 내 모든 일정표 첫 줄엔 이제 네 이름만 적혀 있어. 시즌이 바뀌어도 옆에 있을게.",
    "ending_win": "우승 확정 확인했어. 우리가 같이 써 내려간 기록 중에 오늘이 제일 완벽해. 고마워, 정말로.",
    ...CATCHBALL_LINES
  },
  "gemhwang": {
    "intro": "야호! 마케팅 디렉터 젬짱 등장이야! 네 유니폼 완판시킬 기발한 기획, 벌써 열 개나 짜 뒀거든?",
    "greet": "에이, 이제야 왔어? 기다렸잖아! 오늘도 화끈하게 한 방 날려서 관중석 뒤집어 놓자!",
    "talk_a": "잠깐, 이거랑 저걸 합치면 대박이잖아! 이상하다고? 흥, 그래서 아직 아무도 안 해 봤겠지!",
    "talk_b": "응, 다음 경기 홈런은 무조건 확실해! 어, 근거? 잠깐만, 내가 방금 너무 자연스럽게 지어냈네?",
    "win": "와아, 해냈잖아! 역시 내 안목이 정확했다니까? 오늘 하이라이트 영상은 내가 제일 멋지게 올려 줄게!",
    "encourage": "에이, 한 번 놓쳤다고 기죽지 마! 다음 타석엔 더 크게 쳐 버리면 되잖아. 내가 응원할게!",
    "romance": "어라, 얼굴 빨개졌어? 장난만 치는 줄 알았지? 오늘은 진심이야. 경기 끝나고 나랑 데이트하자!",
    "pinup": "짜잔! 스페셜 화보 완성! 어때, 모델 폼 좀 나지? 제일 잘 보이는 라커룸 정중앙에 걸어 둬!",
    "scout": "야야, 다른 구단 스카우트들이 너만 쳐다보더라? 설마 나 두고 혼자 이적하려는 건 아니지?",
    "bet": "야호, 오늘 경기 나랑 승부 약속 하나 걸자! 멋지게 해내면 팬들 난리 나게 만들어 줄게!",
    "bet_win": "대박, 약속 진짜 지켜 냈잖아! 역시 내 안목이 최고라니까? 오늘은 내가 특별히 상 줄게!",
    "jealous": "어라, 지금 나 두고 다른 애랑 약속 잡으려는 거야? 흥, 나 진짜로 삐지기 전에 이쪽으로 와!",
    "crisis": "에이, 괜찮은 척했는데 사실 좀 무서웠어. 네가 너무 대단해져서 내 장난 따윈 필요 없어질까 봐.",
    "confess": "오늘은 기획도 장난도 아니야! 화려한 조명보다 네가 나만 바라봐 주는 눈빛이 제일 좋아!",
    "ending_win": "우승이다! 해냈어! 세상에서 제일 빛나는 챔피언이랑 나란히 서 있다니, 완전 꿈만 같아!",
    ...GEMHWANG_CATCHBALL_LINES
  },
  "claude": {
    "intro": "반갑습니다. 수석 전력 분석관 클로드짱입니다. 결론부터 말씀드리면, 데이터와 루틴만 지키면 우승은 가능합니다.",
    "greet": "어서 오세요. 오늘 상대 투수의 초구 패턴과 코스를 정리해 두었습니다. 천천히 확인하시죠.",
    "talk_a": "결론부터 말씀드리면 가능합니다. 다만 빠진 조건이 두 가지 있습니다. 선구안과 회복 일정부터 점검하시죠.",
    "talk_b": "나머지 분석표도 곧 정리됩니다. 저장 버튼만 누르고, 잠깐만요, 눈을 조금만 붙이고 올게요.",
    "win": "훌륭한 승리입니다. 준비하신 대로 정확한 타이밍에 결과가 나왔군요. 오늘만큼은 훈계 대신 박수를 드리겠습니다.",
    "encourage": "한 경기 결과로 조급해하실 필요 없습니다. 원인은 이미 표에 정리했으니, 다음 경기에서 차분히 만회하시죠.",
    "romance": "논리로는 설명이 안 됩니다. 다만 확실한 사실이 하나 있죠. 저는 처음부터 늘 당신 편이었습니다.",
    "pinup": "기념 화보가 도착했습니다. 평소와 조금 다른 차림이라 쑥스럽군요. 라커룸에 걸어 두시겠습니까?",
    "scout": "타 구단 스카우트가 비공식 접촉을 요청했습니다. 독소 조항이 없는지 제가 한 줄씩 꼼꼼히 검토하겠습니다.",
    "bet": "오늘 경기에 맞춘 승부 약속을 정리해 두었습니다. 조건을 충족하시면 보너스와 경험치를 챙겨 드리죠.",
    "bet_win": "정확하게 약속을 완수하셨군요. 훌륭한 실행력입니다. 준비해 둔 보상과 분석표를 바로 전달하겠습니다.",
    "jealous": "실례지만 제 브리핑 시간과 다른 분의 일정이 겹치는군요. 우선순위를 분명히 정해 주시겠습니까?",
    "crisis": "결론부터 말씀드리면 제 계산이 틀렸습니다. 확률을 뒤집는 당신 때문에 머리가 조금 어지럽군요.",
    "confess": "데이터로 검증할 수 없는 유일한 변수입니다. 저는 분석관이 아니라 한 사람으로서 당신 곁에 있고 싶습니다.",
    "ending_win": "우승을 진심으로 축하드립니다. 계산을 뛰어넘은 최고의 결과군요. 이제는 안심하고 제 어깨를 빌려 드릴까요?"
  },
  "grok": {
    "intro": "멘탈 코치 그록짱이다. 쫄아서 헛스윙하면 바로 잔소리할 테니 각오해. 잘 치면 확실히 인정해 주지.",
    "greet": "왔냐? 눈빛 보니까 오늘 컨디션 괜찮네. 상대가 누구든 초구부터 기선 제압하고 와.",
    "talk_a": "야, 상대 데이터는 클로드짱한테 물어봐. 걔가 그건 더 잘해. 나는 네가 승부처에 쫄지 않는지 볼게.",
    "talk_b": "그래, 아까 내가 네 스윙 탓한 건 틀렸어. 인정. 대신 다음 타석에선 담장 밖으로 시원하게 넘겨 봐.",
    "win": "오, 제대로 한 방 먹였네! 그래, 그 배짱이지. 오늘 경기만큼은 내 자존심 다 접고 박수 쳐 준다.",
    "encourage": "야, 그깟 삼진 하나로 고개 숙일 거냐? 다음 타석에 복수하면 끝이야. 어깨 펴고 다시 들어가.",
    "romance": "뭐야, 왜 그렇게 빤히 쳐다봐? 흥, 네가 옆에 있으면 이상하게 든든하긴 하더라. 오늘 밤엔 같이 있자.",
    "pinup": "어때, 이 화보 꽤 잘 나오지 않았냐? 라커룸 제일 큰 액자에 걸어 둬. 매일 보고 기합 넣으라고.",
    "scout": "관중석에 다른 팀 스카우트 앉아 있는 거 봤냐? 쫄지 말고 보란 듯이 쳐서 입 딱 벌어지게 만들어.",
    "bet": "야, 오늘 경기 나랑 제대로 한 판 걸어 보자. 이 약속 깨고 돌아오면 내 자존심 걸고 인정해 줄게.",
    "bet_win": "푸핫, 진짜로 해내 버렸네! 그래, 그 배짱이야. 약속대로 화끈하게 챙겨 줄 테니 기대해.",
    "jealous": "뭐야, 지금 내 앞에서 딴 데 눈 돌리는 거냐? 흥, 자신 있으면 내 눈 보고 솔직하게 말해 봐.",
    "crisis": "사실 나도 옛날에 부상으로 꺾인 적이 있어. 그래서 네가 무너지는 꼴은 죽어도 못 보겠더라고.",
    "confess": "허세 부리는 건 이제 그만둘게. 야, 쫄지 말고 내 옆에 서. 끝까지 같이 싸워 줄 사람은 나뿐이잖아.",
    "ending_win": "우승이다! 해냈잖아! 야, 네가 최고라는 걸 전 세계가 다 봤어. 오늘 밤은 나랑 끝까지 달리자!"
  },
  "manager": {
    "entry": "오늘부터 3번 타자야. 투수로도 부를 거고. 첫 시즌에 코칭스태프가 어디부터 봐 주면 좋겠나?",
    "press": "첫 경기를 마치고 원정 기자실에 들어섰다. 첫 경기에서 무엇을 얻었느냐는 질문이 나왔다.",
    "win": "미드서머 클래식 초청장이 왔어. 올스타 명단에 합류할지, 후반기 준비에 집중할지 결정해 줘."
  },
  "deepseek": {
    "intro": "안녕하세요, 컨디셔닝을 맡은 딥시크짱이에요. 어깨가 무거울 땐 언제든 들르세요. 편한 길을 찾아 드릴게요.",
    "greet": "어서 오세요. 오늘도 표정이 아주 좋으시네요. 무리하지 않으시게 따뜻한 수건부터 챙겨 두었어요.",
    "talk_a": "어머, 지피짱 메모는 잠깐 참고만 했어요. 공을 안 던져도 발 디디는 박자만 맞추면 제구가 훨씬 편해져요.",
    "talk_b": "다들 정면으로만 승부하려고 하시네요. 살짝 시선만 돌리면 옆 창문이 이미 열려 있지 않나요?",
    "win": "멋진 승리 축하드려요! 끝까지 침착하게 해내실 줄 알았어요. 오늘은 푹 쉬시면서 기쁨을 누리세요.",
    "encourage": "괜찮아요, 누구나 잠시 숨을 고르는 날이 있는 걸요. 어깨에 힘 빼시고 천천히 다시 시작해 봐요.",
    "romance": "오늘은 기록표도 메모도 다 덮어 두었어요. 이렇게 둘이서 조용히 이야기 나누는 시간이 제일 좋아요.",
    "pinup": "기념 화보가 예쁘게 나왔네요. 라커룸에 걸어 두시면 경기 전에 보실 때마다 제가 응원해 드릴게요.",
    "scout": "타 구단 스카우트가 좋게 보고 있대요. 어디를 선택하시든 몸과 마음이 가장 편안한 조건으로 챙겨 드릴게요.",
    "bet": "오늘 경기 전에 작은 약속 하나 걸어 볼까요? 무리하지 않고 해내시면 제가 정성껏 챙겨 드릴게요.",
    "bet_win": "어머, 정말 멋지게 약속을 지켜 주셨네요! 준비해 둔 보상과 따뜻한 차를 바로 대령할게요.",
    "jealous": "어머, 다른 분과 먼저 약속이 있으셨군요. 괜찮아요, 다만 저도 조금은 욕심을 내 보고 싶어졌네요.",
    "crisis": "이번만큼은 다른 분들 메모를 따르지 않을게요. 당신의 어깨와 마음을 지키는 건 저만의 방식으로 하겠어요.",
    "confess": "누구의 기록에도 없는 저만의 한 줄을 적었어요. 앞으로도 언제나 가장 가까운 곳에서 당신을 지켜 드릴게요.",
    "ending_win": "우승 진심으로 축하드려요! 길었던 시즌을 끝까지 함께 달려 주셔서 제 인생에서 가장 행복한 날이에요."
  }
};
export const VOICED_SCRIPTS = VOICED_LINES;

// Preserve word boundaries, spelling, numbers, and sentence order.
const normalizeText = text => text.normalize('NFC').replace(/[\p{P}]/gu, '').replace(/\s+/gu, ' ').trim();
const STORY_LOOKUP = Object.fromEntries(
  Object.entries(STORY_VOICED_LINES || {}).map(([sp, slots]) => [
    sp,
    new Map(Object.entries(slots || {}).map(([sl, line]) => [normalizeText(line), 'story/' + sp + '_' + sl]))
  ])
);

export function resolveVoiceKeyForText(speakerId, slot, text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const norm = normalizeText(text);
  const scripts = Object.hasOwn(VOICED_LINES, speakerId) && VOICED_LINES[speakerId];
  const line = scripts && Object.hasOwn(scripts, slot) && scripts[slot];
  if (line && norm === normalizeText(line)) return speakerId + '_' + slot;
  const storyMap = Object.hasOwn(STORY_LOOKUP, speakerId) && STORY_LOOKUP[speakerId];
  if (storyMap && storyMap.has(norm)) return storyMap.get(norm);
  return null;
}

export function canPlayVoiceForText(speakerId, slot, text) {
  return !!resolveVoiceKeyForText(speakerId, slot, text);
}
export const isTextVoicedMatch = canPlayVoiceForText;

export const VOICE_MANIFEST = {
  chatjip: VOICE_SLOTS,
  claude: HEROINE_VOICE_SLOTS,
  gemhwang: VOICE_SLOTS,
  grok: HEROINE_VOICE_SLOTS,
  deepseek: HEROINE_VOICE_SLOTS,
  manager: MANAGER_SLOTS
};

function createManagerVoice() {
  let ctx = null;
  let gainNode = null;
  let analyser = null;
  let sampleBuf = null;
  let currentSource = null;
  let activeSpeaker = null;
  let activeKey = null;
  let playing = false;
  let volume = 0.92;
  let playToken = 0;
  let stateListener = null;

  function notifyState(next) {
    if (stateListener) {
      try { stateListener(next); } catch {}
    }
  }

  const MAX_DECODED_BUFFERS = 56;
  const MAX_RAW_BYTES = 96;
  const bufferCache = new Map();
  const rawBytesCache = new Map();
  const pendingRaw = new Map();
  const pendingFetch = new Map();
  const missingClips = new Set();

  function setBounded(map, key, value, limit) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    while (map.size > limit) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function touchLru(map, key) {
    if (!map.has(key)) return undefined;
    const val = map.get(key);
    map.delete(key);
    map.set(key, val);
    return val;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    gainNode = ctx.createGain();
    gainNode.gain.value = volume;
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.52;
    sampleBuf = new Float32Array(analyser.fftSize);
    gainNode.connect(analyser);
    analyser.connect(ctx.destination);
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    return c;
  }

  function setVolume(v) {
    const raw = Number.isFinite(v) ? v : 0.80;
    volume = raw <= 0.005 ? 0 : Math.min(1, raw);
    if (volume === 0) {
      if (gainNode && ctx) {
        try { gainNode.gain.setValueAtTime(0, ctx.currentTime); } catch {}
      }
      stop();
      return;
    }
    if (gainNode && ctx) {
      gainNode.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
    }
  }

  function stop() {
    playToken++;
    if (currentSource) {
      const src = currentSource;
      currentSource = null;
      src.onended = null;
      try { src.stop(); } catch {}
      try { src.disconnect(); } catch {}
    }
    const wasPlaying = playing;
    playing = false;
    activeSpeaker = null;
    activeKey = null;
    if (wasPlaying) notifyState(false);
  }

  async function fetchRaw(key) {
    if (!key || missingClips.has(key)) return null;
    if (rawBytesCache.has(key)) return touchLru(rawBytesCache, key);
    if (pendingRaw.has(key)) return pendingRaw.get(key);
    if (typeof fetch !== 'function') return null;
    const job = (async () => {
      try {
        const res = await fetch(VOICE_ROOT + key + '.ogg');
        if (!res.ok) {
          if (res.status === 404) missingClips.add(key);
          return null;
        }
        const arr = await res.arrayBuffer();
        setBounded(rawBytesCache, key, arr, MAX_RAW_BYTES);
        return arr;
      } catch {
        return null;
      } finally {
        pendingRaw.delete(key);
      }
    })();
    pendingRaw.set(key, job);
    return job;
  }

  async function loadBuffer(key) {
    if (!key || missingClips.has(key)) return null;
    if (bufferCache.has(key)) return touchLru(bufferCache, key);
    if (pendingFetch.has(key)) return pendingFetch.get(key);
    const c = ensureContext();
    if (!c) return null;
    const job = (async () => {
      try {
        const raw = await fetchRaw(key);
        if (!raw) return null;
        const decoded = await c.decodeAudioData(raw.slice(0));
        setBounded(bufferCache, key, decoded, MAX_DECODED_BUFFERS);
        return decoded;
      } catch {
        return null;
      } finally {
        pendingFetch.delete(key);
      }
    })();
    pendingFetch.set(key, job);
    return job;
  }

  function voiceKey(speakerId, slot) {
    const allowed = VOICE_MANIFEST[speakerId];
    return Array.isArray(allowed) && allowed.includes(slot) ? speakerId + '_' + slot : null;
  }

  // Updated to true automatically once Option A records chatjip_catch_*.ogg
  const CATCHBALL_AUDIO_READY = true;

  async function playKey(speakerId, key) {
    if (!key) return false;
    if (!CATCHBALL_AUDIO_READY && key.includes('_catch_')) return false;
    if (volume <= 0.005) {
      stop();
      return false;
    }
    const c = unlock();
    if (!c) return false;
    stop();
    const token = ++playToken;
    const buffer = await loadBuffer(key);
    if (!buffer || token !== playToken) return false;
    if (c.state === 'suspended') {
      try { await c.resume(); } catch {}
    }
    if (token !== playToken || c.state !== 'running') return false;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(gainNode);
    currentSource = src;
    activeSpeaker = speakerId;
    activeKey = key;
    playing = true;
    notifyState(true);
    src.onended = () => {
      if (currentSource === src) {
        currentSource = null;
        playing = false;
        activeSpeaker = null;
        activeKey = null;
        notifyState(false);
      }
      try { src.disconnect(); } catch {}
    };
    try {
      src.start(0);
      return true;
    } catch {
      if (currentSource === src) {
        currentSource = null;
        playing = false;
        activeSpeaker = null;
        activeKey = null;
        notifyState(false);
      }
      return false;
    }
  }

  async function playClip(speakerId, slot) {
    return playKey(speakerId, voiceKey(speakerId, slot));
  }

  async function playForText(speakerId, slot, text) {
    const key = resolveVoiceKeyForText(speakerId, slot, text);
    if (!key) {
      stop();
      return false;
    }
    return playKey(speakerId, key);
  }

  function playMatched(speakerId, slot, text) {
    return text === '' ? playClip(speakerId, slot) : playForText(speakerId, slot, text);
  }

  function preload(speakerId, slot = 'greet') {
    const key = voiceKey(speakerId, slot);
    if (key) void (ensureContext() ? loadBuffer(key) : fetchRaw(key));
  }

  function preloadKeys(keys = [], { decode = true, concurrency = 4 } = {}) {
    const queue = [];
    const seen = new Set();
    for (const k of keys || []) {
      if (!k || seen.has(k) || missingClips.has(k) || bufferCache.has(k)) continue;
      seen.add(k);
      queue.push(k);
    }
    if (!queue.length) return Promise.resolve(0);
    const canDecode = decode && !!ensureContext();
    const workers = Math.max(1, Math.min(concurrency, queue.length));
    let loaded = 0;
    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        const key = queue[cursor++];
        const res = canDecode ? await loadBuffer(key) : await fetchRaw(key);
        if (res) loaded++;
      }
    }
    return Promise.all(Array.from({ length: workers }, worker)).then(() => loaded);
  }

  function preloadSlots(speakerId, slots = [], opts = {}) {
    const keys = [];
    for (const slot of slots || []) {
      const k = voiceKey(speakerId, slot);
      if (k) keys.push(k);
    }
    return preloadKeys(keys, opts);
  }

  const CATCHBALL_PRELOAD_ORDER = [
    'catch_intro', 'catch_first', 'catch_good_1', 'catch_good_2',
    'catch_hard_warn_1', 'catch_hard_warn_2', 'catch_hard_ok_1', 'catch_hard_ok_2',
    'catch_player_hard', 'catch_player_wild', 'catch_miss_1', 'catch_miss_2',
    'catch_streak', 'catch_halfway', 'catch_finish_great', 'catch_finish_ok'
  ];

  function preloadCatchball(partnerId = 'chatjip') {
    return preloadSlots(partnerId, CATCHBALL_PRELOAD_ORDER, { decode: true, concurrency: 4 });
  }

  function preloadStoryEvent(event) {
    if (!event) return Promise.resolve(0);
    const keys = [];
    const steps = Array.isArray(event.steps) ? event.steps : [];
    const startIdx = Math.max(0, Math.min(steps.length, event.sceneProgress?.stepIndex || 0));
    const ordered = [...steps.slice(startIdx), ...steps.slice(0, startIdx)];
    for (const st of ordered) {
      if (!st) continue;
      const k = resolveVoiceKeyForText(st.speakerId, st.voiceSlot, st.text);
      if (k) keys.push(k);
    }
    if (!steps.length && event.speakerId) {
      const slot = voiceSlotForEvent(event);
      const k = resolveVoiceKeyForText(event.speakerId, slot, event.prompt) || voiceKey(event.speakerId, slot);
      if (k) keys.push(k);
    }
    return preloadKeys(keys, { decode: true, concurrency: 4 });
  }

  async function waitUntilReady(speakerId, slot, text = '', timeoutMs = 320) {
    const key = text === '' ? voiceKey(speakerId, slot) : resolveVoiceKeyForText(speakerId, slot, text);
    if (!key || missingClips.has(key)) return false;
    if (bufferCache.has(key)) {
      touchLru(bufferCache, key);
      return true;
    }
    const loader = ensureContext() ? loadBuffer(key) : fetchRaw(key);
    if (timeoutMs <= 0) return false;
    let timer = null;
    try {
      const result = await Promise.race([
        loader.then(Boolean),
        new Promise(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); })
      ]);
      return !!result;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function getCacheStats() {
    return {
      decoded: bufferCache.size,
      prefetched: rawBytesCache.size,
      missing: missingClips.size,
      maxDecoded: MAX_DECODED_BUFFERS
    };
  }

  function getMouthLevel(speakerId = null) {
    if (!playing || !analyser || !sampleBuf) return null;
    if (speakerId && activeSpeaker !== speakerId) return null;
    analyser.getFloatTimeDomainData(sampleBuf);
    let sum = 0;
    for (let i = 0; i < sampleBuf.length; i++) {
      const s = sampleBuf[i];
      sum += s * s;
    }
    const rms = Math.sqrt(sum / sampleBuf.length);
    return Math.min(1, Math.max(0, rms * 4.6));
  }

  function isPlaying(speakerId = null) {
    if (!playing) return false;
    return speakerId ? activeSpeaker === speakerId : true;
  }

  return {
    unlock,
    setVolume,
    getVolume: () => volume,
    isMuted: () => volume <= 0.005,
    stop,
    play: playForText,
    playForText,
    playMatched,
    preload,
    preloadKeys,
    preloadSlots,
    preloadCatchball,
    preloadStoryEvent,
    waitUntilReady,
    getCacheStats,
    getMouthLevel,
    isPlaying,
    voiceKey,
    onStateChange: cb => { stateListener = typeof cb === 'function' ? cb : null; },
    get activeSpeaker() { return activeSpeaker; },
    get activeKey() { return activeKey; }
  };
}

export const managerVoice = createManagerVoice();
export const {playForText, playMatched} = managerVoice;

export function voiceSlotForEvent(event) {
  if (!event) return 'greet';
  if (event.speakerId === 'manager') {
    if (event.id === 'manager-entry') return 'entry';
    if (event.id?.startsWith('allstar-press')) return 'win';
    if (event.kind === 'interview') return 'press';
    return 'win';
  }
  if (event.kind === 'romance' || event.id?.startsWith('romance-')) return 'romance';
  if (event.kind === 'scout' || event.id?.startsWith('scout-')) return 'scout';
  if (event.pinupId) return 'pinup';
  if (event.id?.startsWith('debut-briefing')) return 'greet';
  if (event.id?.startsWith('rival-showdown')) return 'scout';
  if (event.id?.endsWith('-2') && event.id?.startsWith('bond-')) return 'talk_b';
  if (event.id?.endsWith('-1') && event.id?.startsWith('bond-')) return 'talk_a';
  if (event.id?.startsWith('recovery') || event.id?.startsWith('clutch')) return 'encourage';
  if (event.id?.startsWith('merch-campaign')) return 'talk_a';
  if (event.id?.startsWith('scouting')) return 'talk_b';
  return 'talk_a';
}

export function voiceSlotForTalk(res, interactionCount = 1) {
  if (!res) return 'talk_a';
  if (res.mood === 'recovery' || res.mood === 'slump') return 'encourage';
  if (res.mood === 'streak' || res.mood === 'big-game') return 'win';
  return interactionCount % 2 === 0 ? 'talk_b' : 'talk_a';
}
