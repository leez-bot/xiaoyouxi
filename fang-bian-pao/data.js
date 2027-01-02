// 点鞭炮解压模拟器 — 鞭炮、场景、物理参数与趣味文案（无 Canvas / 无 DOM 依赖）

export const FIRECRACKERS = [
  {
    id: 'shuai',
    name: '摔炮',
    short: '摔炮',
    badge: 'Lv.1',
    power: 1,
    fuseTime: 0.25,
    color: '#f5b041',
    accent: '#fdebd0',
    desc: '轻轻一啪',
    boomSfx: 'boom_tiny',
    flames: 1,
  },
  {
    id: 'ca',
    name: '擦炮',
    short: '擦炮',
    badge: 'Lv.2',
    power: 2,
    fuseTime: 0.9,
    color: '#52be80',
    accent: '#f7dc6f',
    desc: '经典脆响',
    boomSfx: 'boom_small',
    flames: 2,
  },
  {
    id: 'jinyu',
    name: '小金鱼',
    short: '小金鱼',
    badge: 'Lv.3',
    power: 3.2,
    fuseTime: 1.0,
    color: '#f39c12',
    accent: '#e74c3c',
    desc: '连响三声',
    boomSfx: 'boom_small',
    multiPops: 3,
    flames: 3,
  },
  {
    id: 'ertijiao',
    name: '二踢脚',
    short: '二踢脚',
    badge: 'Lv.4',
    power: 4.8,
    fuseTime: 1.1,
    color: '#e67e22',
    accent: '#f9e79f',
    desc: '两段升空',
    boomSfx: 'boom_mid',
    twoStage: true,
    flames: 4,
  },
  {
    id: 'leiwang',
    name: '雷王',
    short: '雷王',
    badge: 'Lv.5',
    power: 6.5,
    fuseTime: 1.2,
    color: '#e74c3c',
    accent: '#ffd54f',
    desc: '粗管重响',
    boomSfx: 'boom_big',
    flames: 5,
  },
  {
    id: 'yulei',
    name: '大鱼雷',
    short: '大鱼雷',
    badge: 'Lv.6',
    power: 8.2,
    fuseTime: 1.3,
    color: '#c0392b',
    accent: '#ffca28',
    desc: '巨响形变',
    boomSfx: 'boom_big',
    flames: 6,
  },
  {
    id: 'dadihong',
    name: '大地红',
    short: '大地红',
    badge: 'Lv.7',
    power: 9.2,
    fuseTime: 1.1,
    color: '#d92626',
    accent: '#ffe082',
    desc: '万响风暴',
    boomSfx: 'boom_mega',
    multiDuration: 2.0,
    flames: 7,
  },
  {
    id: 'rocket',
    name: '窜天大火箭',
    short: '大火箭',
    badge: 'Lv.8',
    power: 12,
    fuseTime: 1.4,
    color: '#ff5722',
    accent: '#fff176',
    desc: '冲出地球',
    boomSfx: 'boom_mega',
    isRocket: true,
    flames: 8,
  },
];

export const SCENES = [
  {
    id: 'basin',
    name: '扣在铁盆里',
    short: '扣铁盆',
    easterEgg: false,
    groundY: 880,
    spaceCapable: true,
    spaceBanner: '铁盆已进入近地轨道',
  },
  {
    id: 'cabbage',
    name: '插在白菜心里',
    short: '白菜心',
    easterEgg: false,
    groundY: 890,
    spaceCapable: false,
  },
  {
    id: 'water',
    name: '扔进水缸里',
    short: '大水缸',
    easterEgg: false,
    groundY: 900,
    spaceCapable: false,
  },
  {
    id: 'cowdung',
    name: '插到牛粪上',
    short: '牛粪堆',
    easterEgg: false,
    groundY: 890,
    spaceCapable: false,
  },
  {
    id: 'bucket',
    name: '塞进铁桶里',
    short: '铁皮桶',
    easterEgg: false,
    groundY: 885,
    spaceCapable: true,
    spaceBanner: '铁桶已飞出大气层',
  },
  {
    id: 'snow',
    name: '埋进雪人堆里',
    short: '雪人堆',
    easterEgg: false,
    groundY: 890,
    spaceCapable: false,
  },
  {
    id: 'downtown',
    name: '热闹市区',
    short: '热闹市区',
    easterEgg: true,
    groundY: 895,
    spaceCapable: false,
  },
  {
    id: 'manhole',
    name: '村口井盖',
    short: '村口井盖',
    easterEgg: true,
    groundY: 895,
    spaceCapable: true,
    spaceBanner: '井盖已进入近地轨道',
  },
];

export const FIRECRACKER_MAP = Object.fromEntries(FIRECRACKERS.map((f) => [f.id, f]));
export const SCENE_MAP = Object.fromEntries(SCENES.map((s) => [s.id, s]));

export function getAftermathQuip(sceneId, firecracker) {
  const p = firecracker.power;
  if (sceneId === 'downtown') {
    return '禁燃区不许放！全部没收！';
  }
  if (sceneId === 'manhole') {
    return '现实中千万别往井盖扔鞭炮，游戏里过过瘾就行';
  }
  if (sceneId === 'basin') {
    if (firecracker.isRocket) return '铁盆已进入近地轨道';
    if (p <= 2) return '铁盆哆嗦了两下，稳如老狗';
    if (p <= 5) return '哐当！铁盆翻了几个跟头才落稳';
    return '铁盆冲出画面，砸回来直接穿底了！';
  }
  if (sceneId === 'cabbage') {
    if (firecracker.isRocket) return '漫天翡翠菜叶环，地面直接焦坑';
    if (p <= 2) return '菜心熏黑一小块，还能炒着吃';
    if (p <= 5) return '大白菜原地开花，翠绿菜叶漫天飘';
    return '整颗白菜彻底解体，只剩焦黑菜帮子';
  }
  if (sceneId === 'water') {
    if (firecracker.isRocket) return '整缸水瞬间蒸腾，鲤鱼在半空打转！';
    if (p <= 2) return '咕咚一声闷响，冒了一串泡泡';
    if (p <= 5) return '白色水柱冲天，水花全溅到镜头上！';
    return '巨型喷泉把红鲤鱼都炸懵圈了！';
  }
  if (sceneId === 'cowdung') {
    if (firecracker.isRocket) return '方圆十米无人生还，金色蘑菇云升空！';
    if (p <= 2) return '噗嗤一声，崩出几星小泥点';
    if (p <= 5) return '棕色泥花四溅，快擦擦屏幕镜头！';
    return '方圆十米无人生还！';
  }
  if (sceneId === 'bucket') {
    if (firecracker.isRocket) return '铁桶当推进器，直接冲出地球！';
    if (p <= 2) return '铁皮桶叮当乱颤，响声还挺清脆';
    if (p <= 5) return '铁桶翻滚飞天，桶口都摔卷边了';
    return '铁皮桶直接炸成一朵金属铁皮花！';
  }
  if (sceneId === 'snow') {
    if (firecracker.isRocket) return '一炮炸出春暖花开，小花都冒头了！';
    if (p <= 2) return '雪人抖落一身雪粉，依然笑眯眯';
    if (p <= 5) return '雪人脑袋飞上天，咕噜噜滚回来';
    return '漫天暴风雪，雪地直接炸出大坑！';
  }
  return '';
}
