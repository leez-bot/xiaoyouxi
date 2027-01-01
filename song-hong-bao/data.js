// 亲戚池、流派参数和台词。数值依据制作人设计稿 v3 第 4.4～4.7 节。

export const LADDER = [50, 100, 200, 500, 888, 1888];
// 每轮的起手/封顶档位（LADDER 下标）、出招窗口倍率，以及妈妈「看着」「没看」的时长。
// 一轮比一轮严，红包也一轮比一轮厚。
export const ROUND_RULES = [
  { start: 1, max: 3, window: 1, watch: [3.5, 4.5], away: [3.5, 4.5] },
  { start: 2, max: 4, window: 0.86, watch: [4.0, 5.2], away: [2.8, 3.6] },
  { start: 3, max: 5, window: 1, watch: [4.2, 5.5], away: [2.2, 2.8] },
];

export const ROUND_TIME = 22;
export const HEART_DECAY = 7;
export const START_MANNERS = 60;

export const FACTIONS = {
  keqi: {
    name: '客气派', start: 1, hearts: 5, raise: [0.6, 0.3], step: 1,
    window: 1.3, perfect: 0.52, giveup: 1.2, offer: [1.2, 2.0], windup: [0.7, 0.85],
  },
  laodao: {
    name: '唠叨派', start: 1, hearts: 6, raise: [0.4, 0.2], step: 1,
    window: 1.2, perfect: 0.48, giveup: 1.0, offer: [2.0, 2.8], windup: [0.65, 0.8], chatter: true,
  },
  haoshuang: {
    name: '豪爽派', start: 2, hearts: 3, raise: [0.7, 0.4], step: 2,
    window: 1.12, perfect: 0.45, giveup: 0.5, offer: [1.1, 1.7], windup: [0.65, 0.8],
  },
  yanji: {
    name: '演技派', start: 1, hearts: 4, raise: [0.5, 0.25], step: 1,
    window: 1.2, perfect: 0.48, giveup: 0.8, offer: [1.2, 1.9], windup: [0.7, 0.85], fakeThrust: 0.3, fakeRaise: 0.3,
  },
  taiji: {
    name: '太极派', start: 3, hearts: 3, raise: [1, 0.65], step: 1,
    window: 0.82, perfect: 0.33, giveup: 0.7, offer: [1.1, 1.7], windup: [0.65, 0.8], elder: true, sneak: true, double: 0.5,
  },
  hutu: {
    name: '装糊涂派', start: 3, hearts: 3, raise: [0.85, 0.55], step: 1,
    window: 0.92, perfect: 0.37, giveup: 0.7, offer: [1.2, 1.8], windup: [0.65, 0.85], elder: true, cupEar: 0.35, doze: true,
  },
};

// side: father 父方 / mother 母方。anchor 是红包在立绘里的相对位置（手的位置）。
export const RELATIVES = [
  { key: 'dabo', name: '大伯', side: 'father', faction: 'haoshuang', anchor: 0.4 },
  { key: 'bomu', name: '伯母', side: 'father', faction: 'laodao', anchor: 0.41 },
  { key: 'gugu', name: '姑姑', side: 'father', faction: 'keqi', anchor: 0.4 },
  { key: 'gufu', name: '姑父', side: 'father', faction: 'yanji', anchor: 0.4 },
  { key: 'jiujiu', name: '舅舅', side: 'mother', faction: 'yanji', anchor: 0.38 },
  { key: 'jiuma', name: '舅妈', side: 'mother', faction: 'laodao', anchor: 0.39 },
  { key: 'dayi', name: '大姨', side: 'mother', faction: 'keqi', anchor: 0.4 },
  { key: 'yifu', name: '姨父', side: 'mother', faction: 'haoshuang', anchor: 0.39 },
  { key: 'nainai', name: '奶奶', side: 'father', faction: 'taiji', anchor: 0.42, elder: true },
  { key: 'yeye', name: '爷爷', side: 'father', faction: 'hutu', anchor: 0.42, elder: true },
  { key: 'waipo', name: '外婆', side: 'mother', faction: 'taiji', anchor: 0.42, elder: true },
  { key: 'waigong', name: '外公', side: 'mother', faction: 'hutu', anchor: 0.42, elder: true },
];

export const REL_BY_KEY = Object.fromEntries(RELATIVES.map(function (r) { return [r.key, r]; }));

export const LINES = {
  offer: {
    keqi: ['拿着拿着！', '跟我客气啥', '图个吉利嘛', '一点心意'],
    laodao: ['对象找了没？', '工资多少啊？', '今年待几天？', '胖了点哈'],
    haoshuang: ['拿着！别磨叽', '给你就拿着！', '大红包！'],
    yanji: ['嘿嘿，拿着', '看好了啊', '这回真给了'],
    taiji: ['乖，拿着', '{name}的心意', '揣好揣好'],
    hutu: ['拿着拿着', '又长高了', '好孩子'],
  },
  pushed: ['哎呀你这孩子', '跟我还推啥', '你拿着！', '别推别推'],
  whiff: ['推什么推', '还没给呢', '比划啥呢'],
  raise: ['嫌少啊？再加一个！', '再添点！', '那再加点！'],
  fakeRaise: '再加一个……哎呀没带够',
  giveup: ['那……那好吧', '真不要啊？', '行吧行吧'],
  giveupHaoshuang: '不要拉倒！',
  timeout: '开饭啦！',
  decay: '这孩子怎么这么犟',
  take: ['这才对嘛', '拿好了啊', '乖！'],
  forced: '拿着吧你！',
  sneak: '嘿嘿，塞好了',
  misheard: '好好好，拿着',
  doze: '呼……',
  wake: '我刚给多少来着？再加点',
  wakeEarly: '醒了醒了，拿着',
  cupEar: '啊？说啥？',
  phone: '喂？在呢在呢',
  grab: '我开玩笑的！',
  fake: '嘿嘿',
};

export const MOM_LINES = {
  glare: '这孩子！',
  noPush: '推都不推一下',
  pocketOpen: '嘴上说不要，兜张得倒挺大',
  grab: '哎哟丢死人了',
  hurry: '快去拜年',
  watch: '不准收！',
  lookBack: '妈看过来了',
  turnAway: '妈要转头了',
  away: '拿着，别跟你妈讲',
  phone: '妈接电话去了',
  seenCut: '妈看见了，礼数扣了，上交会变多',
  seenOk: '妈看着，推够了，这笔不扣',
  unseen: '妈没看见，这笔不扣礼数',
};

// 结算称号与礼数留存档位一一对应（按取整后的平均礼数）
export const TIERS = [
  { id: 'keep100', title: '推拿大宗师' }, // 90+，全留
  { id: 'keep50', title: '和妈五五开' }, // 80～89，留一半
  { id: 'keep30', title: '虎口夺三成' }, // 70～79，留三成
  { id: 'keep10', title: '喜提劳务费' }, // 50～69，留一成
  { id: 'keep0', title: '过手小财神' }, // 不到 50，全上交
  { id: 'none', title: '演得太真了' }, // 三轮一分没收到
];
