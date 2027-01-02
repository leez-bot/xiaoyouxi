// 人物语音：预生成的 mp3 放在 audio/voice/<口音>/ 下，气泡出现时按文字找到对应文件播放。
// 亲戚每次出场随机一种口音，同一次出场保持不变；妈妈固定普通话女声。

// 气泡文字 -> 文件名
const REL_VOICE = {
  '拿着拿着！': 'offer_keqi_1',
  '跟我客气啥': 'offer_keqi_2',
  '图个吉利嘛': 'offer_keqi_3',
  '一点心意': 'offer_keqi_4',
  '对象找了没？': 'offer_laodao_1',
  '工资多少啊？': 'offer_laodao_2',
  '今年待几天？': 'offer_laodao_3',
  '胖了点哈': 'offer_laodao_4',
  '拿着！别磨叽': 'offer_haoshuang_1',
  '给你就拿着！': 'offer_haoshuang_2',
  '大红包！': 'offer_haoshuang_3',
  '嘿嘿，拿着': 'offer_yanji_1',
  '看好了啊': 'offer_yanji_2',
  '这回真给了': 'offer_yanji_3',
  '乖，拿着': 'offer_taiji_1',
  '奶奶的心意': 'offer_taiji_nainai',
  '外婆的心意': 'offer_taiji_waipo',
  '揣好揣好': 'offer_taiji_3',
  '拿着拿着': 'offer_hutu_1',
  '又长高了': 'offer_hutu_2',
  '好孩子': 'offer_hutu_3',
  '哎呀你这孩子': 'pushed_1',
  '跟我还推啥': 'pushed_2',
  '你拿着！': 'pushed_3',
  '别推别推': 'pushed_4',
  '推什么推': 'whiff_1',
  '还没给呢': 'whiff_2',
  '比划啥呢': 'whiff_3',
  '嫌少啊？再加一个！': 'raise_1',
  '再添点！': 'raise_2',
  '那再加点！': 'raise_3',
  '再加一个……哎呀没带够': 'fake_raise',
  '那……那好吧': 'giveup_1',
  '真不要啊？': 'giveup_2',
  '行吧行吧': 'giveup_3',
  '不要拉倒！': 'giveup_haoshuang',
  '开饭啦！': 'timeout',
  '这孩子怎么这么犟': 'decay',
  '这才对嘛': 'take_1',
  '拿好了啊': 'take_2',
  '乖！': 'take_3',
  '拿着吧你！': 'forced',
  '嘿嘿，塞好了': 'sneak',
  '好好好，拿着': 'misheard',
  '呼……': 'doze',
  '我刚给多少来着？再加点': 'wake',
  '醒了醒了，拿着': 'wake_early',
  '啊？说啥？': 'cup_ear',
  '喂？在呢在呢': 'phone',
  '我开玩笑的！': 'grab',
  '嘿嘿': 'fake',
  '哎呀跟我客气啥！拿着！': 'tussle_start',
  '推不过我吧～': 'tussle_lose',
  '这孩子劲儿真大！再加点！': 'tussle_win',
};

const MOM_VOICE = {
  '这孩子！': 'glare',
  '推都不推一下': 'no_push',
  '嘴上说不要，兜张得倒挺大': 'pocket_open',
  '哎哟丢死人了': 'grab',
  '快去拜年': 'hurry',
  '不准收！': 'watch',
  '妈看过来了': 'look_back',
  '妈要转头了': 'turn_away',
  '拿着，别跟你妈讲': 'away',
  '妈接电话去了': 'phone',
  '妈看着，推够了，这笔不扣': 'seen_ok',
  '妈没看见，这笔不扣礼数': 'unseen',
  '客气过头了吧': 'result_none',
  '这回你自己留着吧': 'result_keep100',
  '没礼貌，下回不带你来了': 'result_keep0',
  '妈帮你存着': 'result_mid',
};

// 「推得漂亮」是推中时机的提示，不是亲戚说的话，不配音
const FEMALE_REL = { bomu: 1, gugu: 1, jiuma: 1, dayi: 1, nainai: 1, waipo: 1 };
// 东北、陕西只有女声，男亲戚只在粤语和台湾国语两种口音里随机
const ACCENTS = {
  female: ['dongbei', 'shaanxi', 'yue-f', 'tw-f'],
  male: ['yue-m', 'tw-m'],
};

export const VOICE_VOLUME = 1;

export function pickAccent(relKey, rng) {
  const list = ACCENTS[FEMALE_REL[relKey] ? 'female' : 'male'];
  return list[Math.floor((rng || Math.random)() * list.length) % list.length];
}

export function relVoicePath(accent, text) {
  const id = REL_VOICE[text];
  return id && accent ? 'audio/voice/' + accent + '/' + id + '.mp3' : null;
}

export function momVoicePath(text) {
  const id = MOM_VOICE[text];
  return id ? 'audio/voice/mom/' + id + '.mp3' : null;
}

// 结算页妈妈气泡的文字，和 render.js 里的判断保持一致
export function resultMomLine(f) {
  if (!f) return '';
  return f.received === 0 ? '客气过头了吧' : f.keepRate >= 1 ? '这回你自己留着吧' : f.keepRate <= 0 ? '没礼貌，下回不带你来了' : '妈帮你存着';
}

export const VOICE_TABLES = { rel: REL_VOICE, mom: MOM_VOICE, accents: ACCENTS };
