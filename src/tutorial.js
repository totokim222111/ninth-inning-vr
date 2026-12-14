export const TUTORIAL_CARDS = {
  bat: {
    title: '첫 타석 가이드',
    bullets: [
      '스트라이크 존에 들어오는 공을 타이밍에 맞춰 치세요.',
      '승부처에서는 타석 즉석 도전을 고를 수 있어요.',
      '집중 존이 100% 차면 VR 보조손 그립을 0.35초 눌러 투구를 느리게 볼 수 있어요.',
    ],
    vrBullets: ['배트를 쥔 손으로 스윙하세요. 버튼은 필요 없어요.',
      '배럴을 공 높이에 맞추고 몸 앞에서 맞히세요.',
      '집중 존 100% · 보조손 그립 0.35초로 투구 감속'],
  },
  pitch: {
    title: '첫 투구 · 포수 사인 가이드',
    bullets: [
      '포수가 요청한 구종을 골라 미트 코스로 던지세요.',
      '정확히 던지면 어깨 체력 소모가 최대 35% 줄고 타자의 정타와 안타를 억제할 수 있어요.',
      '연속 적중하면 배터리 호흡 콤보가 쌓이고 집중 존이 더 빨리 차요.',
    ],
    vrBullets: ['오른쪽 스틱으로 구종을 고르세요.',
      '던지는 손의 검지 트리거를 쥐세요.',
      '미트를 향해 손을 뻗으며 검지를 놓으세요.'],
  },
};

const seenKey = {bat: 'seenTutorialBat', pitch: 'seenTutorialPitch'};

export function tutorialForTurn(settings, role, isCareer) {
  return isCareer && Object.hasOwn(seenKey, role) && !settings[seenKey[role]] ? TUTORIAL_CARDS[role] : null;
}

export function dismissTutorial(settings, role) {
  if (!Object.hasOwn(seenKey, role)) return false;
  settings[seenKey[role]] = true;
  return true;
}

export function resetTutorials(settings) {
  settings.seenTutorialBat = false;
  settings.seenTutorialPitch = false;
}
