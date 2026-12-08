(() => {
  'use strict';
  const schools = {
    'SCH-01': { id: 'SCH-01', name: '서강고', english: 'SEOGANG', mark: 'S', color: '#ffd043',
      story: '동아리마다 다른 리듬이 모이는 학교. 밝은 노랑 재킷은 서강의 유니폼이다.' },
    'SCH-02': { id: 'SCH-02', name: '태강고', english: 'TAEGANG', mark: 'T', color: '#fa637c',
      story: '실력과 개성을 존중하는 학교. 버건디와 차콜은 태강의 상징이다.' }
  };
  const roster = {
    'CH-01': {
      name: '서지호', english: 'SEO JIHO', school: 'SCH-02', source: 'SRC-174A07665247',
      portrait: 'jiho', appearance: 'dohyeon-glb', style: '균형형', role: '전략가', feature: '짧은 중단과 정확한 확정 반격',
      bio: '한 번 본 패턴은 놓치지 않는 전략가. 작은 빈틈을 정확히 짚어 경기의 흐름을 바꾼다.',
      speed: [2.8, 2.15, 1.23], size: [1, .96],
      colors: { jacket: '#282833', trim: '#7b293e', pants: '#23242f', hair: '#241e22', skin: '#d59c81', shoes: '#697686' },
      look: 'glasses'
    },
    'CH-02': {
      name: '박도현', english: 'PARK DOHYEON', school: 'SCH-01', source: 'SRC-85EC999C91DB',
      portrait: 'dohyeon', appearance: 'dohyeon-glb', style: '잡기형', role: '유도부', feature: '근거리 압박과 전용 잡기',
      bio: '유도부의 든든한 에이스. 가까운 거리에서 상대의 균형을 무너뜨려 승부를 결정한다.',
      speed: [2.68, 2.03, 1.11], size: [1.06, 1.17],
      colors: { jacket: '#161a28', trim: '#b29362', pants: '#24252a', hair: '#30241c', skin: '#cf9c83', shoes: '#d4d2c4' },
      look: 'judo'
    },
    'CH-05': {
      name: '강민준', english: 'KANG MINJUN', school: 'SCH-02', source: 'SRC-EF9B3187FF1E',
      portrait: 'minjun', style: '압박형', role: '인파이터', feature: '빠른 접근과 강한 중단',
      bio: '앞으로 나아갈 때 가장 강한 인파이터. 거침없는 전진과 연속 공격으로 수비를 흔든다.',
      speed: [3.04, 1.98, 1.15], size: [1.03, 1.02],
      colors: { jacket: '#76263e', trim: '#3b3940', pants: '#292831', hair: '#e6ba7a', skin: '#c89172', shoes: '#bcb0aa' },
      look: 'hood'
    },
    'CH-07': {
      name: '강세린', english: 'KANG SERIN', school: 'SCH-01', source: 'SRC-91B12AA04B72',
      portrait: 'serin', style: '카운터형', role: '밴드부', feature: '카운터와 횡이동 추적',
      bio: '무대에서 익힌 박자로 상대의 타이밍을 읽는다. 한 박자 쉬고 들어가는 반격이 특기다.',
      speed: [2.88, 2.25, 1.42], size: [.94, .88],
      colors: { jacket: '#efb82d', trim: '#272631', pants: '#34303b', hair: '#231d2c', skin: '#e0aa91', shoes: '#302d3b' },
      look: 'band'
    }
  };
  // command, name, hit level, startup, active, recovery, damage, guard advantage, range, animation, flags
  const common = [
    ['1','정석 잽','H',10,2,12,8,1,1.20,'jab',{ chain: '2' }],
    ['2','스트레이트','H',12,2,17,11,-4,1.33,'cross',{ counter: true }],
    ['3','앞발 킥','M',16,3,19,13,-7,1.56,'kick'],
    ['4','회전 킥','H',17,3,20,17,-8,1.65,'round',{ track: true }],
    ['df+1','교차 체크','M',13,2,15,13,-5,1.29,'body'],
    ['df+2','역전 체크','M',15,3,26,18,-15,1.35,'lift',{ launcher: true }],
    ['d+3','계산된 발차기','L',18,3,21,11,-12,1.40,'sweep'],
    ['d+4','앉아 스윕','L',21,3,26,14,-17,1.58,'sweep',{ knock: true }],
    ['f+2','전진 체크','M',16,3,22,16,-9,1.60,'cross',{ advance: .37 }],
    ['f+4','라인 커터','M',20,3,22,18,-10,1.76,'round',{ track: true, wall: true }],
    ['b+2','리턴 훅','M',17,2,22,17,-10,1.37,'cross',{ counter: true }],
    ['1+3','왼손 잡기','T',12,2,26,25,0,.96,'grab',{ tech: 1, knock: true }],
    ['2+4','오른손 잡기','T',12,2,26,25,0,.96,'grab',{ tech: 2, knock: true }],
    ['db+3','다운 체크','L',20,2,24,13,-14,1.25,'sweep',{ ground: true }],
    ['WK+3','기상 킥','M',15,2,21,12,-8,1.37,'kick',{ wake: true }],
    ['1+2+3+4','완벽한 수순','M',19,4,31,34,-14,1.82,'drive',{ cost: 100, knock: true, advance: .38, wall: true }]
  ];
  const replacements = {
    'CH-02': [
      ['1','짧은 견제','H',10,2,12,8,1,1.18,'jab',{ chain: '2' }],
      ['df+1','자세 압박','M',14,2,16,15,-6,1.34,'body'],
      ['d+4','균형 흔들기','L',20,3,22,12,-14,1.53,'sweep'],
      ['f+1+3','매트 투척','T',15,3,28,30,0,1.23,'grab',{ tech: 1, knock: true, advance: .16 }],
      ['1+2+3+4','리그 결승 투척','T',18,3,34,40,0,1.38,'grab',{ cost: 100, tech: 1, knock: true, advance: .24 }]
    ],
    'CH-05': [
      ['1','선제 잽','H',10,2,13,9,1,1.21,'jab',{ chain: '2' }],
      ['df+2','강한 돌파','M',16,3,29,22,-17,1.43,'lift',{ launcher: true }],
      ['d+3','짧은 스윕','L',18,3,23,12,-14,1.43,'sweep'],
      ['f+2','돌진 타격','M',15,3,21,17,-8,1.66,'cross',{ advance: .52 }],
      ['1+2+3+4','리듬 브레이크','M',18,3,32,36,-15,1.84,'drive',{ cost: 100, knock: true, advance: .60, wall: true }]
    ],
    'CH-07': [
      ['1','박자 잽','H',10,2,12,8,1,1.15,'jab',{ chain: '2' }],
      ['b+2','궤도 분석','M',15,3,19,16,-7,1.46,'cross',{ counter: true, counterStun: 12 }],
      ['d+3','발밑 체크','L',19,3,21,11,-12,1.47,'sweep'],
      ['f+4','측면 추적','M',20,4,22,19,-10,1.83,'round',{ track: true, wall: true }],
      ['1+2+3+4','패턴 리드','M',17,3,30,30,-13,1.76,'drive',
        { cost: 100, knock: true, advance: .30, counter: true, counterStun: 14, track: true }]
    ]
  };
  for (const [id, character] of Object.entries(roster)) {
    const commands = new Map(common.map(move => [move[0], move]));
    for (const move of replacements[id] || []) commands.set(move[0], move);
    character.id = id;
    character.health = 180;
    character.rig = 'RIG-SR-02';
    character.model = id + '-MODEL-PHOTO';
    character.prefab = id + '-FIGHTER';
    character.moves = Object.fromEntries([...commands.values()].map((data, index) => {
      const [command, name, level, startup, active, recovery, damage, guard, range, animation, flags] = data;
      return [command, {
        id: 'MV-' + id.replace('-', '') + '-' + String(index + 1).padStart(3, '0'),
        command, name, level, startup, active, recovery, damage, guard, range, animation,
        hitstun: level === 'H' ? 18 : level === 'L' ? 21 : 25,
        hitstop: damage >= 18 ? 7 : 4, ...flags
      }];
    }));
  }
  const stages = {
    'ST-01': { id: 'ST-01', name: '서강 체육관', english: 'SEOGANG GYM', school: 'SCH-01',
      subtitle: '오후의 채광 · 실내 코트', color: '#ffd043', music: [55,65.41,73.42,49] },
    'ST-02': { id: 'ST-02', name: '태강 옥상 코트', english: 'TAEGANG ROOFTOP', school: 'SCH-02',
      subtitle: '해 질 녘 · 도심 옥상', color: '#fa637c', music: [49,58.27,65.41,43.65] }
  };
  const keys = [
    { id: 'left', label: '왼쪽', codes: ['ArrowLeft', 'KeyJ'], pad: 14 },
    { id: 'right', label: '오른쪽', codes: ['ArrowRight', 'KeyL'], pad: 15 },
    { id: 'up', label: '위 / 횡이동', codes: ['ArrowUp', 'KeyI'], pad: 12 },
    { id: 'down', label: '아래 / 앉기', codes: ['ArrowDown', 'KeyK'], pad: 13 },
    { id: 'one', label: '1 · 왼손', codes: ['KeyA', 'KeyH'], pad: 2 },
    { id: 'two', label: '2 · 오른손', codes: ['KeyS', 'KeyU'], pad: 3 },
    { id: 'three', label: '3 · 왼발', codes: ['KeyZ', 'KeyN'], pad: 0 },
    { id: 'four', label: '4 · 오른발', codes: ['KeyX', 'KeyM'], pad: 1 },
    { id: 'assist', label: 'DRIVE 보조', codes: ['Space', 'KeyO'], pad: 5 },
    { id: 'pause', label: '일시 정지', codes: ['Escape', 'Enter'], pad: 9 }
  ];
  const rules = { health: 180, frames: 60, time: 60, wins: 3, limit: 6, buffer: 5, dashWindow: 12, chordWindow: 2,
    comboScaling: [1,.7,.5,.35], gains: { hit: 8, hurt: 6, guard: 3 }, throwWindow: 18, wakeInvul: 6 };
  const data = { schools, roster, stages, keys, rules, version: '0.3.0' };
  if (typeof module === 'object') module.exports = data;
  else globalThis.SchoolData = data;
})();
