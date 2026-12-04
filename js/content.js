// 게임 내용표: 동물·농장 꾸미기·출석 보상·상점
export const ANIMALS = [
  null,
  { name: '삐약이', kind: '병아리', say: '막 태어난 아기 병아리예요. 삐약삐약!' },
  { name: '깡총이', kind: '토끼', say: '귀가 쫑긋, 깡총깡총 잘 뛰어요.' },
  { name: '야옹이', kind: '고양이', say: '햇볕 아래 낮잠을 제일 좋아해요.' },
  { name: '멍멍이', kind: '강아지', say: '꼬리를 흔들며 반겨 주는 친구예요.' },
  { name: '여우비', kind: '여우', say: '꼬리가 복슬복슬한 꾀돌이 여우예요.' },
  { name: '뒤뚱이', kind: '펭귄', say: '뒤뚱뒤뚱 걸어도 수영은 1등!' },
  { name: '대나무', kind: '판다', say: '대나무를 하루 종일 냠냠 먹어요.' },
  { name: '어흥이', kind: '사자', say: '갈기가 멋진 숲속의 대장이에요.' },
  { name: '뿌우', kind: '코끼리', say: '코로 물을 뿌리며 놀아요.' },
  { name: '무지개', kind: '유니콘', say: '무지개 갈기를 가진 꿈의 친구예요.' },
  { name: '불꽃새', kind: '불사조', say: '반짝이는 불꽃 날개로 하늘을 날아요.' },
  { name: '용용이', kind: '아기 용', say: '모든 동물 중 가장 귀한 아기 용! 둘을 합치면 별빛이 터져요.' },
];

export const OB_NAMES = { bush: '덤불', shell: '나무 상자', ice: '얼음', cloud: '구름', boss: '대장' };
export const OB_IMG = { bush: 'bush', shell: 'crate', ice: 'ice', cloud: 'cloud' };
export const BOSS_IMG = ['boss0', 'boss1', 'boss2', 'boss3'];
export const BOSS_NAMES = ['가시덤불 대장', '문어 대장', '눈사람 대장', '천둥구름 대장'];

// 농장 꾸미기: 값, 농장 위 자리(%)
export const DECOS = [
  { id: 'flowers', name: '꽃밭', price: 40, x: 12, y: 78 },
  { id: 'fence', name: '울타리', price: 50, x: 50, y: 92 },
  { id: 'sunflower', name: '해바라기', price: 60, x: 88, y: 70 },
  { id: 'hay', name: '건초 더미', price: 80, x: 30, y: 60 },
  { id: 'mushroom', name: '큰 버섯', price: 100, x: 72, y: 84 },
  { id: 'picnic', name: '소풍 돗자리', price: 120, x: 52, y: 70 },
  { id: 'pond', name: '연못', price: 150, x: 22, y: 90 },
  { id: 'tree', name: '사과나무', price: 180, x: 85, y: 48 },
  { id: 'scarecrow', name: '허수아비', price: 200, x: 62, y: 52 },
  { id: 'well', name: '우물', price: 230, x: 12, y: 54 },
  { id: 'windmill', name: '풍차', price: 280, x: 38, y: 40 },
  { id: 'barn', name: '빨간 헛간', price: 350, x: 70, y: 36 },
];

export const ITEMS = {
  shuffle: { name: '섞기', img: 'shuffle', price: 30, say: '동물 자리를 섞어요' },
  undo: { name: '되돌리기', img: 'undo', price: 40, say: '방금 합친 것을 되돌려요' },
  hammer: { name: '망치', img: 'hammer', price: 50, say: '동물이나 방해물 하나를 콩!' },
};

// 7일 출석 (빠져도 순서 유지)
export const ATTEND = [
  { coins: 20 },
  { item: 'shuffle', n: 1 },
  { coins: 30 },
  { item: 'hammer', n: 1 },
  { coins: 40 },
  { item: 'undo', n: 2 },
  { coins: 100, item: 'hammer', n: 2 },
];

export const DAILY_COINS = 60;
export const FACES = [1, 2, 3, 4, 5, 6, 7, 8];
