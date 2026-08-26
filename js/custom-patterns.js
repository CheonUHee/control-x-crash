// 직접 만든 패턴은 이 함수가 반환하는 배열에 추가하세요.
// 아래 주석 예시는 docs/custom-levels.md에서 필드별 설명과 함께 볼 수 있습니다.
export function createCustomPatterns({
  pattern,
  terrainFlow,
  polyominoRun,
  equalizer,
  staircaseBreach,
  breachSequence,
}) {
  return [
    /*
    pattern(
      'custom-my-first-level',
      3,
      5,
      polyominoRun({
        at: 0.5,
        interval: 0.38,
        shapes: ['I1', 'I2V', 'I3V', 'PLUS'],
        levels: [1, 2, 2, 3],
        placements: ['ground'],
      }),
      terrainFlow([
        { duration: 1, floorOffset: -36 },
        { duration: 1, floorOffset: 0 },
      ]),
      { unlockScore: 1200, family: 'custom' },
    ),
    */
  ];
}
