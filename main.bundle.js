'use strict';
globalThis.__SC_EXT_VERSION__ = "0.0.5"; // mod v0.0.5 大改：融合引擎（低图刷钻+绑定钻升级并行）/求购单直卖/打金补大怪/调度夜里优化/防封抖动休息，浏览器内点更新从 nuiqyng/suncrown-helper-mod 拉取
// === formulas.js ===
/**
 * Suncrown (烈日王城) 精确游戏数值公式与常量表
 * 严格提取自线上前端 JS Bundle，供纯函数决策器、运行时与单元测试共用。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.__SC_FORMULAS__ = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WORLD_BOUND = 58;
  const CAMP_R = 8.3;
  const WALL_R = 9.0;
  const MAP_R = 7.2;
  const GATE_HALF_ANGLE = 0.2;
  const HERO_RADIUS = 0.5;
  const WALL_COLLISION_THICKNESS = 0.45 + HERO_RADIUS; // 0.95
  const HERO_BASE_SPEED = 8.64;

  const DAY_LEN = 90;
  const NIGHT_LEN = 65;
  const DUSK_WARN = 18;

  const MAX_SHELTER_LV = 150; // di.length (30) * 5
  const MAX_BUILDING_LV = 50; // barracks / mine / store
  const MAX_WEAPON_IDX = 73; // 74 weapons: 0..73
  const MAX_PASS_TIER = 30;
  // 源码 ni/ri 确认的远程武器索引（sling/bow/crossbow/staff，range 11~16m，可隔墙守城+无伤风筝）
  const RANGED_WEAPON_INDICES = new Set([2, 5, 9, 11, 13, 15, 17, 18, 21, 24, 26, 28, 31, 32, 34, 37, 40, 43, 46, 47, 52, 54, 56, 59, 62, 64, 68, 70]);
  // 打金停级最优远程武器锁点：Lv.18 停 #17 反曲弓(15m多箭) / #18 雷霆法杖(14m闪电链)，绝不退化到近战 #19 巨斧；若已到 Lv.20+ 拿 #21 连弩(16m·0.385s·gather5) 后永久锁定
  const GOLDFARM_RANGED_LOCK_INDICES = new Set([17, 18, 21, 24, 26, 28, 31, 32, 34]);

  function isRangedWeaponIdx(wIdx) {
    return RANGED_WEAPON_INDICES.has(Math.floor(Number(wIdx) || 0));
  }

  const CHAPTERS = [
    { idx: 0, key: 'desert', unlock: 0, zh: '沙漠', en: 'Desert', mul: 1.0, boss: 'giant', questGate: -1 },
    { idx: 1, key: 'grass', unlock: 6, zh: '草地', en: 'Grassland', mul: 1.5, boss: 'pharaoh', questGate: 22 },
    { idx: 2, key: 'gobi', unlock: 13, zh: '戈壁', en: 'Gobi', mul: 2.2, boss: 'pharaoh', questGate: 44 },
    { idx: 3, key: 'city', unlock: 21, zh: '城池', en: 'City', mul: 3.2, boss: 'titan', questGate: 69 },
    { idx: 4, key: 'snow', unlock: 36, zh: '雪原', en: 'Snowfield', mul: 4.4, boss: 'colossus', questGate: 103 },
    { idx: 5, key: 'salt', unlock: 42, zh: '盐湖', en: 'Salt lake', mul: 5.8, boss: 'sphinx', questGate: -1 },
    { idx: 6, key: 'volcano', unlock: 50, zh: '火山', en: 'Volcano', mul: 7.4, boss: 'behemoth', questGate: -1 },
    { idx: 7, key: 'canyon', unlock: 58, zh: '峡谷', en: 'Canyon', mul: 9.2, boss: 'overlord', questGate: -1 },
    { idx: 8, key: 'swamp', unlock: 67, zh: '沼泽', en: 'Swamp', mul: 11.2, boss: 'colossus', questGate: -1 },
    { idx: 9, key: 'coast', unlock: 76, zh: '海岸', en: 'Coast', mul: 13.4, boss: 'sphinx', questGate: -1 },
    { idx: 10, key: 'jungle', unlock: 86, zh: '雨林', en: 'Jungle', mul: 15.8, boss: 'behemoth', questGate: -1 },
    { idx: 11, key: 'moon', unlock: 96, zh: '月漠', en: 'Moon dunes', mul: 18.4, boss: 'overlord', questGate: -1 },
    { idx: 12, key: 'glacier', unlock: 107, zh: '冰川', en: 'Glacier', mul: 21.2, boss: 'colossus', questGate: -1 },
    { idx: 13, key: 'ruins', unlock: 118, zh: '遗迹', en: 'Ruins', mul: 24.2, boss: 'sphinx', questGate: -1 },
    { idx: 14, key: 'sky', unlock: 130, zh: '神殿', en: 'Sky temple', mul: 27.4, boss: 'behemoth', questGate: -1 },
    { idx: 15, key: 'throne', unlock: 141, zh: '王座', en: 'Throne', mul: 30.8, boss: 'overlord', questGate: -1 }
  ];

  // 老家外观与箭塔解锁阶梯 di（style = Math.floor((lv-1)/5), lv 1..10 无箭塔, lv 11+ 解锁箭塔）
  const SHELTER_TOWER_BASES = [
    { key: 'fence', towers: 0, tower: null },
    { key: 'stone', towers: 0, tower: null },
    { key: 'fort', towers: 1, tower: 'arrow' },
    { key: 'citadel', towers: 2, tower: 'fire' },
    { key: 'palace', towers: 3, tower: 'fire' },
    { key: 'golden', towers: 4, tower: 'spark' },
    { key: 'temple', towers: 6, tower: 'sun' }
  ];

  const RESOURCE_RADII = {
    tree: 0.85,
    palm: 0.5,
    rock: 1.15,
    gold: 1.0,
    gem: 1.0,
    crate: 0.75,
    chest: 0.8
  };

  const NODE_SPAWN_CFG = {
    tree: { n: 44, hp: 3, respawn: 75, far: 10.2 },
    palm: { n: 10, hp: 2, respawn: 110, far: 10.2 },
    rock: { n: 40, hp: 4, respawn: 85, far: 10.2 },
    gold: { n: 14, hp: 6, respawn: 120, far: 18 },
    gem: { n: 7, hp: 10, respawn: 200, far: 30 },
    crate: { n: 12, hp: 2, respawn: 100, far: 12 },
    chest: { n: 2, hp: 8, respawn: 900, far: 36 }
  };

  const CARAVAN_ROB_STEAL_RATIO = 0.4; // 被截只抢40%，保底留60%
  const CARAVAN_MIN_HOME_LV = 12;
  const CARAVAN_DAILY_MAX = 2;

  // 全部 16 种圣物（与游戏源码 _i 严格一致；coreFarm 标记核心发育/采集/生存圣物）
  const RELICS = [
    { key: 'amulet', zh: '法老护符', side: 'hero', rar: 3, coreFarm: true },
    { key: 'lionheart', zh: '狮心', side: 'hero', rar: 3, coreFarm: true },
    { key: 'feather', zh: '风之羽', side: 'hero', rar: 3, coreFarm: true },
    { key: 'boots', zh: '沙行靴', side: 'hero', rar: 2, coreFarm: true },
    { key: 'fang', zh: '吸血獠牙', side: 'hero', rar: 4, coreFarm: true },
    { key: 'scarab', zh: '圣甲虫甲', side: 'hero', rar: 3, coreFarm: false },
    { key: 'waterskin', zh: '骆驼水囊', side: 'hero', rar: 2, coreFarm: false },
    { key: 'magnet', zh: '磁石', side: 'hero', rar: 2, coreFarm: true },
    { key: 'lucky', zh: '幸运金币', side: 'hero', rar: 3, coreFarm: false },
    { key: 'crit', zh: '鹰眼', side: 'hero', rar: 4, coreFarm: true },
    { key: 'brick', zh: '金砖', side: 'camp', rar: 3, coreFarm: true },
    { key: 'sunstone', zh: '太阳石', side: 'camp', rar: 3, coreFarm: false },
    { key: 'warhorn', zh: '战号', side: 'camp', rar: 3, coreFarm: false },
    { key: 'thorns', zh: '荆棘墙', side: 'camp', rar: 3, coreFarm: false },
    { key: 'spring', zh: '绿洲泉', side: 'camp', rar: 4, coreFarm: true },
    { key: 'lantern', zh: '守夜灯', side: 'camp', rar: 2, coreFarm: false }
  ];
  const RELIC_MAP = Object.fromEntries(RELICS.map((r) => [r.key, r]));

  // 交易市场常量（与游戏源码 sc/cc/lc 严格一致）
  const MARKET_CFG = {
    FEE_BPS: 1200, // 12% 手续费
    BEM_STEP: 1e6, // 0.01 BEM 最小步长
    BEM_UNIT: 1e8, // 1 BEM = 1e8 内部单位
    USDT_UNIT: 100, // 1 USDT = 100 美分
    BOUNDS: {
      USDT: { min: 10, max: 1e6 }, // 0.10 ~ 10000.00 USDT
      BEM: { min: 1e6, max: 1e14 } // 0.01 ~ 1,000,000.00 BEM
    },
    MAX_ACTIVE_LISTINGS: 30,
    MAX_GEM_PER_LISTING: 1e6,
    MIN_SELL_HOME_LV: 18 // 游戏源码 sell_lv 硬门槛：老家必须 >= 18 级才能挂卖单
  };

  const GACHA_PACKS = { 5: 325, 10: 525, 20: 850 };

  const UNITS = {
    worker: { key: 'worker', unlock: 1, cost: { gold: 15 }, role: 'worker', zh: '采矿工' },
    archer: { key: 'archer', unlock: 2, cost: { gold: 32 }, role: 'ranged', zh: '弩手' },
    sword: { key: 'sword', unlock: 3, cost: { gold: 20 }, role: 'melee', zh: '弯刀兵' },
    shield: { key: 'shield', unlock: 4, cost: { gold: 45 }, role: 'tank', zh: '盾卫' },
    assassin: { key: 'assassin', unlock: 5, cost: { gold: 60 }, role: 'fast', zh: '刺客' },
    mage: { key: 'mage', unlock: 7, cost: { gold: 90, gem: 1 }, role: 'mage', zh: '火法师' },
    axe: { key: 'axe', unlock: 9, cost: { gold: 140, gem: 2 }, role: 'cleave', zh: '斧王' },
    e_general: { key: 'e_general', unlock: 999, cost: { gold: 0 }, role: 'tank', elite: 3, zh: '沙暴将军' },
    e_flamesage: { key: 'e_flamesage', unlock: 999, cost: { gold: 0 }, role: 'mage', elite: 3, zh: '烈焰术士' },
    e_lion: { key: 'e_lion', unlock: 999, cost: { gold: 0 }, role: 'cleave', elite: 3, zh: '狮王' },
    e_frost: { key: 'e_frost', unlock: 999, cost: { gold: 0 }, role: 'mage', elite: 4, zh: '冰霜女巫' },
    e_paladin: { key: 'e_paladin', unlock: 999, cost: { gold: 0 }, role: 'tank', elite: 4, zh: '黄金圣骑' },
    e_storm: { key: 'e_storm', unlock: 999, cost: { gold: 0 }, role: 'ranged', elite: 5, zh: '风暴游侠' },
    e_titan: { key: 'e_titan', unlock: 999, cost: { gold: 0 }, role: 'cleave', elite: 5, zh: '沙海巨人' },
    e_sun: { key: 'e_sun', unlock: 999, cost: { gold: 0 }, role: 'mage', elite: 5, zh: '太阳神使' }
  };

  // 老家木头基准表 mi (0..35)
  const SHELTER_WOOD_TABLE = [
    0, 12, 16, 22, 30, 40, 55, 110, 180, 260, 350, 450, 570,
    900, 1120, 1380, 1660, 1980, 2340, 2740, 3200, 3800, 4400, 5000,
    5700, 6450, 7250, 8100, 9000, 10000, 11100, 12300, 13600, 15000, 16500, 18200
  ];

  function shelterWoodBase(lv) {
    if (lv <= 35) return SHELTER_WOOD_TABLE[Math.max(0, lv | 0)];
    return Math.round((SHELTER_WOOD_TABLE[35] * Math.pow(1.028, lv - 35)) / 10) * 10;
  }

  function shelterTowerInfo(lv) {
    if (!lv || lv <= 0) return { style: 0, sub: 0, towers: 0, tower: null };
    const e = Math.min(MAX_SHELTER_LV, Math.floor(lv));
    const style = Math.floor((e - 1) / 5);
    const sub = (e - 1) % 5;
    if (style < SHELTER_TOWER_BASES.length) {
      const def = SHELTER_TOWER_BASES[style];
      const towers = def.towers ? def.towers + (sub >= 3 && def.towers < 12 ? 1 : 0) : 0;
      return { style, sub, towers, tower: def.tower };
    }
    const baseTowers = Math.min(12, 6 + Math.floor((style - 5) / 2));
    const towers = baseTowers + (sub >= 3 && baseTowers < 12 ? 1 : 0);
    return { style, sub, towers, tower: 'sun' };
  }

  function shelterInfo(lv) {
    if (!lv || lv <= 0) return { lv: 0, hp: 0, cost: {}, towers: 0, tower: null };
    const e = Math.min(MAX_SHELTER_LV, Math.floor(lv));
    const i = shelterWoodBase(e);
    const cost = { wood: i };
    if (e >= 4) cost.stone = Math.round(i * 0.85);
    if (e >= 9) cost.gold = Math.round(i * 0.45);
    if (e >= 14) cost.gem = e <= 35 ? Math.ceil(i / 100) : 182 + 6 * (e - 35);
    const hp = Math.round(160 + 140 * Math.pow(e - 1, 1.3));
    const tInfo = shelterTowerInfo(e);
    return { lv: e, hp, cost, towers: tInfo.towers, tower: tInfo.tower };
  }

  function shelterUpgradeCost(nextLv) {
    return shelterInfo(nextLv).cost;
  }

  function scaleAfter10(baseFn, lv) {
    if (lv <= 10) return baseFn(lv);
    const base10 = baseFn(10);
    const cur = baseFn(lv);
    const out = {};
    for (const k of Object.keys(base10)) {
      out[k] = k === 'gem' ? cur.gem : Math.round(base10[k] * Math.pow(1.12, lv - 10));
    }
    if (cur.gem && !out.gem) out.gem = cur.gem;
    return out;
  }

  function barracksBaseCost(lv) {
    const c = {
      wood: Math.round(25 * Math.pow(1.7, lv - 1)),
      stone: Math.round(20 * Math.pow(1.7, lv - 1)),
      gold: Math.round(15 * Math.pow(1.7, lv - 1))
    };
    if (lv >= 4) c.gem = 2 * (lv - 3);
    return c;
  }

  function barracksCost(lv) {
    return scaleAfter10(barracksBaseCost, lv);
  }

  function barracksHomeReq(lv) {
    if (lv <= 1) return 0;
    if (lv === 2) return 2;
    if (lv === 3) return 4;
    return (lv - 1) * 3;
  }

  function storeBaseCost(lv) {
    const c = {
      wood: Math.round(30 * Math.pow(1.65, lv - 1)),
      stone: Math.round(20 * Math.pow(1.65, lv - 1))
    };
    if (lv >= 3) c.gold = Math.round(20 * Math.pow(1.5, lv - 3));
    if (lv >= 6) c.gem = lv - 4;
    return c;
  }

  function storeCost(lv) {
    return scaleAfter10(storeBaseCost, lv);
  }

  function mineBaseCost(lv) {
    const c = {
      wood: Math.round(25 * Math.pow(1.65, lv - 1)),
      stone: Math.round(25 * Math.pow(1.65, lv - 1))
    };
    if (lv >= 3) c.gold = Math.round(15 * Math.pow(1.55, lv - 3));
    if (lv >= 6) c.gem = lv - 4;
    return c;
  }

  function mineCost(lv) {
    return scaleAfter10(mineBaseCost, lv);
  }

  function storeHomeReq(lv) {
    return Math.max(0, (lv - 1) * 3);
  }

  function mineHomeReq(lv) {
    return Math.max(0, (lv - 1) * 3);
  }

  function weaponHomeReq(wIdx) {
    return wIdx <= 35 ? Math.max(0, wIdx - 1) : 35 + (wIdx - 35) * 3;
  }

  function weaponBaseCost(wIdx) {
    const c = { gold: Math.round(8 * Math.pow(1.25, wIdx - 1)) };
    if (wIdx >= 8) c.gem = Math.max(1, Math.floor((wIdx - 4) * 1.5));
    if (wIdx >= 20) c.stone = Math.round(60 * Math.pow(1.16, wIdx - 20));
    return c;
  }

  function weaponCost(wIdx) {
    if (wIdx <= 0) return {};
    if (wIdx <= 35) return weaponBaseCost(wIdx);
    const t = weaponBaseCost(35);
    const n = wIdx - 35;
    return {
      gold: Math.round(t.gold * Math.pow(1.06, n)),
      gem: t.gem + 2 * n,
      stone: Math.round(t.stone * Math.pow(1.06, n))
    };
  }

  function recruitLevel(barracksLv) {
    if (barracksLv <= 0) return 0;
    if (barracksLv <= 10) return 1 + Math.round(((barracksLv - 1) * 29) / 9);
    return Math.min(60, 30 + Math.round((barracksLv - 10) * 0.75));
  }

  function unitPowerFactor(lv) {
    return lv <= 30 ? Math.pow(1.18, lv - 1) : Math.pow(1.18, 29) * Math.pow(1.04, lv - 30);
  }

  function unitHireCost(unitKey, lv) {
    const u = UNITS[unitKey];
    if (!u || !u.cost) return null;
    const cost = { gold: Math.round((u.cost.gold || 0) * Math.pow(unitPowerFactor(lv), 0.55)) };
    const gem = (u.cost.gem || 0) + (lv >= 11 ? Math.floor(lv / 5) : 0);
    if (gem > 0) cost.gem = gem;
    return cost;
  }

  function squadCap(barracksLv, vipLv = 0) {
    if (!barracksLv) return 0;
    const base = barracksLv <= 10 ? 3 + barracksLv * 3 : 33 + Math.floor((barracksLv - 10) / 2);
    const vipBonus = 3 * Math.floor(Math.max(0, Math.min(8, Math.floor(+vipLv || 0))) / 2);
    return base + vipBonus;
  }

  function eliteCap(barracksLv, vipLv = 0) {
    const b = Math.max(0, Math.min(MAX_BUILDING_LV, Math.floor(+barracksLv || 0)));
    const v = Math.max(0, Math.floor(+vipLv || 0));
    return 3 + Math.floor(b / 10) + (v >= 6 ? 2 : v >= 3 ? 1 : 0);
  }

  function mineGoldPerMin(mineLv) {
    if (!mineLv) return 0;
    return Math.round(mineLv <= 10 ? mineLv * Math.pow(1.12, mineLv - 1) : 28 * Math.pow(1.08, mineLv - 10));
  }

  function storeProtect(storeLv, vipLv = 0) {
    if (!storeLv) return 0;
    const vipMul = 1 + 0.05 * Math.max(0, +vipLv || 0);
    const base = storeLv <= 10 ? Math.pow(1.6, storeLv - 1) : Math.pow(1.6, 9) * Math.pow(1.1, storeLv - 10);
    return Math.round(120 * base * vipMul);
  }

  function nftDailyYield(netlistSize, nftLv, shelterLv) {
    const mult = Math.max(1, Math.min(4, (+netlistSize || 0) / 100));
    const lvFactor = Math.pow(1.05, Math.max(1, Math.min(29, nftLv | 0)) - 15);
    const r = mult * lvFactor;
    const homeBase = Math.max(300, Math.round((shelterWoodBase(Math.max(1, Math.min(MAX_SHELTER_LV, shelterLv | 0))) * 0.2) / 50) * 50) * 0.5 * r;
    return {
      gem: Math.round(10 * r),
      wood: Math.round(homeBase),
      stone: Math.round(homeBase),
      gold: Math.round(homeBase)
    };
  }

  function canTravelChapter(targetCh, { shelterLv = 0, questMain = 0, currentCh = 0 } = {}) {
    if (targetCh < 0 || targetCh >= CHAPTERS.length) return false;
    const ch = CHAPTERS[targetCh];
    if (shelterLv < ch.unlock) return false;
    if (ch.questGate >= 0 && questMain < ch.questGate && currentCh < targetCh) return false;
    return true;
  }

  function getUnlockedChapters(ctx) {
    return CHAPTERS.filter((c) => canTravelChapter(c.idx, ctx));
  }

  /**
   * 计算下一张尚未解锁的地图及其精确前置条件（避免已达老家等级却仍提示“Lv.6 解锁草地”）
   */
  function getNextChapterUnlockInfo({ shelterLv = 0, questMain = 0, currentCh = 0, cleared = [] } = {}) {
    const lv = Math.max(0, Math.floor(+shelterLv || 0));
    const qm = Math.max(0, Math.floor(+questMain || 0));
    const cur = Math.max(0, Math.floor(+currentCh || 0));
    const next = CHAPTERS.find((c) => !canTravelChapter(c.idx, { shelterLv: lv, questMain: qm, currentCh: cur }));
    if (!next) return null;
    const needLv = Math.max(0, next.unlock - lv);
    const needQuest = next.questGate >= 0 && cur < next.idx && qm < next.questGate ? next.questGate : -1;
    const parts = [];
    if (needLv > 0) parts.push(`老家 Lv.${next.unlock}`);
    if (needQuest >= 0) {
      const prevCh = Math.max(0, next.idx - 1);
      const prevCleared = Array.isArray(cleared) ? Math.max(0, Math.floor(+cleared[prevCh] || 0)) : 0;
      const postHint = prevCleared < 6 ? `·据点 ${prevCleared}/6` : '';
      parts.push(`主线 #${needQuest + 1}(当前 #${qm + 1}${postHint})`);
    }
    return {
      chapter: next,
      needLv,
      needQuest,
      summary: `解锁【${next.zh} ×${next.mul}】需 ${parts.join(' + ')}`
    };
  }

  /**
   * 推荐打大怪等级：老家推荐基础等级 + 可配偏移量（无下限，仅至少为 1 级怪）
   * 参考官方文案：Math.min(10, Math.floor(shelterLv / 4) + 1)
   */
  function getBossRecommendedLv(shelterLv, offset = 0) {
    const base = Math.min(10, Math.floor(Math.max(0, +shelterLv || 0) / 4) + 1);
    return Math.max(1, base + Math.round(+offset || 0));
  }

  function canAfford(inv, cost) {
    if (!inv || !cost) return false;
    for (const [k, v] of Object.entries(cost)) {
      if ((Number(inv[k]) || 0) < v) return false;
    }
    return true;
  }

  function outpostInfo(ch, clearedCount = 0) {
    const t = Math.max(0, Math.floor(+ch || 0)) * 6 + Math.max(0, Math.floor(+clearedCount || 0)) + 1;
    const capTier = 24;
    const n = Math.min(28, 4 + t);
    const hpMul = t <= capTier ? 1.6 * Math.pow(1.24, t) : 1.6 * Math.pow(1.24, capTier) * Math.pow(1.045, t - capTier);
    const dmgMul = t <= capTier ? Math.pow(1.09, t) : Math.pow(1.09, capTier) * Math.pow(1.02, t - capTier);
    const power = Math.round(n * 30 * hpMul * 0.6 + n * 8 * dmgMul * 12);
    return { t, n, hpMul, dmgMul, leader: t >= 3, power };
  }

  // 主线任务完全表（与线上 ba[0..102] + ya() 顺序及 goal 一一对应）
  const qHome = (n) => ({ id: `home${n}`, goal: { k: 'home', n } });
  const qForge = (n) => ({ id: `forge${n}`, goal: { k: 'weapon', n } });
  const qPost = (ch, n) => ({
    id: `${ch < 4 ? ['', 'g', 'b', 'c'][ch] : `p${ch}_`}post${n}`,
    goal: ch ? { k: 'posts', ch, n } : { k: 'posts', n }
  });
  const qBar = (n) => ({ id: `barracks${n}`, goal: { k: 'barracks', n } });
  const qMine = (n) => ({ id: `mine${n}`, goal: { k: 'mine', n } });
  const qStore = (n) => ({ id: `store${n}`, goal: { k: 'store', n } });
  const qBoss = (n) => ({ id: `boss${n}`, goal: { k: 'boss', n }, world: 'boss' });
  const qAttack = (n) => ({ id: `attack${n}`, goal: { k: 'attack', n }, world: 'attack' });
  const qNboss = (n) => ({ id: `nboss${n}`, goal: { k: 'bossKills', n } });
  const qRelic = (n) => ({ id: `relic${n}`, goal: { k: 'relics', n } });
  const qMap = (n) => ({ id: `map${n}`, goal: { k: 'map', n } });

  function buildLateQuests() {
    const out = [];
    for (let ch = 4; ch < CHAPTERS.length; ch++) {
      const n = Math.max(36, CHAPTERS[ch].unlock);
      const r = ch + 1 < CHAPTERS.length ? CHAPTERS[ch + 1].unlock - 1 : MAX_SHELTER_LV;
      const span = r - n + 1;
      const a = ch - 3;
      out.push(qMap(ch), qPost(ch, 1));
      for (let o = n; o <= r; o++) {
        out.push(qHome(o));
        for (let w = 36; w <= MAX_WEAPON_IDX; w++) {
          if (weaponHomeReq(w) === o) out.push(qForge(w));
        }
        for (let b = 11; b <= MAX_BUILDING_LV; b++) {
          if (barracksHomeReq(b) === o) out.push(qBar(b));
        }
        for (let s = 12; s <= MAX_BUILDING_LV; s += 2) {
          if (storeHomeReq(s) === o) out.push(qMine(s), qStore(s));
        }
        if (o === n + Math.floor(span / 3)) out.push(qPost(ch, 3), qAttack(10 + a * 5));
        if (o === n + Math.floor((span * 2) / 3)) {
          out.push(qPost(ch, 6), qNboss(40 + a * 15), qRelic(26 + a * 2), qBoss(30 + a * 10));
        }
      }
    }
    return out;
  }

  const MAIN_QUESTS = [
    { id: 'gather', goal: { k: 'gathered', n: 5 } },
    { id: 'wall1', goal: { k: 'home', n: 1 } },
    { id: 'forge1', goal: { k: 'weapon', n: 1 } },
    { id: 'night1', goal: { k: 'survived', n: 1 } },
    { id: 'home2', goal: { k: 'home', n: 2 } },
    { id: 'barracks1', goal: { k: 'barracks', n: 1 } },
    { id: 'miner2', goal: { k: 'unit', t: 'worker', n: 2 } },
    { id: 'barracks2', goal: { k: 'barracks', n: 2 } },
    { id: 'archer3', goal: { k: 'unit', t: 'archer', n: 3 } },
    { id: 'post1', goal: { k: 'posts', n: 1 } },
    qHome(3),
    qMine(1),
    { id: 'night3', goal: { k: 'survived', n: 3 } },
    { id: 'home4', goal: { k: 'home', n: 4 } },
    qBar(3),
    { id: 'post3', goal: { k: 'posts', n: 3 } },
    qStore(1),
    { id: 'forge5', goal: { k: 'weapon', n: 5 } },
    qHome(5),
    qNboss(1),
    { id: 'home6', goal: { k: 'home', n: 6 } },
    { id: 'post6', goal: { k: 'posts', n: 6 } },
    { id: 'leave', goal: { k: 'map', n: 1 } },
    { id: 'wopen', goal: { k: 'city', n: 1 } },
    { id: 'wboss', goal: { k: 'boss', n: 1 }, world: 'boss' },
    qHome(7),
    qPost(1, 1),
    { id: 'wally', goal: { k: 'ally', n: 1 }, world: 'ally' },
    qForge(8),
    qHome(8),
    qPost(1, 3),
    qMine(3),
    qBoss(3),
    qHome(9),
    qBar(4),
    qStore(3),
    qHome(10),
    qRelic(3),
    qPost(1, 6),
    qForge(11),
    qHome(11),
    qNboss(5),
    qHome(12),
    qHome(13),
    { id: 'gobi', goal: { k: 'map', n: 2 } },
    qPost(2, 1),
    qStore(4),
    { id: 'attack1', goal: { k: 'attack', n: 1 }, world: 'attack' },
    qHome(14),
    qForge(14),
    qPost(2, 3),
    qMine(5),
    qBoss(5),
    qHome(15),
    qBar(6),
    qRelic(8),
    qHome(16),
    qPost(2, 6),
    qAttack(3),
    qHome(17),
    qStore(6),
    qNboss(15),
    qHome(18),
    qForge(18),
    qBar(7),
    qHome(19),
    qBoss(10),
    qHome(20),
    qHome(21),
    { id: 'city', goal: { k: 'map', n: 3 } },
    qPost(3, 1),
    { id: 'king1', goal: { k: 'king', n: 1 }, world: 'king' },
    qHome(22),
    qBar(8),
    qPost(3, 3),
    qMine(8),
    qHome(23),
    qForge(23),
    qHome(24),
    qBar(9),
    qPost(3, 6),
    qHome(25),
    qAttack(10),
    qRelic(15),
    qHome(26),
    qStore(8),
    qHome(27),
    qBar(10),
    qForge(28),
    qHome(28),
    qNboss(40),
    qHome(29),
    qHome(30),
    qMine(10),
    qHome(31),
    qBoss(30),
    qHome(32),
    qForge(32),
    qHome(33),
    qRelic(25),
    qHome(34),
    qHome(35),
    qForge(35),
    ...buildLateQuests()
  ];

  const DAILY_QUESTS = [
    { id: 'd_night', goal: { k: 'survived', n: 1 } },
    { id: 'd_gather', goal: { k: 'gathered', n: 30 } },
    { id: 'd_kill', goal: { k: 'kills', n: 60 } },
    { id: 'd_boss', goal: { k: 'boss', n: 1 }, world: true }
  ];

  function toNum(v) {
    const n = +v;
    return Number.isFinite(n) ? n : 0;
  }

  function evaluateQuestMetric(kind, questState = {}, facts = {}, dailyCh = 0) {
    switch (kind) {
      case 'kills':
        return toNum(questState.vk ?? questState.kills);
      case 'city':
      case 'ally':
      case 'boss':
      case 'rally':
      case 'attack':
      case 'king':
        return toNum(facts[kind]);
      case 'posts':
        return Array.isArray(questState.cleared) ? toNum(questState.cleared[dailyCh]) : 0;
      default:
        return evaluateQuestGoal({ k: kind, n: Infinity }, questState, facts).cur;
    }
  }

  function evaluateQuestGoal(goal, questState = {}, facts = {}) {
    if (!goal) return { cur: 0, need: 0, done: false };
    let a = 0;
    switch (goal.k) {
      case 'gathered':
        a = toNum(questState.vg ?? questState.gathered);
        break;
      case 'home':
        a = toNum(questState.shelter?.lv);
        break;
      case 'weapon':
        a = toNum(questState.hero?.w);
        break;
      case 'survived':
        a = toNum(questState.survived);
        break;
      case 'barracks':
        a = toNum(questState.barracks);
        break;
      case 'mine':
        a = toNum(questState.mine);
        break;
      case 'store':
        a = toNum(questState.store);
        break;
      case 'squad':
        a = Array.isArray(questState.squad) ? questState.squad.length : 0;
        break;
      case 'unit':
        a = Array.isArray(questState.squad) ? questState.squad.filter((u) => u && u.t === goal.t).length : 0;
        break;
      case 'posts':
        if (goal.ch == null) {
          a = Array.isArray(questState.cleared) ? questState.cleared.reduce((s, x) => s + toNum(x), 0) : 0;
        } else {
          a = toNum(questState.cleared?.[goal.ch]);
        }
        break;
      case 'kills':
        a = toNum(questState.vk ?? questState.kills);
        break;
      case 'city':
      case 'ally':
      case 'boss':
      case 'rally':
      case 'attack':
      case 'king':
        a = toNum(facts[goal.k]);
        break;
      case 'map':
        a = toNum(questState.ch);
        break;
      case 'bossKills':
        a = toNum(questState.bossKills);
        break;
      case 'relics':
        a = Object.values(questState.relics || {}).reduce((s, x) => s + toNum(x), 0);
        break;
      default:
        a = 0;
    }
    const need = goal.n === Infinity ? Infinity : toNum(goal.n);
    return { cur: Math.min(a, need), need, done: a >= need };
  }

  function getActiveMainQuest(questMain = 0) {
    const idx = Math.max(0, Math.floor(+questMain || 0));
    return MAIN_QUESTS[idx] || null;
  }

  function getClaimableMainQuest(questState = {}, facts = {}) {
    const idx = Math.max(0, Math.floor(+questState?.quest?.main || 0));
    const q = MAIN_QUESTS[idx];
    if (!q) return null;
    const progress = evaluateQuestGoal(q.goal, questState, facts);
    if (!progress.done) return null;
    return { id: q.id, quest: q, index: idx, progress };
  }

  function getClaimableDailyQuests(questState = {}, facts = {}, leftVillage = false, todayUtc = new Date().toISOString().slice(0, 10)) {
    const daily = questState?.quest?.daily;
    if (!daily || (daily.date && daily.date !== todayUtc)) return [];
    const doneIds = Array.isArray(daily.done) ? daily.done : [];
    const base = daily.base || {};
    const out = [];
    for (const q of DAILY_QUESTS) {
      if (q.world && !leftVillage) continue;
      if (doneIds.includes(q.id)) continue;
      const curVal = Math.max(0, evaluateQuestMetric(q.goal.k, questState, facts) - toNum(base[q.goal.k]));
      if (curVal >= q.goal.n) {
        out.push({ id: q.id, quest: q, cur: Math.min(curVal, q.goal.n), need: q.goal.n });
      }
    }
    return out;
  }

  /**
   * 按老家等级与箭塔解锁阶梯划分成长阶段（用于智能阶段预设与面板引导）
   */
  const STAGES = [
    {
      id: 'village',
      minLv: 0,
      maxLv: 5,
      title: '阶段一 · 新手村按任务速升期',
      goal: '无箭塔稳守黑夜：紧跟主线任务领奖、招2矿工+3弩手、攒木石冲 Lv.6 出村'
    },
    {
      id: 'transition',
      minLv: 6,
      maxLv: 10,
      title: '阶段二 · 石墙冲箭塔期 (关无视黑夜)',
      goal: '无箭塔前严禁夜晚外出！白天高产图扫荡+派矿工，黑夜回营协防速冲 Lv.11 出箭塔'
    },
    {
      id: 'merchant',
      minLv: 11,
      maxLv: 20,
      title: '阶段三 · 箭塔解锁 · 双图通宵 + 商队起飞期',
      goal: '已激活箭塔！无缝切图通宵：先扫全图钻石矿+金宝箱再回近圈边采边守 + 每日2趟商队'
    },
    {
      id: 'endgame',
      minLv: 21,
      maxLv: 150,
      title: '阶段四 · 高阶城池全自动期',
      goal: '多座高阶塔护城：日夜双图先扫钻箱再近圈协防 + 商队 + 世界大怪 + 全自动领奖'
    }
  ];

  function getGrowthStage(shelterLv = 0) {
    const lv = Math.max(0, Math.floor(Number(shelterLv) || 0));
    return STAGES.find((s) => lv >= s.minLv && lv <= s.maxLv) || STAGES[STAGES.length - 1];
  }

  function caravanTravelMs(dist) {
    const clamped = Math.max(480, Math.min(1500, (Number(dist) || 0) * 6));
    return Math.round(clamped * 1000);
  }

  function caravanReward(homeLv, dist) {
    const lv = Math.max(1, Math.min(MAX_SHELTER_LV, Math.floor(+homeLv || 1)));
    const mult = 1 + (Number(dist) || 0) / 80;
    const base = shelterWoodBase(lv);
    return {
      gold: Math.round((base * 0.15 * mult) / 10) * 10,
      gem: Math.round(4 * mult)
    };
  }

  return {
    WORLD_BOUND,
    CAMP_R,
    WALL_R,
    MAP_R,
    GATE_HALF_ANGLE,
    HERO_RADIUS,
    WALL_COLLISION_THICKNESS,
    HERO_BASE_SPEED,
    DAY_LEN,
    NIGHT_LEN,
    DUSK_WARN,
    MAX_SHELTER_LV,
    MAX_BUILDING_LV,
    MAX_WEAPON_IDX,
    MAX_PASS_TIER,
    RANGED_WEAPON_INDICES,
    GOLDFARM_RANGED_LOCK_INDICES,
    isRangedWeaponIdx,
    CHAPTERS,
    SHELTER_TOWER_BASES,
    STAGES,
    MAIN_QUESTS,
    DAILY_QUESTS,
    RESOURCE_RADII,
    NODE_SPAWN_CFG,
    CARAVAN_ROB_STEAL_RATIO,
    CARAVAN_MIN_HOME_LV,
    CARAVAN_DAILY_MAX,
    RELICS,
    RELIC_MAP,
    MARKET_CFG,
    GACHA_PACKS,
    UNITS,
    shelterWoodBase,
    shelterTowerInfo,
    shelterInfo,
    shelterUpgradeCost,
    barracksCost,
    barracksHomeReq,
    storeCost,
    storeHomeReq,
    mineCost,
    mineHomeReq,
    weaponCost,
    weaponHomeReq,
    recruitLevel,
    unitPowerFactor,
    unitHireCost,
    squadCap,
    eliteCap,
    mineGoldPerMin,
    storeProtect,
    nftDailyYield,
    outpostInfo,
    evaluateQuestMetric,
    evaluateQuestGoal,
    getActiveMainQuest,
    getClaimableMainQuest,
    getClaimableDailyQuests,
    canTravelChapter,
    getUnlockedChapters,
    getNextChapterUnlockInfo,
    getBossRecommendedLv,
    getGrowthStage,
    canAfford,
    caravanTravelMs,
    caravanReward
  };
});


// === nav.js ===
/**
 * Suncrown (烈日王城) 轻量级 2D 网格 A* 寻路与视线拉直 (String-Pulling) 引擎
 * 零外部依赖，单次寻路 < 0.5ms；统一把石墙/南门通道、树石障碍、未清据点警戒圈纳入全局代价图，
 * 从数学根源消灭「石墙+松树夹角发抖」「据点边界抽搐」「门洞 8.3m 反复横跳」等局部最优死角。
 */
(function (root, factory) {
  const F =
    typeof module === 'object' && module.exports
      ? require('./formulas')
      : root.__SC_FORMULAS__;
  const api = factory(F);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.__SC_NAV__ = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (F) {
  'use strict';

  const CELL = 2.0; // 2m 网格精度 -> 59x59 = 3481 格，兼顾极速 (<0.5ms) 与窄口穿行精度
  const HALF_BOUND = F.WORLD_BOUND; // 58
  const GRID_N = Math.floor((HALF_BOUND * 2) / CELL) + 1; // 59 (索引 0..58 对应 -58..+58)
  const TOTAL_CELLS = GRID_N * GRID_N;

  // 8 邻域方向 (dx, dz, cost)
  const DIRS = [
    [1, 0, 1.0],
    [-1, 0, 1.0],
    [0, 1, 1.0],
    [0, -1, 1.0],
    [1, 1, 1.4142],
    [1, -1, 1.4142],
    [-1, 1, 1.4142],
    [-1, -1, 1.4142]
  ];

  // 预分配 TypedArray 缓冲，避免 20Hz 运行产生 GC 抖动
  const gScore = new Float32Array(TOTAL_CELLS);
  const fScore = new Float32Array(TOTAL_CELLS);
  const parentArr = new Int32Array(TOTAL_CELLS);
  const closedMark = new Uint32Array(TOTAL_CELLS);
  const openMark = new Uint32Array(TOTAL_CELLS);
  let searchSeq = 1;

  function worldToCell(v) {
    const idx = Math.round((v + HALF_BOUND) / CELL);
    return idx < 0 ? 0 : idx >= GRID_N ? GRID_N - 1 : idx;
  }

  function cellToWorld(i) {
    return i * CELL - HALF_BOUND;
  }

  function isWallBlocked(x, z, wallsUp) {
    if (!wallsUp) return false;
    const r = Math.hypot(x, z);
    // 围墙物理阻挡带为 WALL_R ± 0.95 (8.05..9.95)，留 0.1m 精确格点封口，不虚胖封死南门外通道
    if (r < F.WALL_R - 1.05 || r > F.WALL_R + 1.05) return false;
    // 正南门 (+Z, |x| <= 1.6 且 z > 0) 保持完全通畅
    if (z > 0 && Math.abs(x) <= 1.6) return false;
    return true;
  }

  /**
   * 构建当前地图静态/动态代价网格：
   *  - 0: 不可通行（石墙、树石障碍、未清据点 21.5m 硬警戒圈）
   *  - 1.0: 正常畅通
   *  - >1.0: 软代价区（据点 21.5~24.5m 缓冲环 / 紧贴外墙 10.5~11.6m 缓冲带，引导路径丝滑外绕）
   */
  function buildCostGrid({
    wallsUp = true,
    nodes = [],
    ignoreNodeId = null,
    unclearedPosts = [],
    postHardRadius = 21.5,
    postSoftRadius = 24.5
  } = {}) {
    const cost = new Float32Array(TOTAL_CELLS);
    cost.fill(1.0);

    // 1. 围墙硬阻挡 + 外墙贴边微惩罚（鼓励路径离开石墙 >= 1.8m，8 方向按键绝不擦墙）
    if (wallsUp) {
      for (let gz = 0; gz < GRID_N; gz++) {
        const wz = cellToWorld(gz);
        if (Math.abs(wz) > 13.5) continue;
        for (let gx = 0; gx < GRID_N; gx++) {
          const wx = cellToWorld(gx);
          if (Math.abs(wx) > 13.5) continue;
          const idx = gz * GRID_N + gx;
          if (isWallBlocked(wx, wz, true)) {
            cost[idx] = 0;
          } else {
            const r = Math.hypot(wx, wz);
            if (r > F.WALL_R + 1.2 && r < F.WALL_R + 2.8 && !(wz > 0 && Math.abs(wx) < 1.8)) {
              cost[idx] = 2.6;
            }
          }
        }
      }
    }

    // 2. 资源树石障碍（忽略目标自身；半径含英雄半径 0.5 + 安全余量 0.45）
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n || !n.alive || n.id === ignoreNodeId) continue;
      const nr = (n.r || F.RESOURCE_RADII[n.kind] || 0.85) + F.HERO_RADIUS + 0.4;
      const minGx = Math.max(0, worldToCell(n.x - nr - CELL * 0.5));
      const maxGx = Math.min(GRID_N - 1, worldToCell(n.x + nr + CELL * 0.5));
      const minGz = Math.max(0, worldToCell(n.z - nr - CELL * 0.5));
      const maxGz = Math.min(GRID_N - 1, worldToCell(n.z + nr + CELL * 0.5));
      const nr2 = nr * nr;
      for (let gz = minGz; gz <= maxGz; gz++) {
        const dz = cellToWorld(gz) - n.z;
        for (let gx = minGx; gx <= maxGx; gx++) {
          const dx = cellToWorld(gx) - n.x;
          if (dx * dx + dz * dz <= nr2) {
            cost[gz * GRID_N + gx] = 0;
          }
        }
      }
    }

    // 3. 未清据点警戒圈（游戏源码 20m 唤醒）：用超高代价 (60x) 而非硬 0，既保证任何可达目标 100% 绕开 >24m，
    //    又确保即使主角正站在距据点 16m 的门外也不会被“封死成不可达”，而是立刻走最短路线撤出红圈！
    if (unclearedPosts.length) {
      const hR2 = postHardRadius * postHardRadius;
      const sR2 = postSoftRadius * postSoftRadius;
      for (let i = 0; i < unclearedPosts.length; i++) {
        const p = unclearedPosts[i];
        if (!p) continue;
        const minGx = Math.max(0, worldToCell(p.x - postSoftRadius - CELL));
        const maxGx = Math.min(GRID_N - 1, worldToCell(p.x + postSoftRadius + CELL));
        const minGz = Math.max(0, worldToCell(p.z - postSoftRadius - CELL));
        const maxGz = Math.min(GRID_N - 1, worldToCell(p.z + postSoftRadius + CELL));
        for (let gz = minGz; gz <= maxGz; gz++) {
          const wz = cellToWorld(gz);
          const dz = wz - p.z;
          for (let gx = minGx; gx <= maxGx; gx++) {
            const wx = cellToWorld(gx);
            // 绝不封死老家营地内部及南门出入口
            if (Math.hypot(wx, wz) < F.WALL_R + 2.2) continue;
            const dx = wx - p.x;
            const d2 = dx * dx + dz * dz;
            const idx = gz * GRID_N + gx;
            if (cost[idx] === 0) continue;
            if (d2 <= hR2) {
              cost[idx] = Math.max(cost[idx], 60.0);
            } else if (d2 <= sR2) {
              const t = 1 - (Math.sqrt(d2) - postHardRadius) / Math.max(0.5, postSoftRadius - postHardRadius);
              cost[idx] = Math.max(cost[idx], 1 + t * 10.0);
            }
          }
        }
      }
    }

    return cost;
  }

  // 采样线段是否完全畅通（用于视线拉直 String-Pulling，把锯齿网格变成超丝滑直线路点）
  function isSegmentClear(ax, az, bx, bz, costGrid) {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.85));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const gx = worldToCell(x);
      const gz = worldToCell(z);
      const c = costGrid[gz * GRID_N + gx];
      if (c === 0 || c >= 3.2) return false;
    }
    return true;
  }

  function findNearestWalkable(gx, gz, costGrid, maxR = 4) {
    if (costGrid[gz * GRID_N + gx] > 0) return gz * GRID_N + gx;
    for (let rad = 1; rad <= maxR; rad++) {
      let bestIdx = -1;
      let bestCost = Infinity;
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) !== rad && Math.abs(dz) !== rad) continue;
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx < 0 || nx >= GRID_N || nz < 0 || nz >= GRID_N) continue;
          const idx = nz * GRID_N + nx;
          if (costGrid[idx] > 0 && costGrid[idx] < bestCost) {
            bestCost = costGrid[idx];
            bestIdx = idx;
          }
        }
      }
      if (bestIdx >= 0) return bestIdx;
    }
    return gz * GRID_N + gx;
  }

  /**
   * 轻量二叉最小堆，保证 3481 格 A* 在 0.3~0.5ms 内完成
   */
  function pushHeap(heap, nodeIdx) {
    heap.push(nodeIdx);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fScore[heap[p]] <= fScore[heap[i]]) break;
      const tmp = heap[p];
      heap[p] = heap[i];
      heap[i] = tmp;
      i = p;
    }
  }

  function popHeap(heap) {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const n = heap.length;
      while (true) {
        let l = (i << 1) + 1;
        let r = l + 1;
        let smallest = i;
        if (l < n && fScore[heap[l]] < fScore[heap[smallest]]) smallest = l;
        if (r < n && fScore[heap[r]] < fScore[heap[smallest]]) smallest = r;
        if (smallest === i) break;
        const tmp = heap[i];
        heap[i] = heap[smallest];
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }

  /**
   * 计算从 start 到 goal 的全局平滑路径（数组 [{x, z}, ...]）：
   *  - 返回 { reachable: true, waypoints: [...], totalDist } 或 { reachable: false, waypoints: [] }
   */
  function findSmoothPath(start, goal, opts = {}) {
    if (!start || !goal) return { reachable: false, waypoints: [], totalDist: Infinity };
    const costGrid = opts.costGrid || buildCostGrid(opts);

    const sx0 = worldToCell(start.x);
    const sz0 = worldToCell(start.z);
    const gx0 = worldToCell(goal.x);
    const gz0 = worldToCell(goal.z);

    // 若直连完全畅通且不在墙内/墙外跨墙，直接一步直达（最快、最顺滑）
    const startIn = Math.hypot(start.x, start.z) < F.CAMP_R;
    const goalIn = Math.hypot(goal.x, goal.z) < F.CAMP_R;
    if ((!opts.wallsUp || startIn === goalIn) && isSegmentClear(start.x, start.z, goal.x, goal.z, costGrid)) {
      return {
        reachable: true,
        waypoints: [{ x: goal.x, z: goal.z }],
        totalDist: Math.hypot(goal.x - start.x, goal.z - start.z)
      };
    }

    const startIdx = findNearestWalkable(sx0, sz0, costGrid, 5);
    const goalIdx = findNearestWalkable(gx0, gz0, costGrid, 3);
    if (costGrid[goalIdx] === 0) {
      return { reachable: false, waypoints: [], totalDist: Infinity };
    }

    const targetGx = goalIdx % GRID_N;
    const targetGz = (goalIdx / GRID_N) | 0;

    searchSeq = (searchSeq + 1) >>> 0;
    if (searchSeq === 0) {
      closedMark.fill(0);
      openMark.fill(0);
      searchSeq = 1;
    }

    const heap = [];
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(targetGx - (startIdx % GRID_N), targetGz - ((startIdx / GRID_N) | 0));
    parentArr[startIdx] = -1;
    openMark[startIdx] = searchSeq;
    pushHeap(heap, startIdx);

    let found = false;
    let expanded = 0;
    const maxExpand = opts.maxExpand || 2600;

    while (heap.length > 0 && expanded < maxExpand) {
      const cur = popHeap(heap);
      if (closedMark[cur] === searchSeq) continue;
      if (cur === goalIdx) {
        found = true;
        break;
      }
      closedMark[cur] = searchSeq;
      expanded++;

      const cx = cur % GRID_N;
      const cz = (cur / GRID_N) | 0;
      const curG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const nx = cx + DIRS[d][0];
        const nz = cz + DIRS[d][1];
        if (nx < 0 || nx >= GRID_N || nz < 0 || nz >= GRID_N) continue;
        const nIdx = nz * GRID_N + nx;
        if (closedMark[nIdx] === searchSeq) continue;
        const cVal = costGrid[nIdx];
        if (cVal === 0) continue;

        // 禁止斜穿两个不可通行障碍之间的缝隙（防卡树石夹角与石墙角）
        if (d >= 4) {
          if (costGrid[cz * GRID_N + nx] === 0 || costGrid[nz * GRID_N + cx] === 0) continue;
        }

        const stepG = curG + DIRS[d][2] * cVal;
        if (openMark[nIdx] !== searchSeq || stepG < gScore[nIdx]) {
          gScore[nIdx] = stepG;
          const h = Math.hypot(targetGx - nx, targetGz - nz);
          fScore[nIdx] = stepG + h * 1.02;
          parentArr[nIdx] = cur;
          openMark[nIdx] = searchSeq;
          pushHeap(heap, nIdx);
        }
      }
    }

    if (!found) {
      return { reachable: false, waypoints: [], totalDist: Infinity };
    }

    // 回溯网格路径
    const raw = [];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      raw.push({ x: cellToWorld(cur % GRID_N), z: cellToWorld((cur / GRID_N) | 0) });
      cur = parentArr[cur];
    }
    raw.reverse();
    if (raw.length > 0) {
      raw[raw.length - 1] = { x: goal.x, z: goal.z };
    } else {
      raw.push({ x: goal.x, z: goal.z });
    }

    // 视线拉直 (String-Pulling)：合并共线与无遮挡路段，把 30 格锯齿拉成 2~5 个丝滑长直线路点！
    const smoothed = [];
    let anchor = { x: start.x, z: start.z };
    let i = 0;
    while (i < raw.length) {
      let farthest = i;
      // 最多向前跳 14 步尝试直连
      const limit = Math.min(raw.length - 1, i + 16);
      for (let j = limit; j > i; j--) {
        if (isSegmentClear(anchor.x, anchor.z, raw[j].x, raw[j].z, costGrid)) {
          farthest = j;
          break;
        }
      }
      const nextPt = raw[farthest];
      smoothed.push(nextPt);
      anchor = nextPt;
      i = farthest + 1;
    }

    // 计算平滑后真实路径长度
    let totalDist = 0;
    let px = start.x;
    let pz = start.z;
    for (const pt of smoothed) {
      totalDist += Math.hypot(pt.x - px, pt.z - pz);
      px = pt.x;
      pz = pt.z;
    }

    return { reachable: true, waypoints: smoothed, totalDist };
  }

  return {
    CELL,
    GRID_N,
    buildCostGrid,
    findSmoothPath,
    isSegmentClear
  };
});


// === planner.js ===
/**
 * Suncrown (烈日王城) 纯函数决策与寻路引擎
 * 零 DOM / 浏览器 API 依赖，供运行期 Autopilot 与 Node.js 单元测试共用。
 */
(function (root, factory) {
  const formulas =
    typeof module === 'object' && module.exports
      ? require('./formulas')
      : root.__SC_FORMULAS__;
  const api = factory(formulas);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.__SC_PLANNER__ = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (F) {
  'use strict';

  const TIER_PRIORITY = {
    chest: 103,
    gem: 102,
    crate: 54, // 饱食充裕时不再长途绕路追木箱，让路给升级急需的木/石/金（路过仍由 driveBy 一刀顺收）
    tree: 50,
    rock: 50,
    gold: 50,
    palm: 10
  };

  function getResourceTier(kind) {
    if (kind === 'chest' || kind === 'gem') return 1;
    if (kind === 'tree' || kind === 'rock' || kind === 'gold' || kind === 'crate') return 2;
    if (kind === 'palm') return 3;
    return 0;
  }

  function getResourcePriority(kind, food = 100, hungerThreshold = 12) {
    if (food <= hungerThreshold) {
      if (kind === 'palm') return 210;
      if (kind === 'crate') return 205;
    }
    if (food <= hungerThreshold + 16) {
      if (kind === 'palm') return 115; // 饱食接近饥饿线前顺手先吃椰枣，永不掉入 <30 停回血区
      if (kind === 'crate') return 108; // 偏饿时木箱(+18饱食)也提至高优
    }
    return TIER_PRIORITY[kind] || 0;
  }

  function dist2D(ax, az, bx, bz) {
    return Math.hypot((bx || 0) - (ax || 0), (bz || 0) - (az || 0));
  }

  function normalizeAngle(rad) {
    let a = rad % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function isInsideCamp(x, z, campR = F.CAMP_R) {
    return Math.hypot(x, z) < campR;
  }

  function isInGate(x, z, halfAngle = F.GATE_HALF_ANGLE) {
    // 游戏源码：Math.abs(Math.atan2(x, z)) < 0.2，+Z 方向为正南门
    return Math.abs(Math.atan2(x, z)) < halfAngle;
  }

  function isInGatePillarZone(x, z) {
    const r = Math.hypot(x, z);
    const a = Math.abs(Math.atan2(x, z));
    return r >= F.WALL_R - 1.5 && r <= F.WALL_R + 1.6 && a < 0.45;
  }

  /**
   * 精确复刻游戏 Game.moveHero 的单步物理移动与南门围墙碰撞，供物理仿真测试使用
   */
  function simulateGameMoveStep(pos, mx, mz, dt, { wallsUp = true, speed = F.HERO_BASE_SPEED } = {}) {
    const len = Math.hypot(mx, mz);
    if (len <= 0.05) return { x: pos.x, z: pos.z, collided: false };
    const rx = mx / len;
    const rz = mz / len;
    const prevR = Math.hypot(pos.x, pos.z);
    let nx = pos.x + rx * speed * dt;
    let nz = pos.z + rz * speed * dt;
    let collided = false;

    if (wallsUp && !isInGate(nx, nz)) {
      const wallR = F.WALL_R;
      const thick = F.WALL_COLLISION_THICKNESS; // 0.95
      const curR = Math.hypot(nx, nz) || 1;
      if (Math.abs(curR - wallR) < thick) {
        const clampedR = prevR < wallR ? wallR - thick : wallR + thick;
        nx *= clampedR / curR;
        nz *= clampedR / curR;
        collided = true;
      }
    }

    const b = F.WORLD_BOUND;
    nx = Math.max(-b, Math.min(b, nx));
    nz = Math.max(-b, Math.min(b, nz));
    return { x: nx, z: nz, collided };
  }

  function segmentMinDistToOrigin(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-8) return Math.hypot(ax, az);
    const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / len2));
    const px = ax + t * dx;
    const pz = az + t * dz;
    return Math.hypot(px, pz);
  }

  /**
   * 进出营地与跨营地绕墙导航（严格适配南门通道与墙外环绕）
   */
  function planGateWaypoint(hero, target, wallsUp = true) {
    if (!wallsUp) {
      return { x: target.x, z: target.z, viaGate: false, inGateCorridor: false };
    }

    const hr = Math.hypot(hero.x, hero.z);
    const tr = Math.hypot(target.x, target.z);
    const heroIn = hr < F.CAMP_R;
    const targetIn = tr < F.CAMP_R;

    const gateIn = { x: 0, z: 6.2 };
    const gateOut = { x: 0, z: 11.2 };
    const outerRingR = 11.4;

    // 0. 门洞核心走廊保护：若英雄当前处于南门外壳半径带 [CAMP_R, WALL_R+1.4] 且在门洞内，必须先沿中轴线直出/直入
    if (!targetIn && hr >= F.CAMP_R && hr < F.WALL_R + 1.4 && isInGate(hero.x, hero.z, 0.32)) {
      return { x: gateOut.x, z: gateOut.z, viaGate: true, inGateCorridor: true };
    }

    // 1. 营地内 -> 营地外：先对齐南门内侧通道，再直线穿出南门
    if (heroIn && !targetIn) {
      if (Math.abs(hero.x) > 0.75 || hero.z < 4.5) {
        return { x: gateIn.x, z: gateIn.z, viaGate: true, inGateCorridor: false };
      }
      return { x: gateOut.x, z: gateOut.z, viaGate: true, inGateCorridor: true };
    }

    // 2. 营地外 -> 营地内：沿围墙外环绕行到正南门外侧，再直线北上进门
    if (!heroIn && targetIn) {
      const heroAngle = Math.atan2(hero.x, hero.z);
      if (Math.abs(heroAngle) < 0.2 && hero.z > 6.2) {
        // 已在南门正前方，先收拢横向偏移再穿过城门
        if (hr >= F.WALL_R - 0.3 && Math.abs(hero.x) > 0.72) {
          return { x: 0, z: Math.max(F.WALL_R + 1.5, hero.z), viaGate: true, inGateCorridor: true };
        }
        if (hr > F.WALL_R - 1.1) {
          return { x: gateIn.x, z: gateIn.z, viaGate: true, inGateCorridor: true };
        }
        return { x: target.x, z: target.z, viaGate: false, inGateCorridor: false };
      }
      // 尚未对准南门，沿 outerRingR 绕最短圆弧向 angle=0（南门外侧）靠近（仅在 < 10.2m 时轻微外推，避免环线边界震荡）
      if (hr < 10.2) {
        const pushAngle = heroAngle;
        return {
          x: Math.sin(pushAngle) * outerRingR,
          z: Math.cos(pushAngle) * outerRingR,
          viaGate: true,
          inGateCorridor: false
        };
      }
      const step = 0.55;
      let nextAngle = 0;
      if (Math.abs(heroAngle) > step) {
        nextAngle = heroAngle - Math.sign(heroAngle) * step;
      }
      return {
        x: Math.sin(nextAngle) * outerRingR,
        z: Math.cos(nextAngle) * outerRingR,
        viaGate: true,
        inGateCorridor: Math.abs(heroAngle) < 0.28
      };
    }

    // 3. 营地外 -> 营地外：若直连线段会撞到围墙，则沿墙外环绕最短圆弧（小步长+外推，确保 8 方向 WASD 绝不朝墙内扎入）
    if (!heroIn && !targetIn) {
      const minD = segmentMinDistToOrigin(hero.x, hero.z, target.x, target.z);
      if (minD < F.WALL_R + 1.55) {
        const heroAngle = Math.atan2(hero.x, hero.z);
        const targetAngle = Math.atan2(target.x, target.z);
        const diff = normalizeAngle(targetAngle - heroAngle);
        const sign = Math.sign(diff || 1);
        // 紧贴外墙 (hr < 11.8) 时用小角度步长 0.22 rad + 外扩目标半径 12.6m，保证量化成 8 向按键仍严格向外切线滑行
        const step = Math.min(Math.abs(diff), hr < 11.8 ? 0.22 : 0.38) * sign;
        const nextAngle = heroAngle + step;
        const ringR = Math.max(12.6, Math.min(13.6, hr + 1.2));
        return {
          x: Math.sin(nextAngle) * ringR,
          z: Math.cos(nextAngle) * ringR,
          viaGate: false,
          inGateCorridor: false
        };
      }
    }

    return { x: target.x, z: target.z, viaGate: false, inGateCorridor: false };
  }

  function computeReturnEtaSeconds(hero, wallsUp = true, speed = F.HERO_BASE_SPEED) {
    const spd = Math.max(1.5, Number(speed) || F.HERO_BASE_SPEED);
    const hr = Math.hypot(hero.x, hero.z);
    if (hr < F.CAMP_R) return 0;
    if (!wallsUp) {
      return Math.max(0, (hr - F.CAMP_R + 1.5) / spd);
    }
    const heroAngle = Math.abs(Math.atan2(hero.x, hero.z));
    const arcLen = heroAngle * (F.WALL_R + 2.4);
    const radialOut = Math.max(0, hr - (F.WALL_R + 2.4));
    const gateEntry = 4.2;
    return (radialOut + arcLen + gateEntry) / spd;
  }

  /**
   * 避开未攻打据点（安全半径 >= 28m）
   */
  function getUnclearedPosts(posts = [], clearedCount = 0) {
    if (!Array.isArray(posts)) return [];
    const c = Math.max(0, Math.floor(+clearedCount || 0));
    return posts.filter((p, idx) => (p.k != null ? p.k >= c : idx >= c));
  }

  function isNearUnclearedPost(x, z, unclearedPosts, safeRadius = 22.5) {
    for (const p of unclearedPosts) {
      if (Math.hypot(x - p.x, z - p.z) < safeRadius) return true;
    }
    return false;
  }

  function applyPostAvoidance(hero, moveDir, unclearedPosts, safeRadius = 22.5, avoidState = null) {
    // 营地及南门通道近区仅做轻微切向避让，绝不向营地墙内反推
    const heroCampR = Math.hypot(hero.x, hero.z);
    if (heroCampR < 11.8) {
      return moveDir;
    }
    const enterR = Math.min(24.0, Math.max(21.2, Number(safeRadius) || 22.5));
    const blendOuterR = enterR + 1.0; // [enterR-1.4, blendOuterR] 连续平滑插值，彻底消除 24m 边界开关高频抖动
    const releaseR = blendOuterR + 0.6;
    let mx = moveDir.x;
    let mz = moveDir.z;
    for (const p of unclearedPosts) {
      const dx = hero.x - p.x;
      const dz = hero.z - p.z;
      const d = Math.hypot(dx, dz);
      const postKey = p.k != null ? p.k : `${Math.round(p.x)}_${Math.round(p.z)}`;
      const wasActive = Boolean(avoidState && avoidState[postKey] != null);
      const activeLimit = wasActive ? releaseR : enterR;

      if (d < activeLimit && d > 1e-4) {
        const nx = dx / d;
        const nz = dz / d;
        const into = mx * nx + mz * nz;
        if (into < 0.12) {
          const t1x = -nz, t1z = nx;
          const t2x = nz, t2z = -nx;
          let chosenSign = avoidState && avoidState[postKey];
          if (chosenSign == null) {
            const d1 = t1x * mx + t1z * mz;
            const d2 = t2x * mx + t2z * mz;
            chosenSign = d1 >= d2 - 0.05 ? 1 : -1;
            if (avoidState) avoidState[postKey] = chosenSign;
          }
          const tx = chosenSign > 0 ? t1x : t2x;
          const tz = chosenSign > 0 ? t1z : t2z;
          // 仅在深入 < 21.2m 时柔和外推；在 22.8~24.8m 区间纯切线平滑滑绕（绝不向外顶一脚触发 24m 来回反弹）
          const outBias = d < 21.2 ? Math.min(0.45, (21.2 - d) * 0.22 + 0.08) : 0;
          const steerLen = Math.hypot(tx + nx * outBias, tz + nz * outBias) || 1;
          const sx = (tx + nx * outBias) / steerLen;
          const sz = (tz + nz * outBias) / steerLen;
          const w = d <= enterR - 1.2 ? 1 : Math.max(0.15, Math.min(1, (blendOuterR - d) / Math.max(0.5, blendOuterR - (enterR - 1.2))));
          mx = mx * (1 - w) + sx * w;
          mz = mz * (1 - w) + sz * w;
        }
      } else if (avoidState && d >= releaseR) {
        delete avoidState[postKey];
      }
    }
    const len = Math.hypot(mx, mz);
    if (len < 1e-4) return moveDir;
    return { x: mx / len, z: mz / len };
  }

  /**
   * 柔和绕树石滑绕：锁定同一目标的绕行方向（多障碍物相邻时也绝不左右翻转原地发抖），门柱区禁止横向绕障
   * 同时返回 blockingNode 以便在无法快速绕开时直接顺手敲碎挡路树石
   */
  function steerAroundObstacles(hero, desiredAngle, nodes, targetNodeId, nowMs, slideState, wallsUp = true) {
    if (wallsUp && isInGatePillarZone(hero.x, hero.z)) {
      return { angle: desiredAngle, slideState, blockingNode: null };
    }

    const dirX = Math.sin(desiredAngle);
    const dirZ = Math.cos(desiredAngle);
    let blockedBy = null;
    let minAhead = Infinity;
    let blockedSafeR = 1.5;

    for (const n of nodes || []) {
      if (!n.alive || n.id === targetNodeId) continue;
      const vx = n.x - hero.x;
      const vz = n.z - hero.z;
      const proj = vx * dirX + vz * dirZ;
      if (proj <= -0.15 || proj > 2.4) continue;
      const perp = Math.abs(vx * dirZ - vz * dirX);
      const safeR = (n.r || F.RESOURCE_RADII[n.kind] || 0.85) + F.HERO_RADIUS + 0.26;
      if (perp < safeR && proj < minAhead) {
        minAhead = proj;
        blockedBy = n;
        blockedSafeR = safeR;
      }
    }

    if (!blockedBy) {
      if (slideState && slideState.targetId === targetNodeId) {
        // 短窗滑过当前障碍侧翼 (260ms)，并保留 dirLockUntil 防止刚回正就撞回原角度左右甩头
        if (nowMs < slideState.until) {
          return {
            angle: normalizeAngle(desiredAngle + slideState.sign * (slideState.rad || (50 * Math.PI) / 180)),
            slideState,
            blockingNode: null
          };
        }
        if (nowMs < (slideState.dirLockUntil || 0)) {
          return { angle: desiredAngle, slideState, blockingNode: null };
        }
      }
      return { angle: desiredAngle, slideState: null, blockingNode: null };
    }

    const distToBlocker = Math.max(0.2, Math.hypot(blockedBy.x - hero.x, blockedBy.z - hero.z));
    const tangentNeeded = Math.asin(Math.min(0.95, blockedSafeR / Math.max(blockedSafeR + 0.05, distToBlocker))) + 0.18;
    const minRad = (48 * Math.PI) / 180;
    const maxRad = (82 * Math.PI) / 180;
    const steerRad = Math.max(minRad, Math.min(maxRad, tangentNeeded));

    const sameTargetLocked =
      slideState &&
      slideState.targetId === targetNodeId &&
      (slideState.blockerId === blockedBy.id || nowMs < (slideState.dirLockUntil || 0));

    let sign;
    const hrNow = Math.hypot(hero.x, hero.z);
    if (wallsUp && hrNow >= F.CAMP_R && hrNow < F.WALL_R + 3.6) {
      // 紧贴营地外墙带遇树石挡路：强制选择更背离营地圆心（向外侧）的绕行侧，绝不把主角挤回石墙死角！
      const angPos = normalizeAngle(desiredAngle + steerRad);
      const angNeg = normalizeAngle(desiredAngle - steerRad);
      const outX = hero.x / (hrNow || 1);
      const outZ = hero.z / (hrNow || 1);
      const dotPos = Math.sin(angPos) * outX + Math.cos(angPos) * outZ;
      const dotNeg = Math.sin(angNeg) * outX + Math.cos(angNeg) * outZ;
      sign = dotPos >= dotNeg ? 1 : -1;
    } else if (sameTargetLocked) {
      sign = slideState.sign;
    } else {
      const vx = blockedBy.x - hero.x;
      const vz = blockedBy.z - hero.z;
      const cross = dirX * vz - dirZ * vx;
      sign = cross >= 0 ? -1 : 1;
    }

    const nextState = {
      sign,
      blockerId: blockedBy.id,
      targetId: targetNodeId,
      rad: steerRad,
      until: nowMs + 260,
      dirLockUntil: nowMs + 1100
    };

    return {
      angle: normalizeAngle(desiredAngle + sign * steerRad),
      slideState: nextState,
      blockingNode: blockedBy
    };
  }

  /**
   * 按距目标净距离推进判定防卡死（战斗/躲避时间不计入卡死，仅连续 6.5 秒零净推进才拉黑）
   */
  function updateGatherStall(stallState, hero, target, dtMs, isCombatOrDodge = false) {
    if (!target) {
      return { stalled: false, state: { targetId: null, bestDist: Infinity, zeroProgressMs: 0 } };
    }
    const dist = dist2D(hero.x, hero.z, target.x, target.z);
    if (!stallState || stallState.targetId !== target.id) {
      return { stalled: false, state: { targetId: target.id, bestDist: dist, zeroProgressMs: 0 } };
    }
    if (isCombatOrDodge) {
      return { stalled: false, state: { ...stallState } };
    }
    if (dist <= stallState.bestDist - 0.35) {
      return { stalled: false, state: { targetId: target.id, bestDist: dist, zeroProgressMs: 0 } };
    }
    const nextMs = (stallState.zeroProgressMs || 0) + Math.max(0, dtMs);
    if (nextMs >= 6500) {
      return { stalled: true, state: { targetId: null, bestDist: Infinity, zeroProgressMs: 0 } };
    }
    return { stalled: false, state: { targetId: target.id, bestDist: stallState.bestDist, zeroProgressMs: nextMs } };
  }

  /**
   * 精确 7 钻 TSP 最短环路 + 边际收益剪枝（Held-Karp Bitmask DP，N<=10 耗时 <0.15ms）：
   *  - 彻底替代贪心最近点导致的跨图折返（跑图距离平均缩短 35%~45%）；
   *  - 自动扣除正被矿工围挖的钻矿，避免主角和矿工撞车抢同一颗钻；
   *  - 边际收益剪枝：若当前剩余 <=2 颗孤钻都在极远角落、绕去再回营的单位时间产出明显低于直接回营切图重刷 7 颗新钻，果断返回 shouldAbortToCycle=true！
   */
  function planOptimalGemTour({
    hero = { x: 0, z: 2 },
    gemNodes = [],
    workerNodes = null,
    heroSpeed = F.HERO_BASE_SPEED,
    heroHaste = false,
    mineSecPerGem = 1.6,
    canCycleNow = false,
    cycleOverheadSec = 4.0,
    campGate = { x: 0, z: 8.0 }
  } = {}) {
    const aliveGems = (gemNodes || []).filter((n) => n && n.alive && n.kind === 'gem');
    if (!aliveGems.length) {
      return { nextGem: null, shouldAbortToCycle: false, tourCount: 0, tourDist: 0, estGemsPerMin: 0 };
    }

    const busySet = workerNodes instanceof Set ? workerNodes : new Set();
    let pool = aliveGems.filter((n) => !busySet.has(n.id));
    if (!pool.length) pool = aliveGems;
    if (pool.length > 10) {
      pool = pool
        .slice()
        .sort((a, b) => dist2D(hero.x, hero.z, a.x, a.z) - dist2D(hero.x, hero.z, b.x, b.z))
        .slice(0, 10);
    }

    const n = pool.length;
    const speed = Math.max(4, Number(heroSpeed) || F.HERO_BASE_SPEED);
    const mineT = Math.max(0.4, Number(mineSecPerGem) || 1.6);
    const startDist = new Float64Array(n);
    const endDist = new Float64Array(n);
    const pairDist = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      startDist[i] = dist2D(hero.x, hero.z, pool[i].x, pool[i].z);
      endDist[i] = dist2D(pool[i].x, pool[i].z, campGate.x, campGate.z);
      for (let j = 0; j < n; j++) {
        pairDist[i][j] = i === j ? 0 : dist2D(pool[i].x, pool[i].z, pool[j].x, pool[j].z);
      }
    }

    const totalMasks = 1 << n;
    const dp = new Float64Array(totalMasks * n);
    const firstIdx = new Int8Array(totalMasks * n);
    dp.fill(Infinity);
    firstIdx.fill(-1);

    for (let i = 0; i < n; i++) {
      const m = 1 << i;
      dp[m * n + i] = startDist[i];
      firstIdx[m * n + i] = i;
    }

    for (let mask = 1; mask < totalMasks; mask++) {
      for (let last = 0; last < n; last++) {
        if (!(mask & (1 << last))) continue;
        const curCost = dp[mask * n + last];
        if (!Number.isFinite(curCost)) continue;
        const curFirst = firstIdx[mask * n + last];
        for (let nxt = 0; nxt < n; nxt++) {
          if (mask & (1 << nxt)) continue;
          const nMask = mask | (1 << nxt);
          const nCost = curCost + pairDist[last][nxt];
          const off = nMask * n + nxt;
          if (nCost < dp[off]) {
            dp[off] = nCost;
            firstIdx[off] = curFirst;
          }
        }
      }
    }

    let bestRate = -1;
    let bestCount = 0;
    let bestFirst = 0;
    let bestTourDist = Infinity;

    for (let mask = 1; mask < totalMasks; mask++) {
      let cnt = 0;
      let tmp = mask;
      while (tmp) {
        tmp &= tmp - 1;
        cnt++;
      }
      if (!canCycleNow && cnt < n) continue;

      for (let last = 0; last < n; last++) {
        if (!(mask & (1 << last))) continue;
        const pathD = dp[mask * n + last];
        if (!Number.isFinite(pathD)) continue;
        const fullDist = pathD + endDist[last];
        const totalSec = fullDist / speed + cnt * mineT + cycleOverheadSec;
        const rate = cnt / Math.max(1, totalSec);
        if (rate > bestRate * 1.005 || (Math.abs(rate - bestRate) <= bestRate * 0.005 && cnt > bestCount)) {
          bestRate = rate;
          bestCount = cnt;
          bestFirst = firstIdx[mask * n + last];
          bestTourDist = fullDist;
        }
      }
    }

    let shouldAbortToCycle = false;
    if (canCycleNow && n <= 3) { // mod v0.0.5：剪枝覆盖剩余 <=3 颗（原 <=2）
      const returnNowSec = dist2D(hero.x, hero.z, campGate.x, campGate.z) / speed + cycleOverheadSec;
      const marginalExtraSec = Math.max(1, bestTourDist / speed + bestCount * mineT + cycleOverheadSec - returnNowSec);
      const marginalRate = bestCount / marginalExtraSec;
      const freshMapRate = 7 / (270 / speed + 7 * mineT + cycleOverheadSec);
      // mod：孤钻剪枝更激进（0.68 -> 0.85、距离门槛 26m -> 22m），边际效率低于新图 85% 即放弃切图
      if (marginalRate < freshMapRate * 0.80 && startDist[bestFirst] >= 22) { // mod v0.0.5：阈值 0.85->0.80
        shouldAbortToCycle = true;
      }
    }

    return {
      nextGem: pool[bestFirst] || pool[0],
      shouldAbortToCycle,
      tourCount: bestCount,
      tourDist: Math.round(bestTourDist),
      estGemsPerMin: Number((bestRate * 60).toFixed(1))
    };
  }

  /**
   * 强目标锁定三梯队采集选点（防左右脑互搏半路掉头 + 按缺口加权 + 黑夜先钻箱后近圈 + 打金精确 TSP 环路）
   */
  function selectGatherTarget({
    hero,
    nodes = [],
    lockedNodeId = null,
    enabledKinds = {},
    food = 100,
    hungerThreshold = 12,
    unclearedPosts = [],
    safePostRadius = 28,
    blacklist = {},
    nowMs = 0,
    phase = 'day',
    nightCollectRadius = null,
    nightSweepHighValue = false,
    nightSafeForSweep = true,
    needWeights = null,
    preferUpgradeMats = false,
    preferTradableGems = false,
    workerNodes = null,
    heroSpeed = F.HERO_BASE_SPEED,
    heroHaste = false,
    mineSecPerGem = 1.6,
    canCycleNow = false,
    needCoreRelics = false,
    weaponGather = 1,
    weaponCd = 0.45
  }) {
    const emergencyFood = food <= hungerThreshold;
    const isFoodNode = (n) => n && (n.kind === 'palm' || n.kind === 'crate');
    const isEnabled = (kind) => {
      if (emergencyFood && (kind === 'palm' || kind === 'crate')) return true;
      return enabledKinds[kind] !== false;
    };

    const isBaseEligible = (n) => {
      if (!n || !n.alive) return false;
      if (!isEnabled(n.kind)) return false;
      if (blacklist[n.id] && blacklist[n.id] > nowMs) return false;
      if (unclearedPosts.length && isNearUnclearedPost(n.x, n.z, unclearedPosts, safePostRadius)) return false;
      return true;
    };

    const baseCandidates = nodes.filter(isBaseEligible);
    if (!baseCandidates.length) return null;

    // 冲级模式下，当升级急缺木/石/金且当前不缺钻时：钻矿不再压过缺口木/石/金，避免满图跑 50m 敲 20HP 钻矿拖慢冲级！
    const hasUpgradeMatDeficit = Boolean(
      preferUpgradeMats &&
        needWeights &&
        !(Number(needWeights.gem) > 0) &&
        ((Number(needWeights.wood) || 0) > 0 || (Number(needWeights.stone) || 0) > 0 || (Number(needWeights.gold) || 0) > 0)
    );

    const hasHighValueMapNodes =
      phase === 'night' &&
      nightSweepHighValue &&
      nightSafeForSweep &&
      baseCandidates.some((n) =>
        hasUpgradeMatDeficit
          ? n.kind === 'chest' && dist2D(hero.x, hero.z, n.x, n.z) <= 24
          : n.kind === 'chest' || n.kind === 'gem'
      );

    const enforceNightRadius =
      phase === 'night' &&
      !hasHighValueMapNodes &&
      nightCollectRadius != null &&
      Number.isFinite(Number(nightCollectRadius)) &&
      Number(nightCollectRadius) > 0;
    const maxNightR = enforceNightRadius ? Number(nightCollectRadius) : Infinity;

    let candidates;
    if (hasHighValueMapNodes) {
      // 无视黑夜阶段 A：冲级缺木石时仅全图扫金宝箱；打金/缺钻时全图扫金宝箱 + 钻矿
      candidates = baseCandidates.filter(
        (n) =>
          n.kind === 'chest' ||
          (!hasUpgradeMatDeficit && n.kind === 'gem') ||
          (emergencyFood && n.kind === 'palm') ||
          (n.kind === 'crate' && dist2D(hero.x, hero.z, n.x, n.z) <= 6.5)
      );
      if (!candidates.length) candidates = baseCandidates;
    } else {
      candidates = enforceNightRadius
        ? baseCandidates.filter((n) => Math.hypot(n.x, n.z) <= maxNightR)
        : baseCandidates;
    }
    if (!candidates.length) return null;

    const getNeedBonus = (kind) => {
      if (!needWeights) return 0;
      if (kind === 'tree') return Number(needWeights.wood) || 0;
      if (kind === 'rock') return Number(needWeights.stone) || 0;
      if (kind === 'gold') return Number(needWeights.gold) || 0;
      if (kind === 'gem') return Number(needWeights.gem) || 0;
      return 0;
    };

    const getEffectiveTier = (kind) => {
      if (hasUpgradeMatDeficit) {
        if (kind === 'chest') return 1;
        if (kind === 'gem') return 2;
        if ((kind === 'tree' || kind === 'rock' || kind === 'gold') && getNeedBonus(kind) > 0) return 1;
      }
      return getResourceTier(kind);
    };

    const safeSpeed = Math.max(4, Number(heroSpeed) || F.HERO_BASE_SPEED);
    const safeGather = Math.max(1, Number(weaponGather) || 1);
    const safeCd = Math.max(0.2, Number(weaponCd) || 0.45);
    const nodeChopSec = (kind) => {
      const hp = F.NODE_SPAWN_CFG?.[kind]?.hp || 3;
      return Math.max(0.25, Math.ceil(hp / safeGather) * safeCd);
    };
    const computeDeficitNodeValue = (kind, d) => {
      const needB = getNeedBonus(kind);
      if (kind === 'gem') return d <= 18 ? 92 : 8;
      if (kind === 'chest') return d <= 22 ? 98 : 10;
      if (kind === 'tree' || kind === 'rock' || kind === 'gold') {
        if (needB <= 0) return 1.6;
        // 金矿全图仅 14 个且单矿血厚(6HP)，在需要金币时按稀缺度与单位产出给予 1.65x 价值系数
        const kindMul = kind === 'gold' ? 1.65 : kind === 'rock' ? 1.12 : 1.0;
        return (12 + needB * 0.65) * kindMul;
      }
      if (kind === 'crate') return d <= 6 ? 7 : 2.2;
      if (kind === 'palm') return food <= hungerThreshold + 12 ? 9 : 1.2;
      return 1;
    };

    const computeNodeScore = (c, d) => {
      const needB = getNeedBonus(c.kind);
      let basePrio = getResourcePriority(c.kind, food, hungerThreshold);
      let fineBonus = 0;
      if (preferTradableGems && !emergencyFood) {
        // 赚钱打金模式：可交易钻 (gem) 绝对第一梯队，绝不为了 45m 远只掉绑定钻的金宝箱横穿全图！
        // 仅当金宝箱就在顺路 16m 内时顺手摸圣物，否则优先一气呵成清光全图 7 颗可交易钻秒切图重刷！
        if (c.kind === 'gem') {
          basePrio = 108;
        } else if (c.kind === 'chest') {
          basePrio = d <= 16 ? 105 : 92;
        } else if (c.kind === 'crate') {
          basePrio = 52;
        }
      } else if (hasUpgradeMatDeficit && !emergencyFood) {
        // v7.0.0 物理 Value/(跑路时间+砍伐时间) + 2步集群前瞻评分模型：
        // 用真实武器 gather 伤害与移速算每秒瓶颈价值，天然在「脚边1刀秒砍急缺石/木/金」与「顺路18m钻/22m宝箱」间取最优，绝不跨图空跑！
        const directSec = d / safeSpeed + nodeChopSec(c.kind);
        const directVps = computeDeficitNodeValue(c.kind, d) / Math.max(0.35, directSec);
        let bestNextVps = 0;
        for (const other of candidates) {
          if (other.id === c.id) continue;
          const od = dist2D(c.x, c.z, other.x, other.z);
          if (od > 15.0) continue;
          const ov = computeDeficitNodeValue(other.kind, od);
          if (ov <= 2.5) continue;
          const nVps = ov / Math.max(0.35, od / safeSpeed + nodeChopSec(other.kind));
          if (nVps > bestNextVps) bestNextVps = nVps;
        }
        return (directVps + bestNextVps * 0.36) * 1000;
      } else {
        basePrio += needB;
      }
      const cTier = getEffectiveTier(c.kind);
      let clusterBonus = 0;
      for (const other of candidates) {
        if (other.id === c.id) continue;
        const od = dist2D(c.x, c.z, other.x, other.z);
        if (od <= 9.5) {
          const oTier = getEffectiveTier(other.kind);
          if (oTier === 1) clusterBonus += 16;
          else if (oTier === cTier) clusterBonus += 7;
          if (clusterBonus >= 48) {
            clusterBonus = 48;
            break;
          }
        }
      }
      return basePrio * 1000 + fineBonus + clusterBonus - d * 16;
    };

    // 打金刷钻模式专属：当图上还有可交易钻且不处于饿急状态时，启用精确 7 钻 TSP 最短环路 + 顺路 4.2m 秒破木箱(白嫖 haste 1.4x 加速)！
    if (preferTradableGems && !emergencyFood) {
      const gemCands = candidates.filter((c) => c.kind === 'gem');
      if (gemCands.length > 0) {
        let nearCrate = null;
        let nearCrateD = heroHaste ? 0 : 4.21; // mod v0.0.5：haste 已激活不抢木箱
        for (const c of candidates) {
          if (c.kind !== 'crate') continue;
          const d = dist2D(hero.x, hero.z, c.x, c.z);
          if (d < nearCrateD) {
            nearCrateD = d;
            nearCrate = c;
          }
        }
        if (nearCrate) return nearCrate;

        const curLock = lockedNodeId != null ? candidates.find((n) => n.id === lockedNodeId) : null;
        if (curLock && (curLock.kind === 'gem' || curLock.kind === 'chest') && dist2D(hero.x, hero.z, curLock.x, curLock.z) <= 11.0) {
          return curLock;
        }

        // 3) 顺路金宝箱抓取：沙行靴(+40%移速)/磁石(1击秒钻)/风之羽(+50%攻速)未满 5 层前，22m 内顺手必开；满层后 11m 顺手摸溢出圣物卖钱
        const chestGrabR = needCoreRelics ? 22.01 : 7.01; // mod v0.0.5：满层后宝箱半径 11m->7m
        // mod v0.0.5：宝箱抢占加方向判断，绕路 >14m 不抢
        const nearestGem = gemCands.reduce((best, c) => {
          const d = dist2D(hero.x, hero.z, c.x, c.z);
          return !best || d < best.d ? { c, d } : best;
        }, null);
        let nearChest = null;
        let nearChestD = chestGrabR;
        for (const c of candidates) {
          if (c.kind !== 'chest') continue;
          const d = dist2D(hero.x, hero.z, c.x, c.z);
          if (d >= nearChestD) continue;
          if (nearestGem && d + dist2D(c.x, c.z, nearestGem.c.x, nearestGem.c.z) - nearestGem.d > 14) continue;
          nearChestD = d;
          nearChest = c;
        }
        if (nearChest) return nearChest;

        const tour = planOptimalGemTour({
          hero,
          gemNodes: gemCands,
          workerNodes,
          heroSpeed,
          mineSecPerGem,
          canCycleNow
        });
        if (tour.nextGem) return tour.nextGem;
      }
    }

    const locked = lockedNodeId != null ? candidates.find((n) => n.id === lockedNodeId) : null;
    if (locked) {
      const lockedDist = dist2D(hero.x, hero.z, locked.x, locked.z);
      // 防饿死紧急覆盖：食物 <= 阈值且当前锁定的不是回饱节点 (palm/crate) 时，优先切去最近的可食节点
      if (emergencyFood && !isFoodNode(locked)) {
        const foodNodes = candidates
          .filter(isFoodNode)
          .sort((a, b) => dist2D(hero.x, hero.z, a.x, a.z) - dist2D(hero.x, hero.z, b.x, b.z));
        if (foodNodes.length > 0) return foodNodes[0];
      }

      // 已贴脸 (<= 4.0m) 正在挥刀采收时无条件采完，绝不半途打断
      if (lockedDist <= 4.0) {
        return locked;
      }

      // 几何无折返顺路规则（v7.0.1）：
      // 只要还没贴脸开敲当前锁定目标 (lockedDist > 4m)，沿途遇到严格更近的木箱/金宝箱/钻矿/走廊急缺矿一律先顺手敲掉再往前走，彻底杜绝“路过不打、打完远处再跑回来打”！
      const lockedIsHighVal = locked.kind === 'gem' || locked.kind === 'chest';
      const lockedTier = getEffectiveTier(locked.kind);
      const segDx = locked.x - hero.x;
      const segDz = locked.z - hero.z;
      const segLenSq = segDx * segDx + segDz * segDz || 1;
      let bestSwitch = null;
      let bestSwitchScore = -Infinity;

      for (const c of candidates) {
        if (c.id === locked.id) continue;
        const cDist = dist2D(hero.x, hero.z, c.x, c.z);
        const cTier = getEffectiveTier(c.kind);
        const cIsBoxOrGem = c.kind === 'chest' || c.kind === 'gem' || c.kind === 'crate';

        // 1) 脚边/顺路箱子与钻矿：只要比当前目标严格更近，且就在脚边 (<=4.8m) 或行进走廊正前方 (横向偏离 <=3.5m, 距离 <=11m)，无论当前锁定什么目标一律先敲掉！
        let passingBoxOrGem = false;
        if (!emergencyFood && cIsBoxOrGem && cDist <= lockedDist - 1.5) {
          if (cDist <= 4.8) {
            passingBoxOrGem = true;
          } else if (cDist <= 11.0 && lockedDist > 6.0) {
            const proj = ((c.x - hero.x) * segDx + (c.z - hero.z) * segDz) / segLenSq;
            if (proj > 0.05 && proj < 0.88) {
              const px = hero.x + segDx * proj;
              const pz = hero.z + segDz * proj;
              if (dist2D(c.x, c.z, px, pz) <= 3.5) passingBoxOrGem = true;
            }
          }
          // 若当前锁定的是普通木/石/金，路过 <=10.5m 的钻矿或金宝箱也主动顺手摸掉
          if (!passingBoxOrGem && !lockedIsHighVal && (c.kind === 'gem' || c.kind === 'chest') && cDist <= (lockedDist <= 10.0 ? 6.5 : 10.5)) {
            passingBoxOrGem = true;
          }
        }

        // 2) 行进走廊零绕路顺手摸急缺瓶颈矿：前往 >6m 目标途中，行进线段横向偏离 <=2.8m 且距离 <=8.5m 恰好有急缺木/石/金，顺手秒敲
        let corridorDriveBy = false;
        if (hasUpgradeMatDeficit && !emergencyFood && lockedDist > 6.0 && cDist <= 8.5 && cDist <= lockedDist - 2.0) {
          const isBottleneckMat = (c.kind === 'tree' || c.kind === 'rock' || c.kind === 'gold') && getNeedBonus(c.kind) > 0;
          if (isBottleneckMat) {
            const proj = ((c.x - hero.x) * segDx + (c.z - hero.z) * segDz) / segLenSq;
            if (proj > 0.05 && proj < 0.86) {
              const px = hero.x + segDx * proj;
              const pz = hero.z + segDz * proj;
              if (dist2D(c.x, c.z, px, pz) <= 2.8) corridorDriveBy = true;
            }
          }
        }

        const higherTierUpgrade = lockedDist > 10.0 && cTier < lockedTier && cDist <= 12.0 && cDist <= lockedDist - 3.0;
        const underfootSameTier = lockedDist > 14.0 && cTier === lockedTier && cDist <= 3.8;

        if (passingBoxOrGem || corridorDriveBy || higherTierUpgrade || underfootSameTier) {
          // 多个沿途目标同时满足时，按距离优先（先敲最近的再往前推进），彻底消除折返
          const score = (c.kind === 'chest' || c.kind === 'gem' ? 10000 : c.kind === 'crate' ? 8000 : 5000) - cDist * 100 + computeNodeScore(c, cDist) * 0.001;
          if (score > bestSwitchScore) {
            bestSwitchScore = score;
            bestSwitch = c;
          }
        }
      }
      if (bestSwitch) return bestSwitch;
      return locked;
    }

    // 无锁定时：按梯队优先级、当前升级材料缺口权重、局部集群密度与距离评分选最佳目标（告别折返长跑）
    let best = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      const d = dist2D(hero.x, hero.z, c.x, c.z);
      const score = computeNodeScore(c, d);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  /**
   * 赶路顺手秒采：移动前往远处目标时，若脚边挥砍圈内刚好有脆皮木箱(crate)或急需椰枣(palm)，顺手一刀零绕路收走
   */
  function findDriveByNode({ hero, nodes = [], targetNodeId = null, reach = 2.1, food = 100, blacklist = {}, nowMs = 0 } = {}) {
    if (!hero || !Array.isArray(nodes) || !nodes.length) return null;
    const hitR = Math.max(1.2, (Number(reach) || 2.1) * 0.9);
    let best = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      if (!n || !n.alive || n.id === targetNodeId) continue;
      if (blacklist[n.id] && blacklist[n.id] > nowMs) continue;
      const isFragileBonus = n.kind === 'crate' || (n.kind === 'palm' && food < 78);
      if (!isFragileBonus) continue;
      const d = dist2D(hero.x, hero.z, n.x, n.z) - (n.r || F.RESOURCE_RADII[n.kind] || 0.75);
      if (d < hitR && d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  function isBossEnemy(e) {
    return Boolean(e && (e.bossOf != null || e.arenaBoss || ['giant', 'pharaoh', 'titan', 'colossus', 'sphinx', 'behemoth', 'overlord'].includes(e.kind)));
  }

  function isRangedThreat(e) {
    return Boolean(e && ['spitter', 'sorcerer', 'titan', 'behemoth'].includes(e.kind));
  }

  /**
   * 野外战斗筛选（不抢士兵活，不把主角 180° 拉回去打追尾小怪；黑夜优先协助清理砸墙怪）
   */
  function selectFieldEnemy({ hero, enemies = [], squad = [], lockedEnemyId = null, moveDir = null, phase = 'day' }) {
    const alive = enemies.filter((e) => e && (e.hp == null || e.hp > 0));
    if (!alive.length) return null;

    if (lockedEnemyId != null) {
      const cur = alive.find((e) => e.id === lockedEnemyId);
      if (cur) {
        const d = dist2D(hero.x, hero.z, cur.x, cur.z);
        const maxLeash = cur.elite || cur.giant || isBossEnemy(cur) ? 16.0 : 12.0;
        if (d <= maxLeash) return cur;
      }
    }

    const flameMages = squad.filter((u) => u && (u.t === 'e_flamesage' || u.t === 'mage') && (u.hp == null || u.hp > 0));

    let best = null;
    let bestScore = -Infinity;
    for (const e of alive) {
      const dHero = dist2D(hero.x, hero.z, e.x, e.z);
      const rOrigin = Math.hypot(e.x, e.z);
      const highTier = Boolean(e.elite || e.giant || isBossEnemy(e));
      const rangedThreat = isRangedThreat(e);
      const hittingWall = phase === 'night' && rOrigin <= F.WALL_R + 2.4 && dHero < 14.0;

      let threatensMage = false;
      for (const fm of flameMages) {
        if (dist2D(fm.x, fm.z, e.x, e.z) < 4.5) {
          threatensMage = true;
          break;
        }
      }

      let eligible = false;
      let score = -dHero;

      if (hittingWall) {
        eligible = true;
        score = (rOrigin < F.CAMP_R ? 420 : 340) - dHero;
      } else if (highTier && dHero < 11.5) {
        eligible = true;
        score = 300 - dHero;
      } else if (threatensMage) {
        eligible = true;
        score = 260 - dHero;
      } else if (rangedThreat && dHero < 4.5) {
        eligible = true;
        score = 240 - dHero;
      } else if (dHero < 6.5) {
        // 若主角正在往采集目标赶路且普通小怪位于后方尾随（> 2.2m），交给随行士兵清理
        if (moveDir && dHero > 2.2) {
          const vx = (e.x - hero.x) / (dHero || 1);
          const vz = (e.z - hero.z) / (dHero || 1);
          const dot = vx * moveDir.x + vz * moveDir.z;
          if (dot < -0.35) {
            continue;
          }
        }
        eligible = true;
        score = 100 - dHero;
      }

      if (eligible && score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /**
   * 守夜单目标锁定（破墙入营 > 残血可收割 > 远程威胁 > 首领 > 巨型精英 > 精英 > 围攻最近怪）直至击杀
   */
  function selectNightTarget(hero, enemies = [], lockedEnemyId = null, campR = F.CAMP_R, heroDmg = 10) {
    const alive = enemies.filter((e) => e && (e.hp == null || e.hp > 0));
    if (!alive.length) return null;

    if (lockedEnemyId != null) {
      const locked = alive.find((e) => e.id === lockedEnemyId);
      const anyBreached = alive.some((e) => Math.hypot(e.x, e.z) < campR);
      const lockedBreached = locked && Math.hypot(locked.x, locked.z) < campR;
      // 若有怪刚破墙入营，允许立刻切火清理入营怪
      if (locked && (!anyBreached || lockedBreached)) return locked;
    }

    const dmg = Math.max(1, Number(heroDmg) || 10);
    let best = null;
    let bestScore = -Infinity;
    for (const e of alive) {
      const d = dist2D(hero.x, hero.z, e.x, e.z);
      const breached = Math.hypot(e.x, e.z) < campR ? 1 : 0;
      const boss = isBossEnemy(e) ? 1 : 0;
      const giant = e.giant ? 1 : 0;
      const elite = e.elite ? 1 : 0;
      const ranged = isRangedThreat(e) ? 1 : 0;
      const finishable = e.hp != null && e.hp <= dmg * 2.1 && d < 6 ? 1 : 0;

      const tierScore =
        breached * 10000 +
        finishable * 1600 +
        ranged * 900 +
        boss * 4000 +
        giant * 2000 +
        elite * 1000;
      const score = tierScore - d * 8;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /**
   * 实时预判敌方直线弹幕（酸液 / 诅咒 / 箭矢）侧移躲避
   */
  function computeProjectileDodge(hero, shots = [], horizonSec = 1.6, dangerRadius = 1.45) {
    let worstThreat = null;
    let worstTime = Infinity;

    for (const s of shots) {
      if (!s || s.from !== 'enemy') continue;
      const vx = Number(s.vx) || 0;
      const vz = Number(s.vz) || 0;
      const v2 = vx * vx + vz * vz;
      if (v2 < 1e-4) continue;

      const rx = hero.x - s.x;
      const rz = hero.z - s.z;
      const maxT = Math.min(horizonSec, Number.isFinite(s.life) ? Math.max(0.1, s.life) : horizonSec);
      const tCpa = Math.max(0, Math.min(maxT, (rx * vx + rz * vz) / v2));

      const cx = s.x + vx * tCpa;
      const cz = s.z + vz * tCpa;
      const cpaDist = dist2D(hero.x, hero.z, cx, cz);

      if (cpaDist <= dangerRadius && tCpa < worstTime) {
        worstTime = tCpa;
        worstThreat = { shot: s, vx, vz, cx, cz, cpaDist, tCpa };
      }
    }

    if (!worstThreat) return null;

    const spd = Math.hypot(worstThreat.vx, worstThreat.vz) || 1;
    // 两个垂直于弹道的候选侧移向量
    const p1 = { x: -worstThreat.vz / spd, z: worstThreat.vx / spd };
    const p2 = { x: worstThreat.vz / spd, z: -worstThreat.vx / spd };

    const awayX = hero.x - worstThreat.cx;
    const awayZ = hero.z - worstThreat.cz;
    const scoreSide = (p) => {
      // 1) 顺着远离弹道中心的一侧；2) 轻微偏向回营原点方向避免撞出边界
      const awayDot = p.x * awayX + p.z * awayZ;
      const toCenter = (p.x * -hero.x + p.z * -hero.z) / (Math.hypot(hero.x, hero.z) || 1);
      return awayDot * 2 + toCenter * 0.35;
    };

    return scoreSide(p1) >= scoreSide(p2) ? p1 : p2;
  }

  /**
   * 守夜/野外/竞技场智能走A与拉扯决策：
   *  - 墙完好且敌在墙外：安全隔墙贴边全速输出；
   *  - 墙破 / 野外被多怪或Boss近身贴脸：在攻击冷却期内切向绕圈拉扯（orbit-kite），绝不站桩被群殴倒下！
   */
  function decideCombatAction({
    hero,
    target,
    enemies = [],
    shots = [],
    atkCdLeft = 0,
    weapon = {},
    campStay = false,
    wallsUp = true,
    inCamp = false,
    prevMode = null
  }) {
    const dodge = computeProjectileDodge(hero, shots);
    if (dodge) {
      return { mode: 'dodge', move: dodge, attack: false };
    }
    if (!target) {
      return { mode: 'idle', move: null, attack: false };
    }

    const d = dist2D(hero.x, hero.z, target.x, target.z);
    const enemyR = Number(target.radius) || 0.5;
    const netDist = Math.max(0, d - enemyR);
    const reach = Number(weapon.reach) || 2.1;
    const range = Number(weapon.range) || 0;
    const engageDist = Math.max(reach, range);
    const hpPct = (hero.hp ?? 100) / Math.max(1, hero.maxHp || 100);
    const isRangedWeapon = range > 0;

    // 统计近身 < 2.6m 的危险敌人重心，防止站桩被多只怪合围
    let nearCount = 0;
    let cx = 0;
    let cz = 0;
    for (const e of enemies || []) {
      if (!e || (e.hp != null && e.hp <= 0)) continue;
      if (dist2D(hero.x, hero.z, e.x, e.z) <= 2.65) {
        nearCount++;
        cx += e.x;
        cz += e.z;
      }
    }

    const tgtOriginR = Math.hypot(target.x || 0, target.z || 0);
    const safelyBehindWall = campStay && wallsUp && inCamp && tgtOriginR >= F.CAMP_R - 0.3 && nearCount === 0;

    // 1) 远程武器拉扯：滞回边界防边界抖动，保持安全射程并走A
    const kiteEnter = Math.min(3.5, range * 0.45);
    const kiteExit = Math.min(4.6, range * 0.56);
    if (isRangedWeapon && !safelyBehindWall && netDist < (prevMode === 'kite' ? kiteExit : kiteEnter)) {
      const ax = (hero.x - target.x) / (d || 1);
      const az = (hero.z - target.z) / (d || 1);
      return { mode: 'kite', move: { x: ax, z: az }, attack: netDist < engageDist };
    }

    // 2) 近战武器在无墙保护时：门洞走廊禁止原地向北回弹拉扯，高攻速武器 (atkCdLeft < 0.36) 直接站桩连砍，仅在缓慢冷却期或危险被围时切向绕圈
    const inGateCorridor = wallsUp && isInGatePillarZone(hero.x, hero.z);
    if (!isRangedWeapon && !safelyBehindWall && !inGateCorridor && (atkCdLeft >= 0.36 || (hpPct < 0.48 && atkCdLeft > 0.2))) {
      const needOrbitKite =
        (nearCount >= 2 && netDist < 2.0) ||
        (hpPct < 0.55 && netDist < 1.85) ||
        (hpPct < 0.42 && netDist < engageDist);
      if (needOrbitKite) {
        const refX = nearCount > 0 ? cx / nearCount : target.x;
        const refZ = nearCount > 0 ? cz / nearCount : target.z;
        const awayAng = Math.atan2(hero.x - refX, hero.z - refZ);
        // 在营地中心外侧时向中心偏转绕圈，防止一脚踩出南门或撞死角
        const strafeSign = hero.x * hero.z >= 0 ? 1 : -1;
        let kiteAng = awayAng + strafeSign * 0.58;
        if (campStay && Math.hypot(hero.x, hero.z) > F.CAMP_R - 1.6) {
          const toOrigin = Math.atan2(-hero.x, -hero.z);
          kiteAng = normalizeAngle(awayAng * 0.55 + toOrigin * 0.45 + strafeSign * 0.45);
        }
        return {
          mode: 'kite',
          move: { x: Math.sin(kiteAng), z: Math.cos(kiteAng) },
          attack: false
        };
      }
    }

    // 3) 隔墙或安全攻击距离内 -> 滞回站桩输出（进入 0.85x，退出 0.98x），消除边缘走停高频发抖
    const standRatio = prevMode === 'stand_attack' ? 0.98 : safelyBehindWall ? 0.85 : 0.88;
    if (netDist <= Math.max(1.2, engageDist * standRatio)) {
      return { mode: 'stand_attack', move: null, attack: true };
    }

    if (campStay && tgtOriginR > F.CAMP_R + 2.5 && isRangedWeapon && netDist <= engageDist) {
      return { mode: 'stand_attack', move: null, attack: true };
    }

    const dx = (target.x - hero.x) / (d || 1);
    const dz = (target.z - hero.z) / (d || 1);
    return { mode: 'approach', move: { x: dx, z: dz }, attack: netDist <= engageDist };
  }

  /**
   * 评估夜晚守城站位：近战主角（或携带近战军团）血量/墙血健康时主动出南门率队迎击，绝不躲在墙后干等；
   * 仅当残血 (<48%)、缺粮、墙危 (<42%)、敌已破墙入营或高压 Boss 且无近战优势时才回墙内/隔墙精准输出
   */
  function evaluateNightCombatStance({
    hero = { x: 0, z: 2, hp: 100, food: 100 },
    weapon = {},
    shelter = { hp: 100, max: 100 },
    enemies = [],
    squad = [],
    maxHp = 100,
    wallsUp = true,
    prevHoldWall = false
  } = {}) {
    const alive = (enemies || []).filter((e) => e && (e.hp == null || e.hp > 0));
    if (!alive.length) {
      return { stance: 'idle', sallyOut: false, holdWall: true };
    }

    const hpPct = (hero.hp ?? 100) / Math.max(1, maxHp || 100);
    const food = hero.food ?? 100;
    const wallPct = shelter && shelter.max > 0 ? (shelter.hp ?? 0) / shelter.max : 1;
    const isRanged = (Number(weapon?.range) || 0) > 0;
    const hasMeleeAllies = (squad || []).some(
      (u) => u && (u.hp == null || u.hp > 0) && ['melee', 'tank', 'cleave', 'fast'].includes(F.UNITS[u.t]?.role)
    );
    const breached = alive.some((e) => Math.hypot(e.x, e.z) < F.CAMP_R);
    const wallAttackers = alive.filter((e) => Math.hypot(e.x, e.z) <= F.WALL_R + 2.8);
    const bossActive = alive.some((e) => isBossEnemy(e) || e.giant);

    if (!wallsUp) {
      return { stance: 'open_field', sallyOut: true, holdWall: false };
    }
    if (breached) {
      return { stance: 'defend_breach', sallyOut: false, holdWall: true };
    }
    // 血量/墙血迟滞：跌破 46%/42% 退回营地回复，恢复至 >= 68%/55% 才重新出击，杜绝门洞反复横跳
    const needRecover = prevHoldWall
      ? hpPct < 0.68 || food < 38 || wallPct < 0.55
      : hpPct < 0.46 || food < 30 || wallPct < 0.42;
    if (needRecover) {
      return { stance: 'recover_camp', sallyOut: false, holdWall: true };
    }
    if (bossActive && hpPct < 0.72) {
      return { stance: 'boss_wall_hold', sallyOut: false, holdWall: true };
    }
    if (wallAttackers.length >= 6 && hpPct < 0.68) {
      return { stance: 'heavy_siege_hold', sallyOut: false, holdWall: true };
    }

    // 近战主角：若当前敌人纯贴墙且我方无近战小弟也没远程吐酸怪，可就近隔墙无伤劈砍；否则一律出南门率队主动清场！
    if (!isRanged) {
      const pureCloseWallFodder =
        !hasMeleeAllies &&
        wallAttackers.length === alive.length &&
        wallAttackers.length > 0 &&
        wallAttackers.every((e) => Math.hypot(e.x, e.z) <= F.WALL_R + 1.6 && !isRangedThreat(e));
      if (pureCloseWallFodder) {
        return { stance: 'wall_cleave', sallyOut: false, holdWall: true };
      }
      return { stance: 'melee_intercept', sallyOut: true, holdWall: false };
    }

    // 远程主角：若有近战小弟需要出营解锁交战，或尚未有怪贴墙且非高压，出南门主动截杀；否则在墙内隔墙射杀
    if (hasMeleeAllies && (wallAttackers.length === 0 || (wallAttackers.length >= 2 && hpPct >= 0.68))) {
      return { stance: 'squad_intercept', sallyOut: true, holdWall: false };
    }
    if (wallAttackers.length === 0 && alive.some((e) => Math.hypot(e.x, e.z) > F.WALL_R + (Number(weapon?.range) || 12))) {
      return { stance: 'ranged_intercept', sallyOut: true, holdWall: false };
    }
    return { stance: 'ranged_wall_snipe', sallyOut: false, holdWall: true };
  }

  /**
   * 墙内守城精准站位：计算能否隔墙命中目标，可命中则返回对应墙内侧点，打不到则返回营内待命点 (0, 5.2)，绝不面壁顶墙干等
   */
  function planWallInterceptPoint(target, weapon = {}) {
    if (!target) return { reachable: false, point: { x: 0, z: 5.2 } };
    const r = Math.hypot(target.x || 0, target.z || 0);
    if (r < F.CAMP_R) {
      return { reachable: true, point: { x: target.x, z: target.z } };
    }
    const rimR = 7.75;
    const wRange = Number(weapon?.range) || 0;
    const engage = Math.max(Number(weapon?.reach) || 2.1, wRange);
    const enemyR = Number(target.radius) || 0.5;
    const netFromRim = Math.max(0, r - rimR - enemyR);
    if (netFromRim <= engage * 0.94) {
      const ang = Math.atan2(target.x || 0, target.z || 0);
      // 远程武器主角（射程 >= 11m）无需贴死 7.75m 墙根挨远程怪吐口水，站营地内侧安全圈即可 360° 隔墙全覆盖狙击！
      const standR = wRange >= 11 ? Math.max(3.6, Math.min(7.4, r - enemyR - wRange * 0.72)) : rimR;
      return {
        reachable: true,
        point: { x: Math.sin(ang) * standR, z: Math.cos(ang) * standR }
      };
    }
    return { reachable: false, point: { x: 0, z: 5.2 } };
  }

  /**
   * 无缝切图与传统守夜双模式状态转移（严格支持 allowNightGather 控制：Lv.0-10 无箭塔前黑夜必回营守城）
   */
  function planChapterAndNightTransition({
    seamlessMode = true,
    allowNightGather = true,
    phase = 'day',
    left = 90,
    ch = 0,
    inCamp = true,
    wallsUp = true,
    hero = { x: 0, z: 2 },
    speed = F.HERO_BASE_SPEED,
    dayCh = 0,
    nightCh = 0,
    duskSwitched = false,
    returnHomeBeforeSec = 3,
    seamlessBufferSec = 2.5,
    canTravelFn = () => false
  }) {
    if (!seamlessMode) {
      const shouldReturn = phase === 'night' || (phase === 'day' && left <= Math.max(0, Number(returnHomeBeforeSec) || 0));
      return {
        clearDuskLock: phase === 'night',
        setDuskLock: false,
        needReturnCamp: shouldReturn && !inCamp,
        travelTo: null,
        nightGatherAllowed: false
      };
    }

    // 无箭塔阶段（Lv.0-10）：白天可切去高产白天图发育，但黑夜禁止外出扫荡（关闭无视黑夜），天黑前回营守城！
    if (!allowNightGather) {
      if (phase === 'night') {
        return {
          clearDuskLock: true,
          setDuskLock: false,
          needReturnCamp: !inCamp,
          travelTo: null,
          nightGatherAllowed: false
        };
      }
      if (ch !== dayCh && canTravelFn(dayCh) && !duskSwitched && left > 10) {
        return {
          clearDuskLock: false,
          setDuskLock: false,
          needReturnCamp: !inCamp,
          travelTo: inCamp ? dayCh : null,
          nightGatherAllowed: false
        };
      }
      const eta = computeReturnEtaSeconds(hero, wallsUp, speed);
      const safeMargin = Math.max(Number(returnHomeBeforeSec) || 3, eta + Number(seamlessBufferSec || 2.5));
      if (left <= safeMargin) {
        if (!duskSwitched && ch !== nightCh && canTravelFn(nightCh)) {
          return {
            clearDuskLock: false,
            setDuskLock: inCamp,
            needReturnCamp: !inCamp,
            travelTo: inCamp ? nightCh : null,
            nightGatherAllowed: false
          };
        }
        return {
          clearDuskLock: false,
          setDuskLock: false,
          needReturnCamp: !inCamp,
          travelTo: null,
          nightGatherAllowed: false
        };
      }
      return {
        clearDuskLock: false,
        setDuskLock: false,
        needReturnCamp: false,
        travelTo: null,
        nightGatherAllowed: false
      };
    }

    // 入夜瞬间必须立即清除黄昏切图锁（防止服务器重载导致 day 未递增而永久锁死）
    if (phase === 'night') {
      return {
        clearDuskLock: true,
        setDuskLock: false,
        needReturnCamp: false,
        travelTo: null,
        nightGatherAllowed: true
      };
    }

    // 白天阶段 1：当前不在白天目标图，且距离天黑仍有足够时间 (>10s) -> 立即回营切回白天图刷新资源
    // （临近黄昏 <=10s 且人已在黑夜图时绝不切去白天图再 1 秒后折返，避免连发两次 pinSave 触发服务端 409/onFix 回滚钻数！）
    const minDayRemainForReturn = Math.max(10, Number(seamlessBufferSec || 2.5) + 4);
    if (ch !== dayCh && canTravelFn(dayCh) && !duskSwitched && left > minDayRemainForReturn) {
      return {
        clearDuskLock: false,
        setDuskLock: false,
        needReturnCamp: !inCamp,
        travelTo: inCamp ? dayCh : null,
        nightGatherAllowed: false
      };
    }

    // 白天阶段 2：临近入夜，按回营 ETA + 缓冲提前回营，在仍是白天时切往黑夜图
    if (!duskSwitched && ch !== nightCh && canTravelFn(nightCh)) {
      const eta = computeReturnEtaSeconds(hero, wallsUp, speed);
      if (left <= eta + seamlessBufferSec) {
        return {
          clearDuskLock: false,
          setDuskLock: inCamp,
          needReturnCamp: !inCamp,
          travelTo: inCamp ? nightCh : null,
          nightGatherAllowed: false
        };
      }
    }

    return {
      clearDuskLock: false,
      setDuskLock: false,
      needReturnCamp: false,
      travelTo: null,
      nightGatherAllowed: false
    };
  }

  /**
   * 围墙自动修复、破墙 +10% 自适应升阈值与守夜切大地图避险
   * 支持按百分比（如 65%）或固定绝对耐久阈值，避免低级老家卡在固定 1000 耐久上
   */
  function evaluateWallState({
    shelterLv = 0,
    shelterHp = 0,
    shelterMax = 0,
    prevWallHp = null,
    repairThreshold = 1000,
    repairThresholdPct = null,
    inv = {}
  }) {
    const baseThreshold =
      repairThresholdPct != null && Number.isFinite(Number(repairThresholdPct)) && shelterMax > 0
        ? Math.round(shelterMax * Math.max(0.05, Math.min(0.95, Number(repairThresholdPct))))
        : Math.max(0, Math.round(Number(repairThreshold) || 0));

    let nextThreshold = baseThreshold;
    let nextPct = repairThresholdPct != null ? Number(repairThresholdPct) : null;
    let thresholdBumped = false;

    if (prevWallHp != null && prevWallHp > 0 && shelterHp <= 0 && shelterMax > 0) {
      const maxCap = Math.round(shelterMax * 0.95);
      const bumped = Math.max(80, Math.round(baseThreshold * 1.1));
      const clamped = Math.min(maxCap, bumped);
      if (clamped > baseThreshold) {
        nextThreshold = clamped;
        if (nextPct != null) {
          nextPct = Math.min(0.95, Number((nextPct * 1.1).toFixed(3)));
        }
        thresholdBumped = true;
      }
    }

    const hasRepairMats = (Number(inv.wood) || 0) > 0 || (Number(inv.stone) || 0) > 0;
    const effectiveCap = shelterMax > 0 ? Math.min(shelterMax, nextThreshold) : nextThreshold;
    const needsRepair =
      shelterLv > 0 &&
      shelterMax > 0 &&
      shelterHp < shelterMax &&
      shelterHp <= effectiveCap &&
      hasRepairMats;

    const emergencyRepair =
      shelterLv > 0 &&
      shelterMax > 0 &&
      shelterHp < shelterMax &&
      (shelterHp <= 0 || shelterHp <= Math.min(effectiveCap, shelterMax * 0.35)) &&
      hasRepairMats;

    return {
      needsRepair,
      emergencyRepair,
      hasRepairMats,
      thresholdBumped,
      nextThreshold,
      nextPct,
      effectiveThreshold: effectiveCap
    };
  }

  /**
   * 守夜切大地图避险：严格仅限 2 种触发条件（主角死亡 1 次 或 单夜连续修墙达到上限）
   * 严禁低血或刚破墙时误切大地图，破墙时应立即回营防守并抢修围墙
   */
  function shouldEmergencyWorldEscape({
    phase = 'day',
    day = 1,
    repairsThisNight = 0,
    maxRepairsPerNight = 3,
    down = false,
    manualWorldClosedNight = null
  }) {
    if (phase !== 'night') return { escape: false, reason: null };
    if (manualWorldClosedNight === day) return { escape: false, reason: null };

    if (down) {
      return { escape: true, reason: 'hero_down' };
    }
    if (repairsThisNight >= maxRepairsPerNight) {
      return { escape: true, reason: 'max_repairs_reached' };
    }
    return { escape: false, reason: null };
  }

  /**
   * 营地建筑智能级联材料预留：
   *  - 默认顺序：#1 老家 > #2 兵营 > #3 武器 > #4 仓库 > #5 金矿场
   *  - 若传入 activeQuestGoal 且正好要求升级某栋解锁建筑（如 barracks1/mine1/store1/forge1），
   *    自动将该任务建筑提权至首位，快速吃到任务材料/金币回扣滚雪球！
   */
  function buildUpgradeCandidates(state, enableMap = {}, opts = {}) {
    const shelterLv = Math.floor(Number(state.shelterLv) || 0);
    const barracksLv = Math.floor(Number(state.barracksLv) || 0);
    const weaponIdx = Math.floor(Number(state.weaponIdx) || 0);
    const storeLv = Math.floor(Number(state.storeLv) || 0);
    const mineLv = Math.floor(Number(state.mineLv) || 0);

    const candidates = [
      {
        key: 'shelter',
        enabled: enableMap.shelter !== false,
        maxed: shelterLv >= F.MAX_SHELTER_LV,
        blocked: false,
        cost: shelterLv < F.MAX_SHELTER_LV ? F.shelterUpgradeCost(shelterLv + 1) : null
      },
      {
        key: 'barracks',
        enabled: enableMap.barracks !== false,
        maxed: barracksLv >= F.MAX_BUILDING_LV,
        blocked: shelterLv < F.barracksHomeReq(barracksLv + 1),
        cost: barracksLv < F.MAX_BUILDING_LV ? F.barracksCost(barracksLv + 1) : null
      },
      {
        key: 'weapon',
        enabled: enableMap.weapon !== false,
        maxed: weaponIdx >= F.MAX_WEAPON_IDX,
        blocked: shelterLv < F.weaponHomeReq(weaponIdx + 1),
        cost: weaponIdx < F.MAX_WEAPON_IDX ? F.weaponCost(weaponIdx + 1) : null
      },
      {
        key: 'store',
        enabled: enableMap.store !== false,
        maxed: storeLv >= F.MAX_BUILDING_LV,
        blocked: shelterLv < F.storeHomeReq(storeLv + 1),
        cost: storeLv < F.MAX_BUILDING_LV ? F.storeCost(storeLv + 1) : null
      },
      {
        key: 'mine',
        enabled: enableMap.mine !== false,
        maxed: mineLv >= F.MAX_BUILDING_LV,
        blocked: shelterLv < F.mineHomeReq(mineLv + 1),
        cost: mineLv < F.MAX_BUILDING_LV ? F.mineCost(mineLv + 1) : null
      }
    ];

    const goal = opts?.activeQuestGoal;
    if (goal && shelterLv >= 1) {
      let questKey = null;
      if (goal.k === 'barracks' && barracksLv < goal.n) questKey = 'barracks';
      else if (goal.k === 'mine' && mineLv < goal.n) questKey = 'mine';
      else if (goal.k === 'store' && storeLv < goal.n) questKey = 'store';
      else if (goal.k === 'weapon' && weaponIdx < goal.n) questKey = 'weapon';
      else if (goal.k === 'unit' && goal.t === 'worker' && barracksLv < 1) questKey = 'barracks';
      else if (goal.k === 'unit' && goal.t === 'archer' && barracksLv < 2) questKey = 'barracks';
      else if (goal.k === 'posts' && barracksLv < 1) questKey = 'barracks';

      if (questKey) {
        const idx = candidates.findIndex((c) => c.key === questKey);
        if (idx > 0 && candidates[idx].enabled && !candidates[idx].maxed && !candidates[idx].blocked) {
          const [picked] = candidates.splice(idx, 1);
          candidates.unshift(picked);
        }
      }
    }

    // 若金矿场在中后期 (Lv.15+) 落后老家等级 (>=2 级) 且木/石成本极低 (<=18%)，放行先升金矿场滚被动金币雪球
    const shelterItem = candidates.find((c) => c.key === 'shelter');
    const mineIdx = candidates.findIndex((c) => c.key === 'mine');
    if (
      shelterLv >= 15 &&
      mineIdx > 0 &&
      shelterItem?.cost?.wood > 0 &&
      candidates[mineIdx].enabled &&
      !candidates[mineIdx].maxed &&
      !candidates[mineIdx].blocked &&
      shelterLv >= F.mineHomeReq(mineLv + 1) + 2 &&
      (candidates[mineIdx].cost?.wood || 0) <= shelterItem.cost.wood * 0.18 &&
      (candidates[mineIdx].cost?.stone || 0) <= Math.max(100, (shelterItem.cost?.stone || 0) * 0.18) &&
      (candidates[mineIdx].cost?.gold || 0) <= Math.max(80, (shelterItem.cost?.gold || 0) * 0.25)
    ) {
      const [picked] = candidates.splice(mineIdx, 1);
      candidates.unshift(picked);
    }

    // 若兵营明显落后老家等级 (>=3 级) 且升级木头成本远低于下一级老家 (<=35%)，优先花小钱升兵营拉人口与士兵等级，避免战力停滞
    const barracksIdx = candidates.findIndex((c) => c.key === 'barracks');
    if (
      barracksIdx > 0 &&
      shelterItem?.cost?.wood > 0 &&
      candidates[barracksIdx].enabled &&
      !candidates[barracksIdx].maxed &&
      !candidates[barracksIdx].blocked &&
      shelterLv >= F.barracksHomeReq(barracksLv + 1) + 3 &&
      (candidates[barracksIdx].cost?.wood || 0) <= shelterItem.cost.wood * 0.35
    ) {
      const [picked] = candidates.splice(barracksIdx, 1);
      candidates.unshift(picked);
    }

    // v7.0.0 武器 ROI 提权（插在主城 shelter 之前，不压过主线指定建筑与严重滞后的低价兵营/金矿，同时彻底解决 #20+ 武器因消耗 60~307 颗石头被主城 10,000+ 石头预留永久饿死的根因！）：
    const wepIdx = candidates.findIndex((c) => c.key === 'weapon');
    const shIdxNow = candidates.findIndex((c) => c.key === 'shelter');
    if (wepIdx > shIdxNow && shIdxNow >= 0 && candidates[wepIdx].enabled && !candidates[wepIdx].maxed && !candidates[wepIdx].blocked && candidates[wepIdx].cost) {
      const wc = candidates[wepIdx].cost;
      const shW = Number(shelterItem?.cost?.wood) || 0;
      const shS = Number(shelterItem?.cost?.stone) || 0;
      const escapingMelee = weaponIdx >= 10 && !F.isRangedWeaponIdx(weaponIdx);
      const lowMatFootprint =
        (Number(wc.wood) || 0) <= shW * 0.18 &&
        (Number(wc.stone) || 0) <= Math.max(40, shS * 0.18);
      if ((escapingMelee || lowMatFootprint) && F.canAfford(state.inv || {}, wc)) {
        const [picked] = candidates.splice(wepIdx, 1);
        candidates.splice(shIdxNow, 0, picked);
      }
    }

    return candidates;
  }

  function planCampUpgrades(state, enableMap = {}, opts = {}) {
    const inv = {
      wood: Math.floor(Number(state.inv?.wood) || 0),
      stone: Math.floor(Number(state.inv?.stone) || 0),
      gold: Math.floor(Number(state.inv?.gold) || 0),
      gem: Math.floor(Number(state.inv?.gem) || 0)
    };

    const candidates = buildUpgradeCandidates(state, enableMap, opts);
    const available = { ...inv };
    const reserved = [];

    for (const item of candidates) {
      if (!item.enabled || item.maxed || item.blocked || !item.cost) continue;

      if (F.canAfford(available, item.cost)) {
        return { action: item.key, cost: item.cost, reservedFor: reserved };
      }

      // 高优先级未能满足，严格预留它所需的每种材料
      reserved.push(item.key);
      for (const [res, amt] of Object.entries(item.cost)) {
        available[res] = Math.max(0, (available[res] || 0) - amt);
      }
    }

    return { action: null, cost: null, reservedFor: reserved };
  }

  /**
   * 按下一级关键升级的真实材料缺口比例生成 Tier-2 采集加权（哪缺打哪）
   */
  function computeUpgradeNeedWeights(state, enableMap = {}, opts = {}) {
    const inv = state.inv || {};
    const candidates = buildUpgradeCandidates(state, enableMap, opts);
    const weights = { wood: 0, stone: 0, gold: 0, gem: 0 };
    for (const item of candidates) {
      if (!item.enabled || item.maxed || item.blocked || !item.cost) continue;
      if (F.canAfford(inv, item.cost)) continue;
      const woodMet = (Number(inv.wood) || 0) >= (Number(item.cost.wood) || 0);
      const stoneMet = (Number(inv.stone) || 0) >= (Number(item.cost.stone) || 0);
      for (const res of ['wood', 'stone', 'gold', 'gem']) {
        const need = Number(item.cost[res]) || 0;
        const have = Math.max(0, Number(inv[res]) || 0);
        if (need > have) {
          const ratio = (need - have) / Math.max(1, need);
          // 野外金矿全图仅 14 个且分布较远(18m)：普通缺金 +5 补偿；若木石均已攒满只差金币，大幅加权 +32 迫使主角直奔金矿，杜绝坐拥上万木头继续砍树！
          const scarcityBoost = res === 'gold' ? (woodMet && stoneMet ? 32 : 5) : 0;
          weights[res] = Math.max(weights[res], Math.round(ratio * 26) + scarcityBoost);
        }
      }
      break;
    }
    return weights;
  }

  /**
   * 智能分阶段自动招兵配比（任务定向 > 2矿工翻倍采 > 弩手清据点/守墙/商队 > 前排盾卫混编）
   */
  function planSmartHiring({
    barracksLv = 0,
    shelterLv = 0,
    squad = [],
    squadCap = 0,
    inv = {},
    recruitLv = 1,
    activeQuestGoal = null,
    defaultUnit = 'archer',
    allowGemHire = false,
    needCaravanFodder = false,
    presetMode = 'smart',
    bossHuntMode = false,
    bossHuntCombatReserve = 6
  } = {}) {
    const curSquad = Array.isArray(squad) ? squad : [];
    if (barracksLv <= 0 || curSquad.length >= squadCap) return null;

    const countOf = (t) => curSquad.filter((u) => u && u.t === t).length;
    const workers = countOf('worker');
    const archers = countOf('archer');
    const shields = countOf('shield');
    const axes = countOf('axe');
    const mages = countOf('mage');

    const canHire = (uKey) => {
      const def = F.UNITS[uKey];
      if (!def || barracksLv < def.unlock) return false;
      const cost = F.unitHireCost(uKey, recruitLv);
      if (!cost) return false;
      // 游戏源码：兵营 Lv.4+ (recruitLv >= 11) 后所有基础兵种均固定附带 Math.floor(lv/5) 钻（如 2~3 钻）；
      // 仅对基础自带钻耗的昂贵兵种(mage/axe)在钻石偏低时节制，绝不因为 allowGemHire 误锁普通弩手/盾卫/矿工！
      const isBaseGemUnit = (def.cost?.gem || 0) > 0;
      if (cost.gem && !allowGemHire) {
        if (isBaseGemUnit) return false;
        return false;
      }
      if (isBaseGemUnit && (Number(inv.gem) || 0) < Math.max(30, (cost.gem || 0) * 4)) {
        return false;
      }
      return F.canAfford(inv, cost);
    };

    // 1. 优先满足当前主线点名兵种（miner2 / archer3）
    if (activeQuestGoal?.k === 'unit' && activeQuestGoal.t && countOf(activeQuestGoal.t) < activeQuestGoal.n) {
      if (canHire(activeQuestGoal.t)) return { unitKey: activeQuestGoal.t, reason: 'quest' };
    }

    // 2. 矿工配比（与营地精简逻辑共用 computeTargetWorkerCount，确保招兵与精简基准完全一致）：
    const isGoldFarm = (presetMode === 'goldfarm' || presetMode === 'fusion') && shelterLv >= 12; // mod v0.0.5：融合共用打金矿工/变现逻辑
    const targetWorkers = computeTargetWorkerCount(shelterLv, squadCap, presetMode, bossHuntCombatReserve);
    if (workers < targetWorkers && canHire('worker')) {
      return { unitKey: 'worker', reason: 'miners_boost' };
    }

    // 3. 商队炮灰预留或前期隔墙火力：高阶大怪流 (bossHuntMode && barracksLv>=7) 仅留 2 只弩手做商队炮灰，把全部人口留给 2.4x 秒伤的斧王+火法师！
    const useBossBurstSquad = Boolean(bossHuntMode && !isGoldFarm && barracksLv >= 7);
    const targetArchers = useBossBurstSquad ? 2 : needCaravanFodder ? Math.max(2, archers + 1) : barracksLv >= 2 ? 3 : 0;
    if (archers < targetArchers && canHire('archer')) {
      return { unitKey: 'archer', reason: 'archer_core' };
    }

    // 4. 源码实测最优配比：
    //    - 高阶大怪刷钻流 (v7.3.0, barracksLv >= 7)：2 盾卫嘲讽扛伤 + 60% 斧王 (20 DPS / 240 HP，弩手 2.87x 输出) + 40% 火法师 (10 DPS AOE)，压极限击杀时间抢首杀独吞钻石！
    //    - 普通发育/守城模式：2 盾卫 + 其余填满高性价比 11m 射程弩手。
    const combatSlots = Math.max(1, squadCap - Math.max(workers, targetWorkers));
    const maxShields = isGoldFarm ? 0 : combatSlots >= 12 ? 2 : combatSlots >= 6 ? 1 : 0;
    if (barracksLv >= 4 && shields < maxShields && (useBossBurstSquad || archers >= 4) && canHire('shield')) {
      return { unitKey: 'shield', reason: 'frontline_tank' };
    }
    if (useBossBurstSquad) {
      if (barracksLv >= 9) {
        const wantAxe = axes <= Math.ceil((axes + mages) * 0.6);
        if (wantAxe && canHire('axe')) return { unitKey: 'axe', reason: 'boss_burst_axe' };
        if (canHire('mage')) return { unitKey: 'mage', reason: 'boss_burst_mage' };
        if (canHire('axe')) return { unitKey: 'axe', reason: 'boss_burst_axe' };
      } else {
        if (canHire('mage')) return { unitKey: 'mage', reason: 'boss_burst_mage' };
      }
      const curCombat = curSquad.filter((u) => u && u.t !== 'worker').length;
      if (curCombat >= 10) return null;
    }
    if (canHire('archer')) {
      return { unitKey: 'archer', reason: 'archer_wall_core' };
    }
    if (canHire(defaultUnit)) {
      return { unitKey: defaultUnit, reason: 'fill_core' };
    }
    // 兵营 Lv.2+ 已解锁远程弩手，绝不降级用 20 金买近战弯刀兵炮灰（否则在缺金币时反复花光最后 20 金导致永远攒不够升老家金币！）
    if (barracksLv < 2 && canHire('sword')) return { unitKey: 'sword', reason: 'fill_sword' };
    return null;
  }

  function canForgeWeaponSafely({ weaponIdx = 0, shelterLv = 0, inv = {}, presetMode = 'smart' } = {}) {
    const w = Math.max(0, Math.floor(Number(weaponIdx) || 0));
    if (w >= F.MAX_WEAPON_IDX) return false;
    // 打金阶段达 Lv.18+ 且已握高端远程神兵：永久锁死，不花钻锻造
    if (presetMode === 'goldfarm' && shelterLv >= F.MARKET_CFG.MIN_SELL_HOME_LV && F.GOLDFARM_RANGED_LOCK_INDICES?.has?.(w)) {
      return false;
    }
    // 当前手握近战武器：放行锻造，尽快脱身近战升到下一把远程
    if (!F.isRangedWeaponIdx(w)) return true;
    // 当前已手握远程：若下一把仍是远程（如 #17 反曲弓 -> #18 雷霆法杖），直接放行
    if (F.isRangedWeaponIdx(w + 1)) return true;
    // 下一把是近战：必须老家等级已解锁下一把远程且背包资源够「一口气连锻直达下一把远程」，绝不半途卡在近战！
    let nextRanged = -1;
    for (let i = w + 1; i <= F.MAX_WEAPON_IDX; i++) {
      if (F.isRangedWeaponIdx(i)) {
        nextRanged = i;
        break;
      }
    }
    if (nextRanged < 0) return false;
    if (shelterLv < F.weaponHomeReq(nextRanged)) return false;
    const totalCost = { wood: 0, stone: 0, gold: 0, gem: 0 };
    for (let i = w + 1; i <= nextRanged; i++) {
      const c = F.weaponCost(i);
      for (const k of Object.keys(c)) {
        totalCost[k] = (totalCost[k] || 0) + (Number(c[k]) || 0);
      }
    }
    return F.canAfford(inv, totalCost);
  }

  function computeTargetWorkerCount(shelterLv = 0, squadCap = 0, presetMode = 'smart', bossHuntMode = false) {
    const cap = Math.max(0, Math.floor(Number(squadCap) || 0));
    if ((presetMode === 'goldfarm' || presetMode === 'fusion') && shelterLv >= 12) {
      // mod v0.0.5：保留战斗兵打大怪（默认 6，可调），其余人口给矿工；原版只留 4 兵打不了怪
      const reserve = Math.max(4, Math.min(10, Number(bossHuntMode) > 0 ? Number(bossHuntMode) : 6));
      return Math.max(6, cap - reserve);
    }
    if (bossHuntMode && shelterLv >= 18) {
      // 大怪刷钻流：10 名矿工稳产木石金 + 剩余全部人口给斧王/火法师拉满秒杀 DPS！
      return Math.max(6, Math.min(10, Math.round(cap * 0.32)));
    }
    if (shelterLv >= 18) {
      // Lv.18+ 全力升级（3~4 箭塔已稳，高阶升级极吃木石金钻）：40% 矿工 / 60% 战斗兵（上限 12，例如 27 人口配 11 矿 + 16 兵）
      return Math.max(6, Math.min(12, Math.round(cap * 0.4)));
    }
    if (shelterLv >= 12) {
      // Lv.12~17 升级期（冲 Lv.18 攒金阶段）：32% 矿工（4~6 名，不与升 Lv.18 抢金币）
      return Math.max(4, Math.min(6, Math.round(cap * 0.32)));
    }
    if (shelterLv >= 6) {
      // Lv.6~11 升级期（刚解锁全图矿工、无箭塔守夜）：30% 矿工（3~5 名），留足 70% 战斗兵
      return Math.max(3, Math.min(5, Math.round(cap * 0.3)));
    }
    return 2;
  }

  /**
   * 营地待办事务评估器：
   * 解决 Lv.11+ 双图通宵模式切图后 0.1s 立刻冲出营地，导致矿工待派、兵召不满、建筑不升、战力永远卡死的根因！
   * 返回：
   *  - hasAny: 是否存在应在营地内办完再出门的事务（派矿工 / 上精英 / 升建筑锻造 / 招兵 / 收矿机）
   *  - shouldReturnFromField: 当主角在野外时，这些待办是否值得立刻回营一趟一站式办完
   *  - reasons: 可读待办清单（供面板实时展示）
   */
  function evaluateCampErrands({
    shelterLv = 0,
    barracksLv = 0,
    weaponIdx = 0,
    storeLv = 0,
    mineLv = 0,
    inv = {},
    squad = [],
    squadCap = 0,
    awayTroops = 0,
    hirePaused = false,
    recruitLv = 1,
    workers = 0,
    minersOut = false,
    cards = [],
    vipLv = 0,
    eliteAway = [],
    nftReady = false,
    activeQuestGoal = null,
    campCfg = {},
    caravanEnabled = false,
    presetMode = 'smart',
    rawPresetMode = presetMode,
    hiredThisNight = 0,
    phase = 'day',
    gemBound = 0,
    protectTradableGems = false,
    allowDismissExcessWorkers = false,
    bossMode = 'quest',
    bossHuntCombatReserve = 6,
    autoUpgrade = false, // mod v0.0.1：全量自动升级开关（可动用可交易钻），默认关
    autoUpgradeBoundOnly = false // mod v0.0.2：仅绑定钻自动升级（配置默认开，调用方显式传入）
  } = {}) {
    const fullUpgAllowed = autoUpgrade === true;
    const boundOnlyUpg = !fullUpgAllowed && autoUpgradeBoundOnly === true;
    const upgAllowed = fullUpgAllowed || boundOnlyUpg;
    // mod v0.0.2：绑定钻数（封顶为背包总钻）；仅绑定钻模式下升级钻预算 = 绑定钻，服务端先扣绑定钻，故可交易钻零动用
    const boundGems = computeTradableGems(inv.gem, gemBound).bound;
    const reasons = [];
    let urgentReturn = false;
    // 赚钱保护模式：
    //  - Lv.<18 保护可交易钻：建筑升级/招兵仅允许使用「绑定钻」，严禁动用可卖钱的「可交易钻石」；
    //  - Lv.>=18 且处于赚钱打金 (goldfarm) 模式：连绑定钻也省下来攒满 850 颗 20 连抽洗成可卖极品卡！
    //    （特例：若老家已 Lv.20+ 且当前误拿近战 #19 巨斧 / #20 毒刃，特批先用绑定钻升到全游最强打金远程 #21 连弩，拿到后永久锁定！）
    const needEscapeMeleeToRepeater = Boolean(
      presetMode === 'goldfarm' &&
      shelterLv >= 20 &&
      weaponIdx >= 19 &&
      weaponIdx < 21 &&
      !F.isRangedWeaponIdx(weaponIdx)
    );
    const saveAllGemsForProfit = Boolean(
      protectTradableGems && presetMode === 'goldfarm' && shelterLv >= F.MARKET_CFG.MIN_SELL_HOME_LV && !needEscapeMeleeToRepeater
    );
    const spendInv = saveAllGemsForProfit
      ? { ...inv, gem: 0 }
      : protectTradableGems
      ? { ...inv, gem: boundGems }
      : inv;
    // mod v0.0.2：升级专用库存——仅绑定钻模式把可用钻封顶为绑定钻数，材料仍按真实库存；
    // planCampUpgrades 的 canAfford 校验保证任何被规划的升级钻耗 <= 绑定钻，不够则跳过该升级
    const upgradeInv = boundOnlyUpg ? { ...inv, gem: boundGems } : spendInv;

    const needMiners = Boolean(campCfg.autoSendMiners !== false && !minersOut && workers > 0 && shelterLv >= 6);
    if (needMiners) {
      reasons.push(`派${workers}矿工`);
      urgentReturn = true;
    }

    const elitePlan =
      campCfg.autoDeployElites !== false && Array.isArray(cards) && cards.length && barracksLv >= 1
        ? planEliteDeploy({ cards, squad, squadCap, barracksLv, vipLv, eliteAway })
        : null;
    if (elitePlan) {
      reasons.push('上阵精英');
      urgentReturn = true;
    }

    // 全模式远程武器防卡近战保护：
    //  - 打金阶段 Lv.18+ 硬锁老家与远程神兵，仓库/金矿满 Lv.5 停升；
    //  - 所有模式（含 🚀 升级与 💰 打金起号）手握远程武器时，若下一把是近战，仅在等级达标且资源够一口气连锻直达下一把远程时才放行，绝不退化卡死在近战！
    const lockShelterForGoldFarm = Boolean(presetMode === 'goldfarm' && shelterLv >= F.MARKET_CFG.MIN_SELL_HOME_LV); // 融合不锁级（绑定钻升级并行）
    // mod v0.0.2：仅绑定钻模式下，钻耗超过绑定钻的升级直接禁用（不参与材料预留），
    // 免得老家一级 400+ 钻付不起时把便宜的兵营/仓库/金矿升级一并饿死；付得起的照常升
    const upgGemCost = {
      shelter: Number(F.shelterUpgradeCost(shelterLv + 1)?.gem) || 0,
      barracks: Number(F.barracksCost(barracksLv + 1)?.gem) || 0,
      weapon: Number(F.weaponCost(weaponIdx + 1)?.gem) || 0,
      store: Number(F.storeCost(storeLv + 1)?.gem) || 0,
      mine: Number(F.mineCost(mineLv + 1)?.gem) || 0
    };
    const boundAffordable = (k) => !boundOnlyUpg || upgGemCost[k] <= boundGems;
    const allowWeaponForge =
      upgAllowed &&
      boundAffordable('weapon') &&
      campCfg.upgradeWeapon !== false &&
      canForgeWeaponSafely({ weaponIdx, shelterLv, inv: upgradeInv, presetMode });
    let upg = planCampUpgrades(
      { inv: upgradeInv, shelterLv, barracksLv, weaponIdx, storeLv, mineLv },
      {
        shelter: upgAllowed && boundAffordable('shelter') && !lockShelterForGoldFarm && campCfg.upgradeShelter !== false,
        barracks: upgAllowed && boundAffordable('barracks') && !needEscapeMeleeToRepeater && campCfg.upgradeBarracks !== false,
        weapon: allowWeaponForge,
        store: upgAllowed && boundAffordable('store') && !(lockShelterForGoldFarm && storeLv >= 5) && campCfg.upgradeStore !== false,
        mine: upgAllowed && boundAffordable('mine') && !(lockShelterForGoldFarm && mineLv >= 5) && campCfg.upgradeMine !== false
      },
      { activeQuestGoal }
    );
    // 打金起号期 (goldfarm_prep, Lv.<18)：注意起号期 effectiveMode='smart' 而 rawPresetMode='goldfarm' 且 protectTradableGems=true；
    // 若木石金充足但绑定钻不足导致老家升级卡死（或被 mine/store 抢跑消耗木石金），特批用少量可交易钻直冲 Lv.18 启市变现（Lv.14→18 共仅 ~60 钻，15 分钟回本）
    const isGoldfarmPrep = Boolean(
      (presetMode === 'goldfarm' || rawPresetMode === 'goldfarm' || protectTradableGems) &&
      shelterLv < F.MARKET_CFG.MIN_SELL_HOME_LV
    );
    if (
      upgAllowed &&
      isGoldfarmPrep &&
      !lockShelterForGoldFarm &&
      campCfg.upgradeShelter !== false &&
      shelterLv < F.MAX_SHELTER_LV &&
      (!upg.action || upg.action === 'mine' || upg.action === 'store')
    ) {
      const shCost = F.shelterUpgradeCost(shelterLv + 1);
      // mod v0.0.2：仅绑定钻模式下起号特批也不得动用可交易钻，绑定钻不够付钻耗则不特批
      if (shCost && F.canAfford(inv, shCost) && (!boundOnlyUpg || boundGems >= (Number(shCost.gem) || 0))) {
        upg = { action: 'shelter', cost: shCost, reservedFor: [] };
      }
    }
    if (upg.action) {
      const nameMap = { shelter: '升老家', barracks: '升兵营', weapon: '锻造武器', store: '升仓库', mine: '升金矿' };
      reasons.push(nameMap[upg.action] || upg.action);
      if (['shelter', 'barracks', 'weapon'].includes(upg.action)) {
        urgentReturn = true;
      }
      if (boundOnlyUpg) upg = { ...upg, boundOnly: true, boundGems };
    }
    // mod v0.0.2：仅绑定钻模式因绑定钻不足跳过升级时给出可读原因（供节流日志）；材料也不够时不报，避免误导
    let boundUpgradeSkip = null;
    if (boundOnlyUpg && !upg.action) {
      const skipCands = buildUpgradeCandidates(
        { inv: upgradeInv, shelterLv, barracksLv, weaponIdx, storeLv, mineLv },
        {
          shelter: !lockShelterForGoldFarm && campCfg.upgradeShelter !== false,
          barracks: !needEscapeMeleeToRepeater && campCfg.upgradeBarracks !== false,
          weapon: campCfg.upgradeWeapon !== false,
          store: !(lockShelterForGoldFarm && storeLv >= 5) && campCfg.upgradeStore !== false,
          mine: !(lockShelterForGoldFarm && mineLv >= 5) && campCfg.upgradeMine !== false
        },
        { activeQuestGoal }
      );
      for (const c of skipCands) {
        if (!c.enabled || c.maxed || c.blocked || !c.cost) continue;
        const gemCost = Number(c.cost.gem) || 0;
        if (gemCost <= boundGems) continue;
        const matCost = { ...c.cost, gem: 0 };
        if (F.canAfford(inv, matCost)) {
          boundUpgradeSkip = { action: c.key, gemCost, boundGems };
          break;
        }
      }
    }

    const curLen = (Array.isArray(squad) ? squad.length : 0) + Math.max(0, Math.floor(Number(awayTroops) || 0));
    const missingSlots = Math.max(0, squadCap - curLen);
    const combatCount = (squad || []).filter((u) => u && u.t !== 'worker').length;
    const archerCount = (squad || []).filter((u) => u && u.t === 'archer').length;
    const wantCaravanArcher = shelterLv >= 10 && barracksLv >= 2 && archerCount < 2 && missingSlots > 0 && (caravanEnabled || presetMode === 'goldfarm' || presetMode === 'fusion');
    // 冲级防抢金币：按「战斗人口槽 (总上限-矿工)」计算战斗兵健康度 (>=65% 且 >=6 人)；健康时招兵仅可使用「高优升级预留后的剩余金币」，防止高价招兵把升老家/武器的金币吃光！
    const workerCountNow = (squad || []).filter((u) => u && u.t === 'worker').length;
    const isGoldFarmMiners = (presetMode === 'goldfarm' || presetMode === 'fusion') && shelterLv >= 12;
    const isBossHuntMode = Boolean(bossMode === 'hunt'); // mod v0.0.5：打金/融合 hunt 同样保留战斗兵
    const targetWorkersNow = computeTargetWorkerCount(shelterLv, squadCap, presetMode, bossHuntCombatReserve);
    const needEssentialWorkers = workerCountNow < targetWorkersNow;
    const excessWorkers =
      allowDismissExcessWorkers && presetMode === 'smart' && workerCountNow > targetWorkersNow
        ? workerCountNow - targetWorkersNow
        : 0;
    const dismissExcessWorker = excessWorkers > 0;
    if (dismissExcessWorker) {
      reasons.push(`精简矿工(${workerCountNow}→${targetWorkersNow})`);
      if (excessWorkers >= 3) urgentReturn = true;
    }
    // 大怪刷钻流 (v7.3.0)：兵营 Lv.7+ 且满编时，逐步将多余白板弩手 (保留 2 只商队炮灰) 无损换装成 2.4x 秒伤的斧王/火法师！
    const ordinaryArchers = (squad || []).filter((u) => u && u.t === 'archer' && !u.c).length;
    const nextBurstUnit = barracksLv >= 9 ? 'axe' : 'mage';
    const burstCost = F.unitHireCost(nextBurstUnit, recruitLv);
    const effectivelyFull = missingSlots === 0 || (hirePaused && (squad?.length || 0) >= Math.max(10, squadCap - 4));
    const canSwapArcherToBurst = Boolean(
      isBossHuntMode &&
      barracksLv >= 7 &&
      phase === 'day' &&
      !dismissExcessWorker &&
      effectivelyFull &&
      ordinaryArchers > 2 &&
      burstCost &&
      F.canAfford(spendInv, burstCost) &&
      (Number(spendInv.gem) || 0) >= 80 &&
      (Number(spendInv.gold) || 0) >= Math.max(1500, (Number(burstCost.gold) || 0) * 3)
    );
    const upgradeTroopDismiss = canSwapArcherToBurst ? 'archer' : null;
    if (upgradeTroopDismiss) {
      reasons.push(`换装${barracksLv >= 9 ? '斧王/法师' : '火法师'}(余${ordinaryArchers}弩)`);
    }
    const combatCap = Math.max(1, squadCap - Math.max(workers, workerCountNow));
    const healthySquad = combatCount >= Math.max(6, Math.floor(combatCap * 0.65));
    // 打金模式下扩编永不死亡的无敌矿工（一次性 2~3 钻/名，8 分钟回本）：特批可使用真实 inv.gem 招满印钞矿工，且仅允许用于招募 worker！
    const allowWorkerGemOverride = Boolean(isGoldFarmMiners && needEssentialWorkers);
    let hireInv = allowWorkerGemOverride ? inv : spendInv;
    if (!wantCaravanArcher && !needEssentialWorkers) {
      const candsForReserve = buildUpgradeCandidates(
        { inv: upgradeInv, shelterLv, barracksLv, weaponIdx, storeLv, mineLv },
        {
          shelter: upgAllowed && boundAffordable('shelter') && !lockShelterForGoldFarm && campCfg.upgradeShelter !== false,
          barracks: upgAllowed && boundAffordable('barracks') && campCfg.upgradeBarracks !== false,
          weapon: upgAllowed && boundAffordable('weapon') && campCfg.upgradeWeapon !== false,
          store: upgAllowed && boundAffordable('store') && campCfg.upgradeStore !== false,
          mine: upgAllowed && boundAffordable('mine') && campCfg.upgradeMine !== false
        },
        { activeQuestGoal }
      );
      const topReserveKey = upg.reservedFor?.[0] || (upg.action ? 'shelter' : null);
      const topTarget = topReserveKey ? candsForReserve.find((x) => x.key === topReserveKey) : null;
      const reserveGold = (Number(upg.cost?.gold) || 0) + (topTarget && topTarget.key !== upg.action ? Number(topTarget.cost?.gold) || 0 : 0);
      // 若老家升级木石钻已齐、唯独差金币，普通模式有 >=4 战斗兵即可保金冲老家；
      // 大怪刷钻流 (bossMode='hunt') 至少保留 >=12 战斗兵先凑齐斧王/法师战力（打几只大怪爆的金币远超纯挖矿），避免像 #7 卡在 4 战斗兵无法打大怪！
      const minCombatForShelterSave = isBossHuntMode ? Math.min(12, combatCap) : Math.min(4, combatCap);
      const onlyShortGoldForShelter = Boolean(
        !upg.action &&
        topTarget?.key === 'shelter' &&
        topTarget.cost?.gold > (Number(spendInv.gold) || 0) &&
        (Number(spendInv.wood) || 0) >= (Number(topTarget.cost.wood) || 0) &&
        (Number(spendInv.stone) || 0) >= (Number(topTarget.cost.stone) || 0) &&
        (Number(upgradeInv.gem) || 0) >= (Number(topTarget.cost.gem) || 0) &&
        combatCount >= minCombatForShelterSave
      );
      if (reserveGold > 0 && (healthySquad || onlyShortGoldForShelter)) {
        hireInv = { ...spendInv, gold: Math.max(0, (Number(spendInv.gold) || 0) - reserveGold) };
      }
    }
    let hirePlan =
      !hirePaused && (campCfg.autoHire !== false || wantCaravanArcher) && missingSlots > 0 && (phase !== 'night' || hiredThisNight < 8)
        ? planSmartHiring({
            barracksLv,
            shelterLv,
            squad,
            squadCap: Math.max(0, squadCap - Math.max(0, Math.floor(Number(awayTroops) || 0))),
            inv: hireInv,
            recruitLv,
            activeQuestGoal,
            defaultUnit: campCfg.hireUnit || 'archer',
            allowGemHire: campCfg.allowGemHire !== false,
            needCaravanFodder: wantCaravanArcher,
            presetMode,
            bossHuntMode: isBossHuntMode,
            bossHuntCombatReserve
          })
        : null;
    if (allowWorkerGemOverride && hirePlan && hirePlan.unitKey !== 'worker' && !F.canAfford(spendInv, F.unitHireCost(hirePlan.unitKey, recruitLv) || {})) {
      hirePlan = null;
    }
    if (hirePlan) {
      reasons.push(`招${F.UNITS[hirePlan.unitKey]?.zh || hirePlan.unitKey}(${curLen}/${squadCap})`);
      // 战斗兵不足 4 人，或空缺 >= 2 个位置且买得起招兵，立刻值得回营招满提战！
      if (combatCount < 4 || missingSlots >= 2 || hirePlan.reason === 'quest') {
        urgentReturn = true;
      }
    }

    if (campCfg.autoNftCollect !== false && nftReady) {
      reasons.push('收矿机');
    }

    return {
      hasAny: reasons.length > 0,
      shouldReturnFromField: urgentReturn,
      needMiners,
      elitePlan,
      upgradePlan: upg,
      boundUpgradeSkip, // mod v0.0.2：仅绑定钻不足跳过升级的原因（无则 null）
      hirePlan,
      dismissExcessWorker,
      upgradeTroopDismiss,
      excessWorkers,
      targetWorkers: targetWorkersNow,
      workerCount: workerCountNow,
      reasons
    };
  }

  /**
   * 免费精英卡自动上阵规划：
   *  - 扫描背包未上阵、未挂售、未外派的精英卡，按星级/稀有度从高到低选最强一张；
   *  - 若精英上限与人口均有空位 -> 直接免费上阵 (`deploy`)；
   *  - 若精英上限未满但普通人口已满 -> 仅替换冗余普通兵（优先 sword，其次超出 2 只商队炮灰的 archer，绝不辞退矿工或已有精英）
   */
  function planEliteDeploy({
    cards = [],
    squad = [],
    squadCap = 0,
    barracksLv = 0,
    vipLv = 0,
    eliteAway = []
  } = {}) {
    if (!Array.isArray(cards) || !cards.length || barracksLv <= 0 || squadCap <= 0) return null;
    const curSquad = Array.isArray(squad) ? squad : [];
    const maxElites = F.eliteCap(barracksLv, vipLv);
    const deployedEliteCount = curSquad.filter((u) => u && F.UNITS[u.t]?.elite).length;
    if (deployedEliteCount >= maxElites) return null;

    const deployedCardIds = new Set(curSquad.map((u) => u?.c).filter(Boolean));
    const awaySet = new Set(Array.isArray(eliteAway) ? eliteAway : []);

    const idleCards = cards
      .filter((c) => c && c.i && !c.sell && !deployedCardIds.has(c.i) && !awaySet.has(c.i) && F.UNITS[c.t]?.elite)
      .sort((a, b) => (b.s || 1) - (a.s || 1) || (F.UNITS[b.t]?.elite || 0) - (F.UNITS[a.t]?.elite || 0));

    if (!idleCards.length) return null;
    const bestCard = idleCards[0];

    if (curSquad.length < squadCap) {
      return { action: 'deploy', card: bestCard };
    }

    // 队伍已满：腾出低阶普通兵空位给强力免费精英（保留所有矿工与至少 2 只商队弓箭手）
    const swordCount = curSquad.filter((u) => u && u.t === 'sword').length;
    if (swordCount > 0) {
      return { action: 'make_room', dismissUnit: 'sword', card: bestCard };
    }
    const archerCount = curSquad.filter((u) => u && u.t === 'archer').length;
    if (archerCount > 2) {
      return { action: 'make_room', dismissUnit: 'archer', card: bestCard };
    }
    const shieldCount = curSquad.filter((u) => u && u.t === 'shield').length;
    if (shieldCount > 2) {
      return { action: 'make_room', dismissUnit: 'shield', card: bestCard };
    }
    return null;
  }

  /**
   * 双图高频刷钻/刷金宝箱重置循环：
   *  - 游戏 travel(ch) 会立刻调用 makeNodes() 全图重生 2金宝箱 + 7钻石矿 + 12木箱；
   *  - 当已解锁 >= 2 张图、白天剩余 >= 20s、且本图安全可达的金宝箱与钻石矿全部采光时，回营切去次高图继续扫钻箱，再切回最高图，产出效率飙升！
   */
  function planHarvestResetCycle({
    enabled = true,
    unlockedCount = 1,
    phase = 'day',
    left = 90,
    ch = 0,
    dayCh = 0,
    nightCh = 0,
    inCamp = false,
    nodes = [],
    unclearedPosts = [],
    safePostRadius = 22.5,
    blacklist = {},
    nowMs = 0,
    lastCycleAtMs = 0,
    cooldownMs = 26000,
    gemsOnly = false,
    minLeftSec = 20,
    canTravelFn = () => false
  } = {}) {
    if (!enabled || unlockedCount < 2 || phase !== 'day' || left < minLeftSec) {
      return { shouldCycle: false, needReturnCamp: false, travelTo: null, remainingHighValue: -1 };
    }
    const altCh = ch === dayCh ? nightCh : dayCh;
    if (altCh === ch || !canTravelFn(altCh)) {
      return { shouldCycle: false, needReturnCamp: false, travelTo: null, remainingHighValue: -1 };
    }

    let remainingHighValue = 0;
    for (const n of nodes || []) {
      if (!n || !n.alive) continue;
      if (gemsOnly ? n.kind !== 'gem' : n.kind !== 'chest' && n.kind !== 'gem') continue;
      if (blacklist[n.id] && blacklist[n.id] > nowMs) continue;
      if (unclearedPosts.length && isNearUnclearedPost(n.x, n.z, unclearedPosts, safePostRadius)) continue;
      remainingHighValue++;
    }

    if (remainingHighValue > 0) {
      return { shouldCycle: false, needReturnCamp: false, travelTo: null, remainingHighValue };
    }

    const cdLeftMs = cooldownMs - (nowMs - lastCycleAtMs);
    if (cdLeftMs > 0) {
      // 7 颗可交易钻已清光且距切图冷却只剩 <= 6s 时：提前回营待命（绝不再跑 32m 去敲木箱浪费时间！）
      if (gemsOnly && !inCamp && cdLeftMs <= 6500) {
        return {
          shouldCycle: true,
          needReturnCamp: true,
          travelTo: null,
          targetCh: altCh,
          remainingHighValue: 0,
          preReturning: true
        };
      }
      return { shouldCycle: false, needReturnCamp: false, travelTo: null, remainingHighValue: 0 };
    }

    return {
      shouldCycle: true,
      needReturnCamp: !inCamp,
      travelTo: inCamp ? altCh : null,
      targetCh: altCh,
      remainingHighValue: 0
    };
  }

  /**
   * 评估据点真实清场耗时 (TTK) 与可挑战性 —— 彻底替代失真的面板战力对比：
   *  - 游戏源码中据点推荐战力按 `enemy_dps * 12` 虚高计算（玩家战力仅按 `dps * 3`），且完全无视武器 AOE/击退/多发/远程风筝；
   *  - 结合武器特效 (`boom`/`chain`/`spin`/`pierce`/`knock`/`slow`/宽扇面/远程)、实打实战斗小弟 DPS 与据点真实总血量计算 `estTtkSec`；
   *  - 搭配运行期「血线 <32% / 伤亡过高即拉脱 >42m」的零死亡试探机制，失败后记录当时武器/兵营/战力，升级后自动再试！
   */
  function estimateOutpostCombat({
    ch = 0,
    clearedCount = 0,
    myPower = 0,
    heroDmg = 0,
    heroAtkCd = 0.85,
    heroMaxHp = 100,
    weapon = {},
    squad = [],
    barracksLv = 0
  } = {}) {
    const info = F.outpostInfo(ch, clearedCount);
    const hasRangedFoes = ch >= 1 && info.t >= 4;
    // 沙漠(ch=0) 纯近战平均基准血量 ~45；草地及以后含远程/高血怪按章节略升
    const avgEnemyBaseHp = ch === 0 ? 45 : ch === 1 ? 48 : 58;
    const leaderExtra = info.leader ? avgEnemyBaseHp * 0.6 : 0;
    const estTotalHp = Math.round((info.n * avgEnemyBaseHp + leaderExtra) * info.hpMul);

    const fx = Array.isArray(weapon?.fx) ? weapon.fx : [];
    const isRangedHero = (Number(weapon?.range) || 0) > 0;
    const hasAoe = fx.some((f) => ['boom', 'chain', 'spin', 'pierce', 'cone'].includes(f));
    const hasControl = fx.some((f) => ['knock', 'slow', 'freeze'].includes(f));
    const wideArc = (Number(weapon?.arc) || 0) >= 100;
    const multi = Math.max(1, Number(weapon?.multi) || 1);

    // 有效清群乘区（对 5~28 只据点守军，AOE / 顺劈 / 多重箭真实清场效率远高于单目标面板 DPS）
    let aoeMul = 1.0;
    if (hasAoe) aoeMul *= 1.85;
    if (wideArc) aoeMul *= 1.3;
    if (multi > 1) aoeMul *= Math.min(2.2, 1 + (multi - 1) * 0.45);
    aoeMul = Math.min(3.2, aoeMul);

    const combatAllies = (squad || []).filter((u) => u && (u.hp == null || u.hp > 0) && u.t !== 'worker');
    const rangedAllies = combatAllies.filter((u) => ['ranged', 'mage'].includes(F.UNITS[u.t]?.role)).length;
    const tankAllies = combatAllies.filter((u) => ['tank', 'cleave'].includes(F.UNITS[u.t]?.role)).length;

    // 估算我方真实综合有效 DPS：优先用真实 heroDmg/atkCd + 小弟，缺省时从 myPower 反推保底
    const baseHeroDps =
      heroDmg > 0 && heroAtkCd > 0
        ? heroDmg / Math.max(0.15, heroAtkCd)
        : Math.max(8, (myPower - Math.max(100, heroMaxHp)) * 0.14);
    const recruitLv = Math.max(1, F.recruitLevel(Math.max(1, barracksLv || 1)));
    const lvMul = F.unitPowerFactor(recruitLv);
    let allyDps = 0;
    for (const u of combatAllies) {
      const role = F.UNITS[u.t]?.role;
      const isElite = Boolean(F.UNITS[u.t]?.elite);
      const baseDps = role === 'mage' ? 24 : role === 'cleave' ? 22 : role === 'ranged' ? 14 : role === 'fast' ? 18 : 11;
      const uMul = u.lv ? F.unitPowerFactor(u.lv) : lvMul;
      allyDps += baseDps * uMul * (isElite ? 1.7 : 1) * (role === 'mage' || role === 'cleave' ? 1.5 : 1);
    }

    // 与面板战力取合理下界融合，避免字段缺失时严重低估或高估
    const powerImpliedDps = Math.max(10, (Math.max(0, myPower - heroMaxHp) / 3) * (hasAoe || wideArc ? 1.45 : 1.05));
    const effDps = Math.max(powerImpliedDps, baseHeroDps * aoeMul + allyDps);

    // 生存与风筝系数（纯近战据点 + 远程/击退/前排极其容易低损打掉）
    let kiteFactor = 1.0;
    if (isRangedHero) kiteFactor *= hasRangedFoes ? 1.25 : 1.55;
    if (hasControl) kiteFactor *= 1.3;
    if (rangedAllies >= 3) kiteFactor *= 1.2;
    if (tankAllies >= 2) kiteFactor *= 1.15;

    const estTtkSec = estTotalHp / Math.max(1, effDps);
    // 综合单轮试探/速推容忍阈值：有效耗时越短 + 控场风筝越强越稳
    const effectiveTtk = estTtkSec / Math.min(1.85, kiteFactor);

    return {
      info,
      estTotalHp,
      effDps: Math.round(effDps),
      estTtkSec: Math.round(estTtkSec * 10) / 10,
      effectiveTtk: Math.round(effectiveTtk * 10) / 10,
      hasRangedFoes,
      hasAoe,
      hasControl,
      combatAllies: combatAllies.length
    };
  }

  /**
   * 检查某个据点是否处于“试探撤退后的冷却观察期”：
   * 一旦武器升级、兵营升级、战力提升 >= 18% 或满 5 分钟，立即解除封锁重新挑战！
   */
  function isOutpostOnFailCooldown(failRecord, { myPower = 0, weaponIdx = 0, barracksLv = 0, nowMs = 0 } = {}) {
    if (!failRecord) return false;
    if (weaponIdx > (failRecord.weaponIdx ?? -1)) return false;
    if (barracksLv > (failRecord.barracksLv ?? -1)) return false;
    if (myPower >= (failRecord.power || 0) * 1.18) return false;
    if (nowMs > 0 && failRecord.at > 0 && nowMs - failRecord.at >= 5 * 60 * 1000) return false;
    return true;
  }

  /**
   * 据点实时止损拉脱判定（利用源码 >40m 自动脱战重置机制，实现零死亡试探）：
   * 血量跌破 32%、或我方战斗兵伤亡 >= 45% (且至少阵亡 2 人) 且敌人剩余 > 50% 时立刻拉脱！
   */
  function shouldDisengageOutpost({
    heroHpPct = 1,
    startCombatAllies = 0,
    currentCombatAllies = 0,
    remainingEnemies = 0,
    initialEnemies = 0,
    phase = 'day',
    left = 60,
    allowNightGather = false
  } = {}) {
    if (heroHpPct <= 0.32) return { disengage: true, reason: 'low_hp' };
    const lost = Math.max(0, startCombatAllies - currentCombatAllies);
    const enemyRatio = initialEnemies > 0 ? remainingEnemies / initialEnemies : 1;
    if (startCombatAllies >= 4 && lost >= Math.max(2, Math.ceil(startCombatAllies * 0.45)) && enemyRatio > 0.5) {
      return { disengage: true, reason: 'heavy_casualties' };
    }
    if (phase === 'day' && !allowNightGather && left < 12 && remainingEnemies > 2) {
      return { disengage: true, reason: 'dusk_approaching' };
    }
    return { disengage: false, reason: null };
  }

  function evaluateOutpostClear({
    autoClearPosts = false,
    postsOpen = false,
    nextPost = null,
    ch = 0,
    clearedCount = 0,
    myPower = 0,
    heroDmg = 0,
    heroAtkCd = 0.85,
    heroMaxHp = 100,
    heroHpPct = 1,
    phase = 'day',
    left = 90,
    arena = null,
    down = false,
    activeQuestGoal = null,
    weapon = {},
    squad = [],
    barracksLv = 0,
    weaponIdx = 0,
    failRecord = null,
    nowMs = 0
  } = {}) {
    if (!autoClearPosts || !postsOpen || !nextPost || arena || down) return { engage: false, readyReason: 'blocked' };
    const metrics = estimateOutpostCombat({
      ch,
      clearedCount,
      myPower,
      heroDmg,
      heroAtkCd,
      heroMaxHp,
      weapon,
      squad,
      barracksLv
    });
    const info = metrics.info;

    if (isOutpostOnFailCooldown(failRecord, { myPower, weaponIdx, barracksLv, nowMs })) {
      return {
        engage: false,
        info,
        metrics,
        retryPower: Math.round((failRecord.power || myPower) * 1.18),
        readyReason: 'fail_cooldown'
      };
    }

    if (phase !== 'day' || left < 24 || heroHpPct < 0.72) {
      return { engage: false, info, metrics, readyReason: 'wait_time_or_hp' };
    }

    const questWantsPost = activeQuestGoal?.k === 'posts' && (activeQuestGoal.ch == null || activeQuestGoal.ch === ch);
    // 用真实有效清场耗时 + 最低战力防白给底线（0.30x 推荐战力防 100 战力去碰 2600 怪，而 1033 战力完全可通过 TTK 评估直推！）
    const maxEffectiveTtk = questWantsPost ? 28 : 22;
    const hardFloorPower = info.power * (metrics.hasRangedFoes ? 0.36 : 0.28);

    if (myPower < hardFloorPower || metrics.effectiveTtk > maxEffectiveTtk) {
      return {
        engage: false,
        info,
        metrics,
        requiredPower: Math.round(Math.max(hardFloorPower, info.power * 0.42)),
        readyReason: 'need_more_power'
      };
    }
    return {
      engage: true,
      post: nextPost,
      info,
      metrics,
      readyReason: 'ready'
    };
  }

  /**
   * 全游戏主线 & 日常任务智能时序与优先级决策器：
   * 根据当前任务目标、战力、老家等级、昼夜时机，决定「现在立刻去做」「先凑材料/升战力再做」或「等天亮/boss夜再做」
   */
  function resolveQuestDirective({
    activeMainQuest = null,
    shelterLv = 0,
    ch = 0,
    phase = 'day',
    left = 90,
    power = 0,
    heroDmg = 0,
    heroAtkCd = 0.85,
    heroMaxHp = 100,
    heroHpPct = 1,
    weapon = {},
    weaponIdx = 0,
    barracksLv = 0,
    squad = [],
    cleared = [],
    leftVillage = false,
    canTravelFn = () => false,
    nextPost = null,
    outpostFailLog = null,
    nowMs = 0
  } = {}) {
    const q = activeMainQuest;
    if (!q || !q.goal) {
      return {
        questId: null,
        priority: 'farm',
        when: 'now',
        overrideDayCh: null,
        preferKills: false,
        focusRelicSources: false,
        wantWorldOpen: false,
        wantBoss: false,
        wantAttack: false,
        wantAlly: false,
        wantKing: false,
        bossNightPrep: false,
        reason: '日常无缝发育'
      };
    }

    const g = q.goal;
    let priority = 'farm';
    let when = 'now';
    let overrideDayCh = null;
    let preferKills = false;
    let focusRelicSources = false;
    let wantWorldOpen = false;
    let wantBoss = false;
    let wantAttack = false;
    let wantAlly = false;
    let wantKing = false;
    let bossNightPrep = false;
    let reason = `推进主线 (${q.id})`;

    switch (g.k) {
      case 'map': {
        const targetCh = g.n;
        const chDef = F.CHAPTERS[targetCh];
        if (chDef && shelterLv >= chDef.unlock && canTravelFn(targetCh) && ch !== targetCh) {
          priority = 'travel_now';
          when = phase === 'day' ? 'now' : 'at_dawn';
          overrideDayCh = targetCh;
          reason = `已达 Lv.${chDef.unlock}，优先切图前往【${chDef.zh}】完成主线`;
        } else {
          priority = 'upgrade_shelter';
          when = 'need_shelter_lv';
          reason = `先冲老家 Lv.${chDef?.unlock || targetCh} 再切往【${chDef?.zh || targetCh}】`;
        }
        break;
      }
      case 'posts': {
        const targetCh = g.ch != null ? g.ch : ch;
        const clearedInTarget = Number(cleared?.[targetCh]) || 0;
        const failKey = `${targetCh}:${clearedInTarget}`;
        const failRec = outpostFailLog ? outpostFailLog[failKey] : null;
        const onFailCd = isOutpostOnFailCooldown(failRec, { myPower: power, weaponIdx, barracksLv, nowMs });
        const metrics = estimateOutpostCombat({
          ch: targetCh,
          clearedCount: clearedInTarget,
          myPower: power,
          heroDmg,
          heroAtkCd,
          heroMaxHp,
          weapon,
          squad,
          barracksLv
        });
        const hardFloorPower = metrics.info.power * (metrics.hasRangedFoes ? 0.36 : 0.28);
        const readyPower = !onFailCd && power >= hardFloorPower && metrics.effectiveTtk <= 28;

        if (ch !== targetCh && canTravelFn(targetCh) && readyPower && phase === 'day' && left >= 32) {
          overrideDayCh = targetCh;
        }
        if (onFailCd) {
          priority = 'power_up';
          when = 'after_upgrade_retry';
          const retryPwr = Math.round((failRec.power || power) * 1.18);
          reason = `据点 #${clearedInTarget + 1} 曾止损撤退：升武器/兵营或战力≥${retryPwr}再战`;
        } else if (!readyPower) {
          priority = 'power_up';
          when = 'need_weapon_or_troops';
          reason = `据点 #${clearedInTarget + 1} 预估清场 ${Math.round(metrics.estTtkSec)}s 偏高：先打铁/招兵`;
        } else if (phase !== 'day' || left < 24 || heroHpPct < 0.72) {
          priority = 'wait_safe_day';
          when = 'at_dawn_full_hp';
          reason = `预估清场 ~${Math.round(metrics.estTtkSec)}s 可推：天亮满血直推据点 #${clearedInTarget + 1}`;
        } else if (nextPost || overrideDayCh != null) {
          priority = 'clear_outpost_now';
          when = 'now';
          reason = `预估清场 ~${Math.round(metrics.estTtkSec)}s（AOE/拉扯可打）：优先推据点 #${clearedInTarget + 1}`;
        }
        break;
      }
      case 'city': {
        wantWorldOpen = Boolean(leftVillage && phase === 'day' && left > 15);
        priority = wantWorldOpen ? 'world_open_now' : 'wait_village_exit';
        when = wantWorldOpen ? 'now' : 'after_leave';
        reason = '打开大地图完成主线领奖';
        break;
      }
      case 'boss':
      case 'rally': {
        wantBoss = Boolean(leftVillage && phase === 'day' && power >= 220);
        priority = wantBoss ? 'world_boss_now' : 'power_up';
        when = wantBoss ? 'now' : 'day_when_ready';
        reason = wantBoss ? '白天挑战大地图大怪完成主线' : '先提战/出村后再打大地图大怪';
        break;
      }
      case 'ally': {
        wantAlly = Boolean(leftVillage);
        priority = wantAlly ? 'join_or_create_ally' : 'wait_village_exit';
        when = wantAlly ? 'now' : 'after_leave';
        reason = wantAlly ? '自动加入开放联盟或创建新联盟完成主线' : '出村后自动加入或创建联盟';
        break;
      }
      case 'king': {
        const combatAllies = (squad || []).filter((u) => u && u.t !== 'worker').length;
        wantAlly = Boolean(leftVillage);
        wantKing = Boolean(leftVillage && combatAllies >= 10 && phase === 'day' && left > 20);
        priority = wantKing ? 'king_battle_now' : 'power_up';
        when = wantKing ? 'now' : combatAllies < 10 ? 'need_10_troops' : 'wait_day';
        reason = wantKing
          ? '派 ≥10 战斗兵参加王城争夺完成主线'
          : combatAllies < 10
          ? `补齐 ≥10 战斗兵 (${combatAllies}/10) 后自动参加王城争夺`
          : '等待白天充裕时段派兵参加王城争夺';
        break;
      }
      case 'attack': {
        // 严格等 Lv.12+（新手保护已自然到期或允许跨城）且有可派作战兵力再打沙匪/弱城，绝不白白早破盾
        const combatAllies = (squad || []).filter((u) => u && u.t !== 'worker').length;
        wantAttack = Boolean(leftVillage && shelterLv >= 12 && combatAllies >= 3 && phase === 'day' && left > 24);
        priority = wantAttack ? 'raid_weak_now' : 'upgrade_shelter';
        when = wantAttack ? 'now' : 'after_home12';
        reason = wantAttack
          ? '攻打低战沙匪/无盾弱城完成主线'
          : shelterLv < 12
          ? '先升至 Lv.12+ 攒兵后再攻城'
          : combatAllies < 3
          ? '等待部队回营/补齐 3+ 战斗兵后攻城'
          : '等待白天充裕时段派兵攻打沙匪营地';
        break;
      }
      case 'bossKills': {
        bossNightPrep = true;
        priority = 'hold_boss_night';
        when = 'every_5th_night';
        reason = '保持满血与高墙迎战每 5 夜首领';
        break;
      }
      case 'relics': {
        focusRelicSources = true;
        priority = 'relic_sources';
        when = 'now';
        reason = '优先扫金宝箱与推第3/6据点拿永久圣物';
        break;
      }
      case 'unit': {
        const curUnits = (squad || []).filter((u) => u && u.t === g.t).length;
        priority = curUnits < g.n ? 'hire_unit_first' : 'done';
        reason = `优先升级兵营并招募 ${g.t} (${curUnits}/${g.n})`;
        break;
      }
      case 'weapon':
      case 'barracks':
      case 'mine':
      case 'store':
      case 'home': {
        priority = `upgrade_${g.k}`;
        reason = `围绕主线【${q.id}】定向缺口采集与升级`;
        break;
      }
      case 'survived': {
        priority = 'survive_night_safely';
        reason = '稳守围墙安全渡过黑夜';
        break;
      }
      case 'kills': {
        preferKills = true;
        priority = 'hunt_kills';
        reason = '顺路清剿野外怪物完成击杀数';
        break;
      }
      default:
        break;
    }

    return {
      questId: q.id,
      priority,
      when,
      overrideDayCh,
      preferKills,
      focusRelicSources,
      wantWorldOpen,
      wantBoss,
      wantAttack,
      wantAlly,
      wantKing,
      bossNightPrep,
      reason
    };
  }

  /**
   * 竞技场防撞墙绕圈风筝向量：
   *  - 绝不直线背离 Boss 一头顶死在 ±58 世界边界角落；
   *  - 靠近世界边界 (|x| 或 |z| > bound - 9) 或偏离竞技场中心 > 18m 时，强制选择朝向竞技场中心一侧的切线并叠加向心分量平滑绕圈！
   */
  function computeArenaKiteVector(hero, target, arenaCenter = { x: 0, z: 0 }, bound = F.WORLD_BOUND) {
    if (!hero) return { x: 0, z: 0 };
    const cx = Number(arenaCenter?.x) || 0;
    const cz = Number(arenaCenter?.z) || 0;
    const toCenterX = cx - hero.x;
    const toCenterZ = cz - hero.z;
    const distCenter = Math.hypot(toCenterX, toCenterZ);
    const nearEdge = Math.abs(hero.x) > bound - 9 || Math.abs(hero.z) > bound - 9;

    if (!target) {
      if (distCenter > 1) return { x: toCenterX / distCenter, z: toCenterZ / distCenter };
      return { x: 0, z: 0 };
    }

    const ax = hero.x - target.x;
    const az = hero.z - target.z;
    const d = Math.hypot(ax, az) || 1;
    const ux = ax / d;
    const uz = az / d;
    // 两个垂直切线方向
    const t1 = { x: -uz, z: ux };
    const t2 = { x: uz, z: -ux };
    const cux = distCenter > 1e-4 ? toCenterX / distCenter : 0;
    const cuz = distCenter > 1e-4 ? toCenterZ / distCenter : 0;

    // 选择更偏向竞技场中心的一侧切线绕圈
    const dot1 = t1.x * cux + t1.z * cuz;
    const dot2 = t2.x * cux + t2.z * cuz;
    const tang = dot1 >= dot2 ? t1 : t2;

    let mx;
    let mz;
    if (nearEdge || distCenter > 18) {
      // 贴近边界或拉太远：强力拉回中心 + 切线，彻底杜绝顶墙卡角 (-58, 58)
      mx = tang.x * 0.55 + cux * 0.85;
      mz = tang.z * 0.55 + cuz * 0.85;
    } else {
      // 场地内部：顺切线为主 + 轻微外拉 + 轻微向心
      mx = tang.x * 0.72 + ux * 0.45 + cux * 0.22;
      mz = tang.z * 0.72 + uz * 0.45 + cuz * 0.22;
    }
    const len = Math.hypot(mx, mz) || 1;
    return { x: mx / len, z: mz / len };
  }

  /**
   * 全图抢大怪刷钻流目标选择器 (v7.3.0)：
   *  - 结合本号真实战力估算安全可击杀血线 (estKillableHp = max(25000, power * 3.2))，绝不拿 16W 战力硬刚满血 158W Lv.10 浪费 30s 与战损；
   *  - 严格剔除已被我方其他账号独占锁定的大怪 (claimedIds)，彻底消除集群内部撞车自残！
   *  - 一旦高阶 Lv.9/10 被别人打成残血且 hp <= estKillableHp，最高优先级秒抢收割 18~20 可交易钻！
   *  - 高 EV 智能配额节拍：每小时前 20 分钟死守 Lv.7+；20~39 分在无空闲 Lv.7+ 时自动捡漏空闲 Lv.6 (+12钻/2秒)；40~59 分允许捡漏 Lv.5 (+10钻/1秒)，绝不空耗 40次/h 配额。
   */
  function selectWorldBossHuntTarget({
    bosses = [],
    shelterLv = 1,
    power = 0,
    minLv = null,
    minuteOfHour = 0,
    quotaUsed = null, // mod v0.0.5：本小时已打场次
    failedIds = null,
    claimedIds = null,
    nowMs = Date.now()
  } = {}) {
    const lv = Math.max(1, Math.floor(Number(shelterLv) || 1));
    const pwr = Math.max(0, Number(power) || 0);
    // 实测校准 (v7.3.2)：414K~492K 斧王+法师爆发队 12~13s 单杀 Lv.9 (756K HP)，power * 3.8 解锁 420K+ 满血单刷 Lv.10 (+20钻)！
    const estKillableHp = Math.max(25000, pwr * 3.8);
    const baseMinLv =
      minLv != null && Number.isFinite(Number(minLv))
        ? Math.max(1, Math.min(10, Math.floor(Number(minLv))))
        : lv >= 32
        ? 6
        : lv >= 24
        ? 5
        : lv >= 18
        ? 4
        : 1;
    const min = Math.max(0, Math.min(59, Math.floor(Number(minuteOfHour) || 0)));
    // 高吞吐配额节奏：始终优先 Lv.10→9→8→7，无高阶空闲时 0~14 分补 Lv.6(+12钻/2s)、15~44 分补 Lv.5(+10钻/1s)、45~59 分补 Lv.4(+8钻/1s) 吃满 40次/h！
    const quotaLag = quotaUsed != null ? (min / 60) * 40 - Number(quotaUsed) : 0; // mod v0.0.5：配额落后提前降门槛
    const effectiveMinLv =
      min >= 45 || quotaLag > 8 ? Math.max(1, baseMinLv - 2) : min >= 15 || quotaLag > 4 ? Math.max(1, baseMinLv - 1) : baseMinLv;
    const claimedSet = claimedIds ? new Set(Array.from(claimedIds, (x) => String(x))) : null;

    const alive = (bosses || []).filter((b) => {
      if (!b || b.id == null) return false;
      const hp = Number(b.hp);
      if (!Number.isFinite(hp) || hp <= 0) return false;
      if (failedIds && failedIds[b.id] > nowMs) return false;
      if (claimedSet && claimedSet.has(String(b.id))) return false;
      const bLv = Math.max(1, Number(b.lv) || 1);
      if (bLv < effectiveMinLv) return false;
      if (hp > estKillableHp) return false;
      return true;
    });
    if (!alive.length) return null;

    alive.sort((a, b) => {
      const lvDiff = (Number(b.lv) || 1) - (Number(a.lv) || 1);
      if (lvDiff !== 0) return lvDiff;
      return (Number(a.hp) || 0) - (Number(b.hp) || 0);
    });
    return {
      boss: alive[0],
      effectiveMinLv,
      estKillableHp
    };
  }

  /**
   * 选取最匹配「老家推荐等级 + 偏移量」的大地图大怪（quest 模式下绝不越级硬刚超出推荐 +1 级的高血 Boss）
   */
  function selectWorldBoss(bosses = [], shelterLv = 1, offset = 0, { maxOverRecommended = null } = {}) {
    const targetLv = F.getBossRecommendedLv(shelterLv, offset);
    let alive = (bosses || []).filter((b) => b && (b.hp == null || b.hp > 0));
    if (maxOverRecommended != null && Number.isFinite(Number(maxOverRecommended))) {
      const capLv = Math.max(1, targetLv + Number(maxOverRecommended));
      alive = alive.filter((b) => (b.lv || 1) <= capLv);
    }
    if (!alive.length) return null;

    return alive
      .slice()
      .sort((a, b) => {
        const da = Math.abs((a.lv || 1) - targetLv);
        const db = Math.abs((b.lv || 1) - targetLv);
        if (da !== db) return da - db;
        return (a.lv || 1) - (b.lv || 1);
      })[0];
  }

  /**
   * 筛选低战力无盾可攻打城池（排除自己/盟友/护盾/新手保护）
   */
  function selectLowPowerCity(cities = [], { myId, myAllianceId, myPower = 0, maxRatio = 0.65, allowNpc = true, excludeIds = [] } = {}) {
    if (!myPower || myPower <= 0) return null;
    const excluded = new Set(excludeIds || []);
    const candidates = (cities || []).filter((c) => {
      if (!c || c.id === myId || excluded.has(c.id)) return false;
      if (myAllianceId && c.allianceId === myAllianceId) return false;
      if (c.shield || c.newbie) return false;
      if (!allowNpc && c.npc) return false;
      const p = Number(c.defPower ?? c.power ?? Infinity);
      return Number.isFinite(p) && p <= myPower * maxRatio;
    });
    if (!candidates.length) return null;
    return candidates.sort((a, b) => (a.defPower ?? a.power ?? 0) - (b.defPower ?? b.power ?? 0))[0];
  }

  /**
   * 商队筛选：选最远商站，且严格仅派 1 只指定非主力炮灰兵（默认 archer 弓箭手/弩手）
   */
  const ALLOWED_CARAVAN_FODDER = new Set(['archer', 'sword', 'shield']);

  function selectFarthestCaravanPost(posts = [], myCity = null, homeLv = 1) {
    if (!myCity || !Array.isArray(posts) || !posts.length) return null;
    let best = null;
    let bestDist = -1;
    for (const p of posts) {
      if (!p || p.id == null) continue;
      const d = Math.hypot((p.x || 0) - (myCity.x || 0), (p.y || 0) - (myCity.y || 0));
      if (d > bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (!best) return null;
    return {
      post: best,
      dist: bestDist,
      reward: F.caravanReward(homeLv, bestDist),
      travelMs: F.caravanTravelMs(bestDist)
    };
  }

  function evaluateCaravanDispatch({
    enabled = false,
    caravanUnit = 'archer',
    shelterLv = 0,
    phase = 'day',
    left = 90,
    arena = null,
    down = false,
    incomingCount = 0,
    squad = [],
    worldData = null,
    myId = null
  }) {
    if (!enabled) return { ok: false, reason: 'disabled' };
    if (shelterLv < F.CARAVAN_MIN_HOME_LV) return { ok: false, reason: 'home_too_low' };
    if (phase !== 'day' || left <= 18) return { ok: false, reason: 'unsafe_time' };
    if (arena || down) return { ok: false, reason: 'busy_or_down' };
    if (incomingCount > 0) return { ok: false, reason: 'incoming_attack' };

    const unitKey = ALLOWED_CARAVAN_FODDER.has(caravanUnit) ? caravanUnit : 'archer';
    const unitCount = (squad || []).filter((u) => u && u.t === unitKey).length;
    if (unitCount < 1) return { ok: false, reason: 'no_fodder_unit', unitKey };

    if (!worldData || !worldData.me?.city) return { ok: false, reason: 'no_world_data' };
    const dayStats = worldData.day || {};
    const sentToday = Number(dayStats.caravan) || 0;
    const maxToday = Number(dayStats.caravanMax) || F.CARAVAN_DAILY_MAX;
    if (sentToday >= maxToday) return { ok: false, reason: 'daily_limit' };

    const uid = myId || worldData.me.city.id;
    const activeCaravan = (worldData.marches || []).find(
      (m) => m && m.kind === 'caravan' && (m.userId === uid || m.userId === worldData.me.userId) && m.state !== 'done'
    );
    if (activeCaravan) {
      return { ok: false, reason: 'caravan_on_road', arriveAt: activeCaravan.arriveAt || null };
    }

    const picked = selectFarthestCaravanPost(worldData.posts || [], worldData.me.city, shelterLv);
    if (!picked) return { ok: false, reason: 'no_post' };

    return {
      ok: true,
      unitKey,
      army: [{ t: unitKey, n: 1 }],
      ...picked
    };
  }

  /**
   * 自动挑选默认白天图（最高已解锁）和黑夜图（低一档图，若仅解锁1张则返回沙漠）
   * 若处于赚钱最优双图打金模式 (profitOptimal=true)，优先锁最低矿血双图（沙漠 ch=0 ⇄ 草地 ch=1），
   * 因为游戏源码中钻石矿每节点固定掉 1 颗可交易钻、不吃地图倍率，但高阶图矿血每章 +50%！
   */
  function resolveDefaultDayNightChapters(ctx) {
    const unlocked = F.getUnlockedChapters(ctx);
    if (!unlocked.length) return { dayCh: 0, nightCh: 0, unlockedCount: 1 };
    if (ctx && ctx.profitOptimal && unlocked.length >= 2) {
      return { dayCh: unlocked[1].idx, nightCh: unlocked[0].idx, unlockedCount: unlocked.length };
    }
    const dayCh = unlocked[unlocked.length - 1].idx;
    const nightCh = unlocked.length >= 2 ? unlocked[unlocked.length - 2].idx : dayCh;
    return { dayCh, nightCh, unlockedCount: unlocked.length };
  }

  // ---------------- 交易市场精确计价与多品类自动挂单决策 ----------------

  function computeMarketFee(rawPrice, token = 'BEM') {
    const M = F.MARKET_CFG;
    const raw = Math.max(0, Math.floor(Number(rawPrice) || 0));
    if (token === 'BEM') {
      return Math.ceil(((raw * M.FEE_BPS) / 10000) / M.BEM_STEP) * M.BEM_STEP;
    }
    return Math.round((raw * M.FEE_BPS) / 10000);
  }

  function computeMarketNet(rawPrice, token = 'BEM') {
    const raw = Math.max(0, Math.floor(Number(rawPrice) || 0));
    return raw - computeMarketFee(raw, token);
  }

  function rawToDecimalPrice(token, rawPrice) {
    const M = F.MARKET_CFG;
    const raw = Number(rawPrice) || 0;
    return token === 'USDT' ? raw / M.USDT_UNIT : raw / M.BEM_UNIT;
  }

  function formatMarketPrice(token, rawPrice) {
    const dec = rawToDecimalPrice(token, rawPrice);
    if (!Number.isFinite(dec)) return '0';
    if (token === 'USDT') return dec.toFixed(2);
    return dec.toFixed(2).replace(/\.?0+$/, '') || '0';
  }

  function formatUnitPrice(dec) {
    const v = Number(dec) || 0;
    if (v <= 0) return '0';
    const digits = v >= 1 ? 3 : v >= 0.01 ? 4 : 6;
    return v.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '') || '0';
  }

  /**
   * 与游戏源码 gc/pc 100% 一致的市场价格编码器（2位小数量化 + 边界 + 扣12%后实得 > 0）
   */
  function encodeMarketPrice(token, decimalAmount) {
    const M = F.MARKET_CFG;
    const bounds = M.BOUNDS[token];
    if (!bounds) return null;
    const num = Number(decimalAmount);
    if (!Number.isFinite(num) || num <= 0) return null;
    // 向上或四舍五入至分（0.01），确保绝不因舍入跌破保底价
    const cents = Math.round(num * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0) return null;
    const raw = token === 'USDT' ? cents : cents * M.BEM_STEP;
    if (!Number.isSafeInteger(raw) || raw < bounds.min || raw > bounds.max) return null;
    if (token === 'BEM' && raw % M.BEM_STEP !== 0) return null;
    if (computeMarketNet(raw, token) <= 0) return null;
    return raw;
  }

  function computeTradableGems(invGem, gemBound) {
    const total = Math.max(0, Math.floor(Number(invGem) || 0));
    const bound = Math.min(total, Math.max(0, Math.floor(Number(gemBound) || 0)));
    return {
      total,
      bound,
      tradable: total - bound
    };
  }

  /**
   * 解析全服市场订单簿（严格剔除自己的挂单 item.mine，并用累计深度 >= 150 钻过滤 30/60 钻零头单与钓鱼低价单）
   */
  function analyzeMarketOrderBook({ gemList = [], relicList = [], cardList = [], token = 'BEM', bemUsd = 0, minDepthGems = 150 } = {}) {
    const gemEntries = [];
    let gemLowestOrder = null;
    for (const item of gemList || []) {
      if (!item || item.mine || item.kind !== 'gem' || item.token !== token) continue;
      const qty = Number(item.qty) || 0;
      const raw = Number(item.price) || 0;
      if (qty <= 0 || raw <= 0) continue;
      const unit = rawToDecimalPrice(token, raw) / qty;
      if (unit > 0) {
        const entry = { unit, qty, rawPrice: raw, decPrice: rawToDecimalPrice(token, raw), seller: item.seller || '' };
        gemEntries.push(entry);
        if (!gemLowestOrder || unit < gemLowestOrder.unit) {
          gemLowestOrder = entry;
        }
      }
    }
    gemEntries.sort((a, b) => a.unit - b.unit);
    const gemUnits = gemEntries.map((e) => e.unit);
    const gemLowestUnit = gemUnits.length ? gemUnits[0] : null;
    // 累计深度参考价：跳过前面累计不足 minDepthGems (默认 150 钻) 的散户零头单/钓鱼单，避免多号被 60 钻零头单带崩卖价！
    let gemDepthRefUnit = gemLowestUnit;
    if (gemEntries.length > 0) {
      let accQty = 0;
      const depthTarget = Math.max(1, Number(minDepthGems) || 150);
      gemDepthRefUnit = gemEntries[gemEntries.length - 1].unit;
      for (const e of gemEntries) {
        accQty += e.qty;
        if (accQty >= depthTarget) {
          gemDepthRefUnit = e.unit;
          break;
        }
      }
    }
    // mod v0.0.3：累计深度 5000 钻参考价（手动挂钻定价用，跳过钓鱼/砸盘小单）
    let gemDepth5000Unit = gemLowestUnit;
    if (gemEntries.length > 0) {
      let accQty5k = 0;
      gemDepth5000Unit = gemEntries[gemEntries.length - 1].unit;
      for (const e of gemEntries) {
        accQty5k += e.qty;
        if (accQty5k >= 5000) {
          gemDepth5000Unit = e.unit;
          break;
        }
      }
    }
    // 用前 3 低价中的第 2 低或中位数做防钓鱼参考（避免单个 1 钻恶意超低单把跟价拉崩）
    const gemTop3MedianUnit =
      gemUnits.length >= 3
        ? gemUnits[1]
        : gemUnits.length === 2
        ? (gemUnits[0] + gemUnits[1]) / 2
        : gemLowestUnit;

    const relicLowestByKey = {};
    for (const item of relicList || []) {
      if (!item || item.mine || item.kind !== 'relic' || item.token !== token || !item.item) continue;
      const raw = Number(item.price) || 0;
      if (raw <= 0) continue;
      const dec = rawToDecimalPrice(token, raw);
      const prev = relicLowestByKey[item.item];
      if (!prev || raw < prev.rawPrice) {
        relicLowestByKey[item.item] = { rawPrice: raw, decPrice: dec, token, seller: item.seller || '' };
      }
    }

    const cardLowestByKey = {};
    for (const item of cardList || []) {
      if (!item || item.mine || item.kind !== 'card' || item.token !== token || !item.item) continue;
      const raw = Number(item.price) || 0;
      if (raw <= 0) continue;
      const star = Math.max(1, Number(item.star) || 1);
      const key = `${item.item}:${star}`;
      const dec = rawToDecimalPrice(token, raw);
      const prev = cardLowestByKey[key];
      if (!prev || raw < prev.rawPrice) {
        cardLowestByKey[key] = { rawPrice: raw, decPrice: dec, token, star, item: item.item, seller: item.seller || '' };
      }
    }

    return {
      token,
      bemUsd: Number(bemUsd) > 0 ? Number(bemUsd) : 0,
      gemLowestUnit,
      gemDepthRefUnit,
      gemDepth5000Unit,
      gemTop3MedianUnit,
      gemLowestOrder,
      gemCompetitorCount: gemUnits.length,
      relicLowestByKey,
      cardLowestByKey
    };
  }

  // mod v0.0.3：实时地板定价。单价 = max(硬性 sanity 下限, min(深度参考价, 地板价×1.02))。
  // 旧版固定保底 0.0004 在地板跌到 0.00025 后高出市价 60%，自动单长期卖不掉——保底价配置不再钳制跟价。
  // mod v0.0.4：sanity 硬下限按币种计——USDT $0.00005/颗；BEM 0.00001 BEM/颗（bemUsd=7 时约 $0.00007，高于 $0.00005 等值 0.0000071，防 BEM 地板异常砸穿时贱卖）
  const GEM_SANITY_MIN_UNIT = { USDT: 0.00005, BEM: 0.00001 };
  function computeGemUnitPrice({ floorUnit = 0, depthRefUnit = 0, token = 'USDT' } = {}) {
    const sanity = GEM_SANITY_MIN_UNIT[token] || GEM_SANITY_MIN_UNIT.USDT;
    const floor = Number(floorUnit) > 0 ? Number(floorUnit) : 0;
    const depth = Number(depthRefUnit) > 0 ? Number(depthRefUnit) : 0;
    if (!floor && !depth) return { unit: 0, sanity, source: 'no_ref' };
    let unit;
    let source;
    if (floor && depth) {
      unit = Math.min(depth, floor * 1.02);
      source = depth <= floor * 1.02 ? 'depth_ref' : 'floor_plus2pct';
    } else if (floor) {
      unit = floor * 1.02;
      source = 'floor_plus2pct';
    } else {
      unit = depth;
      source = 'depth_ref';
    }
    if (unit < sanity) {
      unit = sanity;
      source = 'sanity_clamped';
    }
    return { unit, sanity, source, floorUnit: floor || null, depthRefUnit: depth || null };
  }

  // mod v0.0.3：手动挂钻价格保护——拟挂单价低于深度参考价 80% 时需用户确认
  function needsManualPriceConfirm(unit, depthRefUnit) {
    const u = Number(unit) || 0;
    const ref = Number(depthRefUnit) || 0;
    return u > 0 && ref > 0 && u < ref * 0.8;
  }

  // mod v0.0.3：过期圣物垃圾单清理规划——只撤挂满 24h 未成交的圣物单，每轮最多 5 单，最老的先撤
  /**
   * mod v0.0.5 求购单直卖决策：从钻求购单中挑单价最高且 >= 地板价×(1+premium%) 的一单，
   * 成交量 = min(求购剩余量, 可交易-留底)；量太小（<500）不值得占用操作则跳过。
   * bids 已归一化：{id, unit（十进制单价）, qty（剩余量）, token}
   */
  function planBidSale({ bids = [], token = 'USDT', floorUnit = 0, tradable = 0, reserveGems = 10, premiumPct = 0, minQty = 500 } = {}) {
    const avail = Math.max(0, Math.floor(Number(tradable) || 0) - Math.max(0, Number(reserveGems) || 0));
    if (avail < minQty) return { shouldSell: false, reason: 'insufficient' };
    const minUnit = Math.max(0, Number(floorUnit) || 0) * (1 + Math.max(0, Number(premiumPct) || 0) / 100);
    const cands = (bids || [])
      .filter((b) => b && b.id != null && (b.token || token) === token && Number(b.unit) > 0 && Number(b.qty) > 0)
      .filter((b) => minUnit <= 0 || Number(b.unit) >= minUnit)
      .sort((a, b) => Number(b.unit) - Number(a.unit));
    if (!cands.length) return { shouldSell: false, reason: 'no_bid_above_floor', minUnit };
    const best = cands[0];
    const qty = Math.min(Math.floor(Number(best.qty)), avail);
    if (qty < minQty) return { shouldSell: false, reason: 'bid_too_small', minUnit };
    return { shouldSell: true, bidId: best.id, unit: Number(best.unit), qty, token, estTotalDec: Number(best.unit) * qty };
  }

  function planRelicCleanup({ listings = [], nowMs = Date.now(), maxAgeMs = 86400000, maxCancel = 5, firstSeenById = {} } = {}) {
    const out = [];
    for (const li of listings || []) {
      if (!li || !li.id || li.kind !== 'relic' || li.status === 'held') continue;
      const createdAt = Number(li.at || li.createdAt || 0) || Number(firstSeenById[li.id] || li.firstSeenAt || 0);
      if (!createdAt) continue; // 年龄未知不撤（首次见到先记录，下轮再判）
      const ageMs = nowMs - createdAt;
      if (ageMs > maxAgeMs) out.push({ id: li.id, item: li.item || '', ageMs, price: li.price, token: li.token });
    }
    out.sort((a, b) => b.ageMs - a.ageMs);
    return out.slice(0, Math.max(0, Math.floor(Number(maxCancel) || 0)));
  }

  /**
   * 自动挂单卖可交易钻石规划器（铁律：绝不动绑定钻、实时贴地板定价、绝不超 30 单、避开小额 BEM 手续费向上取整坑）
   */
  function planAutoGemListing({
    enabled = false,
    manual = false,
    shelterLv = 18,
    invGem = 0,
    gemBound = 0,
    marketCfg = {},
    myListingsCount = 0,
    marketRef = null,
    nowMs = Date.now(),
    lastListAtMs = 0
  } = {}) {
    const M = F.MARKET_CFG;
    if (!manual && !enabled) return { shouldList: false, reason: 'disabled' };
    if ((Number(shelterLv) || 0) < M.MIN_SELL_HOME_LV) {
      return { shouldList: false, reason: 'sell_lv', shelterLv: Number(shelterLv) || 0, minLv: M.MIN_SELL_HOME_LV };
    }

    const token = marketCfg.sellToken === 'BEM' || marketCfg.sellToken === 'USDT' ? marketCfg.sellToken : marketCfg.token === 'USDT' ? 'USDT' : 'BEM'; // mod v0.0.4：sellToken 优先（用户币种开关），token 为兼容旧配置的镜像字段
    const maxListings = Math.max(1, Math.min(M.MAX_ACTIVE_LISTINGS, Math.floor(Number(marketCfg.maxListings) || 10)));
    if (myListingsCount >= maxListings) {
      return { shouldList: false, reason: 'max_listings', myListingsCount, maxListings };
    }

    const cooldownMs = Math.max(10000, Number(marketCfg.cooldownMs) || 15000); // mod v0.0.3：挂单冷却下限 10s（原 30s+60s 配置+jitter 拖慢出货）
    if (!manual && lastListAtMs > 0 && nowMs - lastListAtMs < cooldownMs) {
      return { shouldList: false, reason: 'cooldown', waitSec: Math.ceil((cooldownMs - (nowMs - lastListAtMs)) / 1000) };
    }

    const gems = computeTradableGems(invGem, gemBound);
    const reserveGems = 10; // mod v0.0.1：可交易钻留底固定 10 颗（绑定钻不计、不卖）
    // mod 硬性要求：每单挂卖数量固定在 1500~2000 颗，溢出累计满 1500 才挂，绝不出现小单
    const batchQty = Math.max(1500, Math.min(2000, Math.floor(Number(marketCfg.batchQty) || 1500)));
    const availableForSale = Math.max(0, gems.tradable - reserveGems);
    if (availableForSale < batchQty) {
      return {
        shouldList: false,
        reason: 'insufficient_tradable_gems',
        tradable: gems.tradable,
        bound: gems.bound,
        reserveGems,
        batchQty,
        shortfall: batchQty - availableForSale
      };
    }

    const priceMode = marketCfg.priceMode === 'fixed' ? 'fixed' : 'follow_market';
    // mod v0.0.3：floorUnitPrice 配置仅作历史参考，不再钳制跟价（地板跌破旧保底时旧逻辑把单价顶在市价上方卖不掉）
    const sanityMinUnit = GEM_SANITY_MIN_UNIT[token] || GEM_SANITY_MIN_UNIT.USDT;
    const fixedUnitPrice = Math.max(0, Number(marketCfg.fixedUnitPrice) || 0);
    const undercutPct = Math.max(0, Math.min(20, Number(marketCfg.undercutPct) || 0));
    const liveFloorUnit = Number(marketRef?.gemLowestUnit) > 0 ? Number(marketRef.gemLowestUnit) : 0;
    const depthRefUnit = Number(marketRef?.gemDepthRefUnit) > 0 ? Number(marketRef.gemDepthRefUnit) : 0;

    let chosenUnit = 0;
    let pricingSource = 'fixed';
    if (priceMode === 'follow_market') {
      if (liveFloorUnit > 0 || depthRefUnit > 0) {
        const priced = computeGemUnitPrice({ floorUnit: liveFloorUnit, depthRefUnit, token });
        chosenUnit = priced.unit * (1 - undercutPct / 100);
        if (chosenUnit < sanityMinUnit) chosenUnit = sanityMinUnit;
        pricingSource = priced.source;
      } else if (manual && fixedUnitPrice > 0) {
        chosenUnit = Math.max(sanityMinUnit, fixedUnitPrice);
        pricingSource = 'fallback_fixed';
      } else {
        return { shouldList: false, reason: 'no_market_ref' };
      }
    } else {
      if (fixedUnitPrice <= 0) return { shouldList: false, reason: 'invalid_fixed_price' };
      chosenUnit = Math.max(sanityMinUnit, fixedUnitPrice);
      pricingSource = fixedUnitPrice < sanityMinUnit ? 'sanity_clamped' : 'fixed';
    }

    // 向上取整到分，绝不因四舍五入低于 sanity 下限
    const minTotalByFloor = Math.ceil(sanityMinUnit * batchQty * 100) / 100;
    const rawTotalDec = Math.max(minTotalByFloor, Math.round(chosenUnit * batchQty * 100) / 100);
    const rawPrice = encodeMarketPrice(token, rawTotalDec);
    if (!rawPrice) {
      return { shouldList: false, reason: 'below_min_order_value', rawTotalDec, token };
    }

    const feeRaw = computeMarketFee(rawPrice, token);
    const netRaw = computeMarketNet(rawPrice, token);
    const effectiveFeeRatio = rawPrice > 0 ? feeRaw / rawPrice : 1;
    // BEM 手续费向上取整至 0.01 BEM；若单笔太小导致实际税率 > 20%，拦截提醒调大每单数量
    if (effectiveFeeRatio > 0.20) {
      return {
        shouldList: false,
        reason: 'high_fee_rounding_loss',
        effectiveFeePct: Math.round(effectiveFeeRatio * 100),
        decPrice: rawToDecimalPrice(token, rawPrice),
        token
      };
    }

    const decPrice = rawToDecimalPrice(token, rawPrice);
    return {
      shouldList: true,
      kind: 'gem',
      token,
      qty: batchQty,
      rawPrice,
      decPrice,
      displayPrice: formatMarketPrice(token, rawPrice),
      feeDec: rawToDecimalPrice(token, feeRaw),
      netDec: rawToDecimalPrice(token, netRaw),
      unitPrice: decPrice / batchQty,
      pricingSource,
      floorUnit: liveFloorUnit || null,
      depthRefUnit: depthRefUnit || null,
      reason: 'ready'
    };
  }

  /**
   * 圣物防溢出自动变现规划器：
   * - overflow5（默认最稳）：仅当某圣物达到 5/5 满层时卖 1 层（降至 4/5），防止后续 Boss/宝箱/据点掉落被系统白白吞掉！
   * - non_core：核心圣物满 5 卖 1，非核心圣物 >= 2 层即卖
   * - all_spare：所有圣物留 1 层自用，多余全卖
   * 严格要求全服有同款市场参考价且不低于保底总价，绝不瞎定价贱卖！
   */
  function planAutoRelicListing({
    enabled = false,
    manual = false,
    shelterLv = 18,
    relics = {},
    marketCfg = {},
    myListingsCount = 0,
    marketRef = null,
    nowMs = Date.now(),
    lastListAtMs = 0
  } = {}) {
    const M = F.MARKET_CFG;
    if (!manual && !enabled) return { shouldList: false, reason: 'disabled' };
    if ((Number(shelterLv) || 0) < M.MIN_SELL_HOME_LV) {
      return { shouldList: false, reason: 'sell_lv', shelterLv: Number(shelterLv) || 0, minLv: M.MIN_SELL_HOME_LV };
    }

    const token = marketCfg.sellToken === 'BEM' || marketCfg.sellToken === 'USDT' ? marketCfg.sellToken : marketCfg.token === 'USDT' ? 'USDT' : 'BEM'; // mod v0.0.4：sellToken 优先（用户币种开关），token 为兼容旧配置的镜像字段
    const maxListings = Math.max(1, Math.min(M.MAX_ACTIVE_LISTINGS, Math.floor(Number(marketCfg.maxListings) || 10)));
    if (myListingsCount >= maxListings) {
      return { shouldList: false, reason: 'max_listings', myListingsCount, maxListings };
    }

    const cooldownMs = Math.max(30000, Number(marketCfg.cooldownMs) || 180000);
    if (!manual && lastListAtMs > 0 && nowMs - lastListAtMs < cooldownMs) {
      return { shouldList: false, reason: 'cooldown' };
    }

    const policy = marketCfg.relicPolicy || 'overflow5';
    const floorRelicPrice = Math.max(0.05, Number(marketCfg.floorRelicPrice) || (token === 'USDT' ? 0.15 : 1));
    const rawRelicUndercut = marketCfg.undercutPct;
    const undercutPct = Math.max(0, Math.min(20, rawRelicUndercut != null && Number.isFinite(Number(rawRelicUndercut)) ? Number(rawRelicUndercut) : 0));
    const refMap = marketRef?.relicLowestByKey || {};

    const candidates = [];
    for (const def of F.RELICS) {
      const cnt = Math.floor(Number(relics?.[def.key]) || 0);
      if (cnt <= 0) continue;
      let eligible = false;
      if (policy === 'overflow5') eligible = cnt >= 5;
      else if (policy === 'non_core') eligible = def.coreFarm ? cnt >= 5 : cnt >= 2;
      else if (policy === 'all_spare') eligible = cnt >= 2;
      if (!eligible) continue;

      const ref = refMap[def.key];
      if (!ref || !(ref.decPrice > 0)) continue;

      const targetDec = Math.max(floorRelicPrice, Math.round(ref.decPrice * (1 - undercutPct / 100) * 100) / 100);
      const rawPrice = encodeMarketPrice(token, targetDec);
      if (!rawPrice) continue;
      const feeRaw = computeMarketFee(rawPrice, token);
      if (feeRaw / rawPrice > 0.2) continue;

      candidates.push({
        kind: 'relic',
        item: def.key,
        zh: def.zh,
        rar: def.rar,
        count: cnt,
        token,
        rawPrice,
        decPrice: rawToDecimalPrice(token, rawPrice),
        displayPrice: formatMarketPrice(token, rawPrice),
        netDec: rawToDecimalPrice(token, computeMarketNet(rawPrice, token)),
        marketRefDec: ref.decPrice
      });
    }

    if (!candidates.length) {
      return { shouldList: false, reason: 'no_eligible_relic' };
    }
    // 优先卖单价最高的溢出圣物
    candidates.sort((a, b) => b.decPrice - a.decPrice || b.rar - a.rar);
    return { shouldList: true, ...candidates[0], reason: 'ready' };
  }

  /**
   * 统计背包里所有可挂市场出售的非 VIP 闲置极品卡，并匹配全服同款同星最低市价
   */
  function evaluateSellableCards({ cards = [], squad = [], awayCardIds = [], marketRef = null, token = 'BEM' } = {}) {
    const inSquad = new Set((squad || []).map((u) => u && u.c).filter(Boolean));
    const away = new Set(Array.isArray(awayCardIds) ? awayCardIds : Array.from(awayCardIds || []));
    const refMap = marketRef?.cardLowestByKey || {};
    const out = [];
    for (const c of cards || []) {
      if (!c || !c.i || !c.t) continue;
      if (inSquad.has(c.i) || c.sell || c.v || away.has(c.i)) continue;
      const star = Math.max(1, Number(c.s) || 1);
      const uDef = F.UNITS[c.t];
      const ref = refMap[`${c.t}:${star}`] || null;
      out.push({
        id: c.i,
        type: c.t,
        zh: uDef?.zh || c.t,
        elite: uDef?.elite || 0,
        star,
        token,
        marketRefDec: ref ? ref.decPrice : null,
        marketRefRaw: ref ? ref.rawPrice : null
      });
    }
    out.sort((a, b) => (b.marketRefDec || 0) - (a.marketRefDec || 0) || b.elite - a.elite || b.star - a.star);
    return out;
  }

  /**
   * 根据实时全服行情自动计算最优挂单参数（防保底价高于市价卖不出 + 防小单 BEM 向上取整吃 20%+ 税率）
   */
  function computeSmartMarketDefaults(orderBook, token = 'BEM') {
    const tok = token === 'USDT' ? 'USDT' : 'BEM';
    const refUnit = orderBook?.gemDepthRefUnit || orderBook?.gemLowestUnit || (tok === 'USDT' ? 0.0022 : 0.00035);
    const bemUsd = Number(orderBook?.bemUsd) > 0 ? Number(orderBook.bemUsd) : 7;

    const roundUnit = (v) => Number(Math.max(0.00005, v).toFixed(v >= 0.01 ? 4 : 5));
    const floorUnitPrice = roundUnit(refUnit * 0.8);
    const fixedUnitPrice = roundUnit(refUnit);

    // 目标每单总价 >= 0.30 BEM (税率 <= 13.5%) 或 USDT 200~300 钻高频甜点（$0.003 时 250 钻=$0.75，行情回落至 $0.0008 时封顶 300 钻=$0.24、税率 12.5%，不撑爆到 1000 钻卡住周转）
    const minOrderValue = tok === 'USDT' ? 0.75 : 0.3;
    const rawQty = Math.ceil(minOrderValue / Math.max(0.00005, refUnit) / 50) * 50;
    // mod 硬性要求：每单 1500~2000 颗（原版 USDT 上限 300 颗小单已废除）
    const maxBatch = 2000;
    const batchQty = Math.max(1500, Math.min(maxBatch, rawQty));

    // 圣物保底总价按约 $1.00 USDT 等值换算
    const floorRelicPrice = tok === 'USDT' ? 0.8 : Math.max(0.1, Number((1.0 / bemUsd).toFixed(2)));

    return {
      token: tok,
      priceMode: 'follow_market',
      undercutPct: 0, // 默认 0% 平价排队，彻底杜绝多号/朋友间互相砸盘卷地板！
      floorUnitPrice,
      fixedUnitPrice,
      reserveGems: 10, // mod v0.0.1：留底固定 10 颗
      batchQty,
      maxListings: 10,
      relicPolicy: 'overflow5',
      floorRelicPrice
    };
  }

  /**
   * 市场防压价自动撤单重挂规划器：
   *  - 仅检查未锁单 (status !== 'held') 且挂出时长 >= repriceMinAgeMs (默认 15 分钟) 的我方挂单；
   *  - 若对手最低价明显低于我方单价 (>0.5%) 且重挂价依然 >= 保底价，返回 { shouldReprice: true, cancelId, ... }；
   *  - 严格限频 (默认每次撤单重挂间隔 >= 10 分钟)，杜绝频繁撤单触发服务端限流。
   */
  function planMarketReprice({
    enabled = false,
    myListings = [],
    marketRef = null,
    marketCfg = {},
    nowMs = Date.now(),
    lastRepriceAtMs = 0
  } = {}) {
    if (!enabled || !Array.isArray(myListings) || !myListings.length || !marketRef) {
      return { shouldReprice: false, reason: 'disabled_or_empty' };
    }
    const cooldownMs = Math.max(120000, Number(marketCfg.repriceCooldownMs) || 600000);
    if (lastRepriceAtMs > 0 && nowMs - lastRepriceAtMs < cooldownMs) {
      return { shouldReprice: false, reason: 'cooldown' };
    }
    const minAgeMs = Math.max(60000, Number(marketCfg.repriceMinAgeMs) || 900000); // 默认 15 分钟
    const token = marketCfg.sellToken === 'BEM' || marketCfg.sellToken === 'USDT' ? marketCfg.sellToken : marketCfg.token === 'USDT' ? 'USDT' : 'BEM'; // mod v0.0.4：sellToken 优先（用户币种开关），token 为兼容旧配置的镜像字段
    const rawUndercut = marketCfg.undercutPct;
    const undercutPct = Math.max(0, Math.min(20, rawUndercut != null && Number.isFinite(Number(rawUndercut)) ? Number(rawUndercut) : 0));
    const sanityMinUnit = GEM_SANITY_MIN_UNIT[token] || GEM_SANITY_MIN_UNIT.USDT;
    const floorRelicPrice = Math.max(0.05, Number(marketCfg.floorRelicPrice) || (token === 'USDT' ? 0.8 : 0.14));

    const gemCompRef = marketRef.gemDepthRefUnit || marketRef.gemLowestUnit || 0;
    const liveFloorUnit = Number(marketRef.gemLowestUnit) > 0 ? Number(marketRef.gemLowestUnit) : 0;
    for (const li of myListings) {
      if (!li || !li.id || li.status === 'held' || li.token !== token) continue;
      const createdAt = Number(li.at || li.createdAt || li.firstSeenAt || 0);
      const ageMs = createdAt > 0 ? nowMs - createdAt : null; // null=年龄未知（旧单无时间戳）
      if (ageMs !== null && ageMs < minAgeMs) continue;

      if (li.kind === 'gem' && li.qty > 0 && gemCompRef > 0) {
        const myUnit = rawToDecimalPrice(token, li.price) / li.qty;
        const compUnit = gemCompRef;
        // mod v0.0.3 双触发：①挂满 30 分钟且高出实时地板 >20%（地板暴跌后旧单滞销）；
        // ②深度参考价低于我方 >1.5%（原防压价）。重挂价走实时地板定价，不再被旧保底价钳住。
        const staleAboveFloor = liveFloorUnit > 0 && myUnit > liveFloorUnit * 1.2 && (ageMs === null || ageMs >= 1800000);
        if (staleAboveFloor || myUnit > compUnit * 1.015) {
          const priced = computeGemUnitPrice({ floorUnit: liveFloorUnit, depthRefUnit: compUnit, token });
          const targetUnit = Math.max(sanityMinUnit, priced.unit * (1 - undercutPct / 100));
          // 只有重挂后的目标单价确实低于我方现价 >= 1% 才值得撤单重挂
          if (targetUnit < myUnit * 0.99) {
            const newRaw = encodeMarketPrice(token, Math.max(sanityMinUnit * li.qty, targetUnit * li.qty));
            if (newRaw && newRaw < li.price && computeMarketFee(newRaw, token) / newRaw <= 0.2) {
              return {
                shouldReprice: true,
                cancelId: li.id,
                kind: 'gem',
                qty: li.qty,
                token,
                oldUnit: myUnit,
                compUnit,
                newUnit: rawToDecimalPrice(token, newRaw) / li.qty,
                newRawPrice: newRaw
              };
            }
          }
        }
      } else if (li.kind === 'relic' && li.item) {
        const comp = marketRef.relicLowestByKey?.[li.item];
        if (comp && comp.decPrice > 0) {
          const myDec = rawToDecimalPrice(token, li.price);
          if (myDec > comp.decPrice * 1.005) {
            const targetDec = Math.max(floorRelicPrice, Math.round(comp.decPrice * (1 - undercutPct / 100) * 100) / 100);
            const newRaw = encodeMarketPrice(token, targetDec);
            if (newRaw && newRaw < li.price && computeMarketFee(newRaw, token) / newRaw <= 0.2) {
              return {
                shouldReprice: true,
                cancelId: li.id,
                kind: 'relic',
                item: li.item,
                zh: F.RELIC_MAP?.[li.item]?.zh || li.item,
                token,
                oldDec: myDec,
                compDec: comp.decPrice,
                newDec: rawToDecimalPrice(token, newRaw),
                newRawPrice: newRaw
              };
            }
          }
        }
      }
    }
    return { shouldReprice: false, reason: 'already_competitive' };
  }

  /**
   * 挑选大地图空闲「极品矿绿洲」(oa_gem)：
   *  - 源码规则：每人同时只能占 1 处极品矿绿洲；工人(worker)采集效率是普通兵 3 倍！
   *  - 仅在未占领任何极品矿绿洲、且无在途采集行军时派兵占领（优先高等级，其次离城最近）。
   */
  function selectBestGemOasis({ oases = [], marches = [], myCity = null, myId = null, squad = [] } = {}) {
    if (!myCity || !Array.isArray(oases) || !oases.length) return { ok: false, reason: 'no_data' };
    const holdingGem = oases.some((o) => o && o.kind === 'gem' && o.holder && o.holder.id === myId);
    if (holdingGem) return { ok: false, reason: 'already_holding_gem_oasis' };
    const gathering = (marches || []).some((m) => m && m.userId === myId && m.kind === 'gather' && m.state !== 'done');
    if (gathering) return { ok: false, reason: 'gather_march_active' };

    const freeGemOases = oases
      .filter((o) => o && o.kind === 'gem' && !o.holder)
      .map((o) => ({
        ...o,
        dist: Math.hypot((o.x || 0) - (myCity.x || 0), (o.y || 0) - (myCity.y || 0))
      }))
      .sort((a, b) => (b.lv || 1) - (a.lv || 1) || a.dist - b.dist);

    if (!freeGemOases.length) return { ok: false, reason: 'no_free_gem_oasis' };

    // 优先派 1~4 只闲置矿工(3倍采集速度！保留至少 4 名矿工在家挖本地钻矿)；若矿工不足则派 1 只低阶弓箭手/弯刀兵
    const workers = (squad || []).filter((u) => u && u.t === 'worker').length;
    let army = null;
    if (workers >= 5) {
      const sendW = workers >= 12 ? Math.min(4, workers - 10) : Math.min(2, workers - 4);
      army = [{ t: 'worker', n: Math.max(1, sendW) }];
    } else {
      for (const fallback of ['archer', 'sword', 'shield']) {
        const cnt = (squad || []).filter((u) => u && u.t === fallback && !u.c).length;
        if (cnt >= 1) {
          army = [{ t: fallback, n: 1 }];
          break;
        }
      }
    }
    if (!army) return { ok: false, reason: 'no_idle_unit' };

    return { ok: true, oasis: freeGemOases[0], army };
  }

  /**
   * 挑选大地图可截击的敌方商队（每日免费 3 次，稳抢 40% 金币 + 可交易极品矿）：
   *  - 仅选非自己、非盟友、未被截过 (!robbed)、无人锁定 (!locked)、且赶得到目的地前拦截的商队；
   *  - 优先选携带可交易钻最多且距离最近的商队。
   */
  function selectRobbableCaravan({
    marches = [],
    myCity = null,
    myId = null,
    myAllianceId = null,
    dayStats = {},
    shelterLv = 0,
    nowMs = Date.now()
  } = {}) {
    if (shelterLv < F.CARAVAN_MIN_HOME_LV) return { ok: false, reason: 'home_lv_below_12' };
    if (!myCity) return { ok: false, reason: 'no_city' };
    const robbed = Number(dayStats?.rob) || 0;
    const robMax = Number(dayStats?.robMax) || 3;
    if (robbed >= robMax) return { ok: false, reason: 'daily_rob_limit' };

    const myAttacking = (marches || []).some((m) => m && m.userId === myId && m.kind === 'attack' && m.state !== 'done');
    if (myAttacking) return { ok: false, reason: 'attack_march_busy' };

    const candidates = [];
    for (const m of marches || []) {
      if (!m || m.kind !== 'caravan' || m.state !== 'move') continue;
      if (m.robbed || m.locked) continue;
      if (m.userId === myId) continue;
      if (myAllianceId && m.allianceId && m.allianceId === myAllianceId) continue;
      const gemLoot = Number(m.goods?.gem) || 0;
      if (gemLoot < 2) continue;

      const dist = Math.hypot((m.toX || 0) - (myCity.x || 0), (m.toY || 0) - (myCity.y || 0));
      const travelMs = Math.max(5, Math.min(150, dist * 0.5)) * 1000;
      const arriveAt = Number(m.arriveAt) || 0;
      // 必须比商队到站至少早 10 秒赶到（避开 caravan_far 报错）
      if (arriveAt - nowMs <= travelMs + 10000) continue;

      candidates.push({
        march: m,
        gemLoot,
        goldLoot: Number(m.goods?.gold) || 0,
        estGemSteal: Math.max(1, Math.floor(gemLoot * F.CARAVAN_ROB_STEAL_RATIO)),
        dist
      });
    }
    if (!candidates.length) return { ok: false, reason: 'no_catchable_caravan' };
    candidates.sort((a, b) => b.gemLoot - a.gemLoot || a.dist - b.dist);
    return { ok: true, ...candidates[0] };
  }

  /**
   * 评估大地图世界首领 (wboss) 是否可立即参战白嫖极品矿 + 圣物排名奖励
   */
  function evaluateWorldBossParticipation({
    wbossData = null,
    phase = 'day',
    down = false,
    arena = null,
    heroHpPct = 1,
    combatAllies = 0
  } = {}) {
    if (!wbossData || !wbossData.wboss) return { shouldFight: false, reason: 'no_data' };
    const wb = wbossData.wboss;
    if (wb.state !== 'live' || (Number(wb.hp) || 0) <= 0) return { shouldFight: false, reason: 'not_live' };
    const leftFights = Number(wbossData.left) || 0;
    if (leftFights <= 0) return { shouldFight: false, reason: 'no_daily_left' };
    if (phase !== 'day' || down || arena) return { shouldFight: false, reason: 'busy_or_night' };
    if (heroHpPct < 0.72 || combatAllies < 2) return { shouldFight: false, reason: 'low_readiness' };
    return {
      shouldFight: true,
      leftFights,
      hp: wb.hp,
      max: wb.max,
      arg: { id: 'world', lv: 0, hp: wb.hp, max: wb.max }
    };
  }

  /**
   * 实时智能推荐引擎：结合当前老家等级、箭塔数、矿工数、双图解锁、可交易/绑定钻、圣物满层与闲置极品卡，
   * 给出「此刻最优模式（🚀 智能冲级 vs 💰 赚钱打金）」与「最紧迫的变现行动提醒」。
   */
  function recommendModeAndActions({
    shelterLv = 0,
    barracksLv = 0,
    workers = 0,
    unlockedCount = 1,
    invGem = 0,
    gemBound = 0,
    relics = {},
    cards = [],
    squad = [],
    awayCardIds = [],
    currentPresetMode = 'smart',
    marketCfg = {}
  } = {}) {
    const info = F.shelterInfo(shelterLv);
    const towers = info.towers || 0;
    const gems = computeTradableGems(invGem, gemBound);
    const overflowRelics = F.RELICS.filter((r) => Math.floor(Number(relics?.[r.key]) || 0) >= 5).length;
    const sellableCards = evaluateSellableCards({ cards, squad, awayCardIds }).length;

    let recommendedPreset = 'smart';
    let modeLabel = '🚀 智能冲级';
    let reason = '';

    if (unlockedCount < 2) {
      recommendedPreset = 'smart';
      modeLabel = '🚀 智能冲级';
      reason = '先升至 Lv.6 并出村解锁【草地】，开放双图刷钻与全天候矿工';
    } else if (towers < 1) {
      recommendedPreset = 'smart';
      modeLabel = '🚀 智能冲级';
      reason = '先冲至 Lv.11 解锁箭塔通宵采集，挂机效率直接翻倍';
    } else if (shelterLv < F.CARAVAN_MIN_HOME_LV) {
      recommendedPreset = 'smart';
      modeLabel = '🚀 智能冲级';
      reason = '仅差 1 级（Lv.12）解锁每日 2 趟最远商队稳赚可交易钻，先冲完';
    } else if (workers < 4 || barracksLv < 3) {
      recommendedPreset = 'smart';
      modeLabel = '🚀 智能冲级';
      reason = `先补齐至少 4 名无敌矿工（当前 ${workers}）与基础兵营，再转打金收益最高`;
    } else if (shelterLv < F.MARKET_CFG.MIN_SELL_HOME_LV) {
      recommendedPreset = 'smart';
      modeLabel = '🚀 智能冲级';
      reason = `交易市场需老家 Lv.${F.MARKET_CFG.MIN_SELL_HOME_LV} 才能挂卖单（还差 ${F.MARKET_CFG.MIN_SELL_HOME_LV - shelterLv} 级），先在高倍率图全力冲 18 级！`;
    } else {
      recommendedPreset = 'goldfarm';
      modeLabel = '💰 赚钱打金';
      reason =
        towers >= 2
          ? `Lv.${shelterLv} 市场已开+${towers}塔+双商队成型！锁沙漠⇄草地秒刷可交易钻并防乱花`
          : `Lv.${shelterLv} 市场已开！可切赚钱打金高速刷可交易钻变现`;
    }

    const reserveGems = Math.max(0, Math.floor(Number(marketCfg.reserveGems ?? 80)));
    const batchQty = Math.max(1500, Math.floor(Number(marketCfg.batchQty ?? 1500)));
    const canSellMarket = shelterLv >= F.MARKET_CFG.MIN_SELL_HOME_LV;
    let actionTip = null;
    if (!canSellMarket && (marketCfg.autoSellGem || marketCfg.autoSellRelic)) {
      actionTip = {
        text: `🔒 距解锁市场挂卖还差 ${F.MARKET_CFG.MIN_SELL_HOME_LV - shelterLv} 级，达 Lv.${F.MARKET_CFG.MIN_SELL_HOME_LV} 后自动开卖`,
        target: 'market'
      };
    } else if (canSellMarket && overflowRelics > 0 && !marketCfg.autoSellRelic) {
      actionTip = {
        text: `🏺 有 ${overflowRelics} 种圣物满 5/5 层，去市场卖 1 层防掉落溢出`,
        target: 'market'
      };
    } else if (gems.bound >= F.GACHA_PACKS[20]) {
      actionTip = {
        text: `🎲 绑定钻已有 ${gems.bound} 颗（≥850），可去军营 20 连抽洗成可卖卡`,
        target: 'gacha'
      };
    } else if (canSellMarket && gems.tradable >= reserveGems + batchQty && !marketCfg.autoSellGem) {
      actionTip = {
        text: `💎 可交易钻已有 ${gems.tradable} 颗，去市场挂单即可变现`,
        target: 'market'
      };
    } else if (canSellMarket && sellableCards > 0) {
      actionTip = {
        text: `🃏 有 ${sellableCards} 张闲置极品卡可在市场一键市价挂单`,
        target: 'market'
      };
    } else if (canSellMarket && currentPresetMode === 'goldfarm' && !marketCfg.protectTradableGems) {
      actionTip = {
        text: '🛡 建议勾选「保护可交易钻」，避免升级/招兵烧掉可卖钻',
        target: 'market'
      };
    }

    return {
      recommendedPreset,
      modeLabel,
      reason:
        currentPresetMode === 'auto'
          ? recommendedPreset === 'goldfarm'
            ? `🤖 一条龙自动托管 · 已自动转入打金刷钻 + 全动态市场变现（${reason}）`
            : `🤖 一条龙自动托管 · 当前自动冲级中，达标后无缝转打金与市场变现（${reason}）`
          : reason,
      alreadyOptimal: currentPresetMode === 'auto' || currentPresetMode === recommendedPreset,
      actionTip: currentPresetMode === 'auto' ? null : actionTip,
      metrics: {
        towers,
        tradableGems: gems.tradable,
        boundGems: gems.bound,
        overflowRelics,
        sellableCards
      }
    };
  }

  /**
   * 双模式阶段判定（v6.0.0 精简架构：仅保留「升级 smart」与「打金 goldfarm」）：
   *  - 'smart' (升级)：始终全力冲级，绝不锁 Lv.18、绝不自动切打金；
   *  - 'goldfarm' (打金，兼容旧版 'auto')：Lv.0-17 自动在保护可交易钻前提下速冲发育 (goldfarm_prep)，
   *    达到 Lv.18 + 双图 + 4 矿工后自动进入锁级刷钻 + 全动态 USDT 市场变现 (goldfarm_live)。
   */
  function resolveEffectivePreset({
    presetMode = 'goldfarm',
    shelterLv = 0,
    barracksLv = 0,
    workers = 0,
    unlockedCount = 1
  } = {}) {
    const normalized = presetMode === 'auto' ? 'goldfarm' : presetMode === 'assist' ? 'smart' : presetMode;
    if (normalized !== 'goldfarm') {
      return {
        effectiveMode: 'smart',
        isAutoManaged: false,
        stageTag: 'smart',
        reason: '全力冲级模式：持续升级老家/兵营/武器并推进主线与高阶新图'
      };
    }
    const rec = recommendModeAndActions({
      shelterLv,
      barracksLv,
      workers,
      unlockedCount,
      currentPresetMode: 'goldfarm'
    });
    const isLiveGoldfarm = rec.recommendedPreset === 'goldfarm';
    return {
      effectiveMode: isLiveGoldfarm ? 'goldfarm' : 'smart',
      isAutoManaged: true,
      stageTag: isLiveGoldfarm ? 'goldfarm_live' : 'goldfarm_prep',
      reason: rec.reason
    };
  }

  /**
   * 冲级模式动态安全留底计算器：
   *  - 实时按当前老家/武器/兵营等级估算「未来 2 级老家 + 2 级武器 + 1 级兵营 + 招兵应急」所需钻石，并加 8% 安全余量、向上取整到 50 钻（最低 400 钻）；
   *  - 确保冲级号在自动卖掉溢余可交易钻的同时，绝不耽误 1 秒升级或锻造！
   */
  function computeSmartGemReserve({ shelterLv = 0, weaponIdx = 0, barracksLv = 0 } = {}) {
    // mod v0.0.1：自动升级已默认关闭，可交易钻留底固定 10 颗，其余全部可卖（绑定钻单独计算、永不挂单）
    void shelterLv; void weaponIdx; void barracksLv;
    return 10;
  }

  /**
   * 全动态市场参数校准引擎（支持打金 goldfarm 与冲级 smart 溢余变现双模式）：
   *  - 严格尊重当前结算币种（默认锁定流动性最高的 USDT），绝不擅自跨币种切换导致有价无市或余额分散凑不够提现门槛；
   *  - mod v0.0.3 实时地板定价：单价 = max(sanity 硬下限 USDT 0.00005/钻，min(深度参考价，地板价×1.02))，地板暴跌时自动跟价不积压死单；
   *  - 打金模式 (goldfarm)：护钻锁级、0 留底、最多 10 单、全开卖钻/卖圣物/卖卡/20连抽；
   *  - 冲级模式 (smart)：不护钻不锁级、按当前等级动态留底 (computeSmartGemReserve)、单号最多同时挂 1 单平滑出货不砸盘，仅自动卖溢余钻与防压价重挂。
   */
  function computeDynamicMarketConfig({
    orderBook = null,
    orderBookUsdt = null,
    orderBookBem = null,
    bemUsd = 7,
    currentCfg = {},
    presetMode = 'goldfarm',
    shelterLv = 0,
    weaponIdx = 0,
    barracksLv = 0
  } = {}) {
    const chosenToken = currentCfg?.sellToken === 'BEM' || currentCfg?.sellToken === 'USDT' ? currentCfg.sellToken : currentCfg?.token === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4：动态校准尊重 sellToken，绝不擅自切币种
    const chosenBook = orderBook || (chosenToken === 'BEM' ? orderBookBem : orderBookUsdt);
    const rate = Number(bemUsd) > 0 ? Number(bemUsd) : Number(chosenBook?.bemUsd) || 7;

    const base = computeSmartMarketDefaults(chosenBook || { bemUsd: rate }, chosenToken);
    // mod v0.0.3：废除 0.0004 硬保底（地板跌到 0.00025 后自动单高出市价 60% 卖不掉），
    // 改实时地板定价：单价 = max(sanity 下限, min(深度参考, 地板×1.02))
    const sanityMin = GEM_SANITY_MIN_UNIT[chosenToken] || GEM_SANITY_MIN_UNIT.USDT;
    const liveFloorUnit = Number(chosenBook?.gemLowestUnit) > 0 ? Number(chosenBook.gemLowestUnit) : 0;
    const depthRefUnit = Number(chosenBook?.gemDepthRefUnit) > 0 ? Number(chosenBook.gemDepthRefUnit) : 0;
    const priced = computeGemUnitPrice({ floorUnit: liveFloorUnit, depthRefUnit, token: chosenToken });
    const roundUnit = (v) => Number(Math.max(sanityMin, v).toFixed(v >= 0.01 ? 4 : 6));
    const floorUnitPrice = roundUnit(liveFloorUnit || base.floorUnitPrice);
    const fixedUnitPrice = roundUnit(priced.unit > 0 ? priced.unit : base.fixedUnitPrice);
    const isSmart = presetMode === 'smart';
    const keepBool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);

    return {
      ...currentCfg,
      dynamicAuto: keepBool(currentCfg?.dynamicAuto, true),
      autoSellGem: keepBool(currentCfg?.autoSellGem, true),
      autoSellRelic: keepBool(currentCfg?.autoSellRelic, !isSmart),
      autoSellCard: keepBool(currentCfg?.autoSellCard, !isSmart),
      autoGacha20: false, // mod v0.0.1：自动抽卡关闭，动态校准不得打开
      autoReprice: keepBool(currentCfg?.autoReprice, true),
      autoCleanRelicListings: keepBool(currentCfg?.autoCleanRelicListings, true), // mod v0.0.3：过期圣物单自动清理默认开
      protectTradableGems: keepBool(currentCfg?.protectTradableGems, !isSmart),
      sellToken: chosenToken, // mod v0.0.4：与 token 同步写回，用户开关不被校准冲掉
      token: chosenToken,
      priceMode: 'follow_market',
      undercutPct: 0, // 全员 0% 平价排队防互卷砸盘
      repriceMinAgeMin: 8, // mod：被压价后更快撤单重挂（原 15 分钟）；高出地板 >20% 的旧单另有 30 分钟触发线
      repriceCooldownMs: 600000, // mod v0.0.3：改价限频 >=10 分钟、每轮最多 1 单
      cooldownMs: 15000, // mod v0.0.3：挂单冷却 60s -> 15s，溢出满 1500 快速补满 3 槽
      liveFloorUnit: liveFloorUnit || null,
      chosenUnitPrice: priced.unit > 0 ? priced.unit : null,
      floorUnitPrice,
      fixedUnitPrice,
      reserveGems: 10, // mod v0.0.1：双模式留底固定 10 颗
      batchQty: base.batchQty,
      maxListings: isSmart ? 3 : 10, // mod：smart 同时挂 3 单（原 1 单）消化溢出钻囤积
      relicPolicy: 'overflow5',
      floorRelicPrice: base.floorRelicPrice
    };
  }

  /**
   * 按老家等级、箭塔解锁状态与主线进度生成当前阶段最优策略（供智能阶段模式 & 面板引导展示）
   */
  function resolveStageStrategy({
    shelterLv = 0,
    questMain = 0,
    currentCh = 0,
    barracksLv = 0,
    squad = [],
    squadCap = 0
  } = {}) {
    const stage = F.getGrowthStage(shelterLv);
    const maps = resolveDefaultDayNightChapters({ shelterLv, questMain, currentCh });
    const archerCount = (squad || []).filter((u) => u && u.t === 'archer').length;
    const workerCount = (squad || []).filter((u) => u && u.t === 'worker').length;
    const hasOpenSlot = (squad || []).length < squadCap;
    const towerInfo = F.shelterInfo(shelterLv);
    const hasArrowTowers = (towerInfo.towers || 0) > 0; // 老家 Lv.11 才解锁第一座箭塔

    const shouldSeamlessSwitch = maps.unlockedCount >= 2;
    const shouldNightGather = maps.unlockedCount >= 2 && hasArrowTowers;
    const shouldSendMiners = shelterLv >= 6;
    const shouldRunCaravan = shelterLv >= F.CARAVAN_MIN_HOME_LV;
    // 在 Lv.12+ 商队开放或兵营 >= 2 级准备过渡时，若弓箭手不足 2 只且有空位，优先补够 2 只商队炮灰弓箭手
    const needCaravanFodder = shelterLv >= 10 && barracksLv >= 2 && archerCount < 2 && hasOpenSlot;

    return {
      stage,
      ...maps,
      towers: towerInfo.towers || 0,
      hasArrowTowers,
      archerCount,
      workerCount,
      shouldSeamlessSwitch,
      shouldNightGather,
      shouldSendMiners,
      shouldRunCaravan,
      needCaravanFodder
    };
  }

  return {
    TIER_PRIORITY,
    ALLOWED_CARAVAN_FODDER,
    getResourceTier,
    getResourcePriority,
    dist2D,
    normalizeAngle,
    isInsideCamp,
    isInGate,
    isInGatePillarZone,
    simulateGameMoveStep,
    planGateWaypoint,
    computeReturnEtaSeconds,
    getUnclearedPosts,
    isNearUnclearedPost,
    applyPostAvoidance,
    steerAroundObstacles,
    updateGatherStall,
    planOptimalGemTour,
    selectGatherTarget,
    findDriveByNode,
    isBossEnemy,
    isRangedThreat,
    selectFieldEnemy,
    selectNightTarget,
    computeProjectileDodge,
    decideCombatAction,
    evaluateNightCombatStance,
    planWallInterceptPoint,
    planChapterAndNightTransition,
    evaluateWallState,
    shouldEmergencyWorldEscape,
    planCampUpgrades,
    computeUpgradeNeedWeights,
    planSmartHiring,
    canForgeWeaponSafely,
    computeTargetWorkerCount,
    evaluateCampErrands,
    planEliteDeploy,
    planHarvestResetCycle,
    estimateOutpostCombat,
    isOutpostOnFailCooldown,
    shouldDisengageOutpost,
    evaluateOutpostClear,
    resolveQuestDirective,
    computeArenaKiteVector,
    selectWorldBoss,
    selectWorldBossHuntTarget,
    selectLowPowerCity,
    selectFarthestCaravanPost,
    evaluateCaravanDispatch,
    resolveDefaultDayNightChapters,
    resolveStageStrategy,
    computeMarketFee,
    computeMarketNet,
    rawToDecimalPrice,
    formatMarketPrice,
    formatUnitPrice,
    encodeMarketPrice,
    computeTradableGems,
    analyzeMarketOrderBook,
    computeGemUnitPrice,
    needsManualPriceConfirm,
    planRelicCleanup,
    planBidSale,
    planAutoGemListing,
    planAutoRelicListing,
    evaluateSellableCards,
    computeSmartMarketDefaults,
    planMarketReprice,
    selectBestGemOasis,
    selectRobbableCaravan,
    evaluateWorldBossParticipation,
    recommendModeAndActions,
    resolveEffectivePreset,
    computeSmartGemReserve,
    computeDynamicMarketConfig
  };
});


// === autopilot.js ===
/**
 * Suncrown (烈日王城) 主运行期引擎与控制面板 (world: "MAIN")
 * 架构：生命周期阶段预设 (Lv.0-5 / Lv.6-11 / Lv.12-20 / Lv.21+) + 实时状态驱动。
 * 严格零作弊：
 *  - 仅通过只读 Object.assign 钩子捕获原生 game / hud / world / net 实例；
 *  - 仅通过标准 KeyboardEvent (W/A/S/D + Space) 驱动角色移动与攻击；
 *  - 营地建设、切图、大地图、商队与领奖仅调用游戏原生 HUD / Game / Net 方法。
 */
(function (root, factory) {
  const F = typeof module === 'object' && module.exports ? require('./formulas') : root.__SC_FORMULAS__;
  const N = typeof module === 'object' && module.exports ? require('./nav') : root.__SC_NAV__;
  const P = typeof module === 'object' && module.exports ? require('./planner') : root.__SC_PLANNER__;
  const api = factory(F, N, P, root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.__SC_AUTOPILOT__ = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (F, N, P, root) {
  'use strict';

  const DEFAULT_CONFIG = {
    version: 48, // mod v0.0.5：融合模式+打金补大怪+防封默认生效，升版触发一次预设重应用（保留 sellToken 等用户选择）
    enabled: false,
    presetMode: 'fusion', // mod v0.0.5 三模式：'fusion' (⚡ 融合：低图刷钻+绑定钻升级并行，默认) | 'smart' (🚀 升级) | 'goldfarm' (💰 打金锁级)
    autoUpgrade: false, // mod v0.0.1：全量自动升级开关（可动用可交易钻），默认关
    autoUpgradeBoundOnly: true, // mod v0.0.2：仅绑定钻自动升级默认开——绑定钻够付钻耗才升老家/建筑/武器/兵营，可交易钻不动
    // 采集设置
    gather: {
      chest: true,
      gem: true,
      crate: true,
      tree: true,
      rock: true,
      gold: true,
      palm: true,
      hungerThreshold: 38,
      safePostRadius: 22.5,
      pauseOnPostCombat: true,
      autoClearPosts: true
    },
    // 切图与守夜设置
    chapterSwitch: {
      seamlessMode: true,
      harvestCycle: false,
      autoSelectMaps: true,
      dayCh: 3,
      nightCh: 2,
      nightCollectRadius: 24,
      nightSweepHighValue: true,
      forceNightGatherWithoutTowers: false,
      seamlessBufferSec: 2.5,
      returnHomeBeforeSec: 4
    },
    // 围墙与避险（默认按老家最大血量 55% 百分比，破墙自动 +10%；白天有闲余木石先冲建筑）
    wall: {
      autoRepair: true,
      usePctThreshold: true,
      repairThresholdPct: 0.55,
      repairThreshold: 1000,
      maxRepairsPerNight: 3
    },
    // 营地建造优先级
    camp: {
      upgradeShelter: true,
      upgradeBarracks: true,
      upgradeWeapon: true,
      upgradeStore: true,
      upgradeMine: true,
      autoSendMiners: true,
      autoNftCollect: true,
      autoDeployElites: true,
      autoHire: true,
      hireUnit: 'archer',
      allowGemHire: true
    },
    // 自动跑商队
    caravan: {
      enabled: true,
      unit: 'archer'
    },
    // 白天大地图大怪、世界首领、绿洲、截商队与攻城
    world: {
      bossMode: 'quest', // 'off' | 'quest' | 'always' | 'hunt' (全图抢高阶大怪刷钻流)
      bossCampWorld: true,
      bossLevelOffset: 0,
      bossHuntMinLv: 0, // 0=按老家等级自动(Lv.32+默认Lv.7+)；可手动指定 1~10
      alliancePolicy: 'join_or_create', // 'join_or_create' | 'join' | 'create' | 'off'
      autoWorldBoss: true, // mod v0.0.5：默认开（轮询 30s），世界首领奖励钻不放弃
      bossHuntInGoldfarm: true, // mod v0.0.5：打金/融合模式也开大怪 hunt（原版强制关，40 场/时配额全放弃）；关掉则回原版行为
      bossHuntCombatReserve: 6, // mod v0.0.5：打金/融合保留战斗兵数（其余人口给矿工），可调 4~10
      autoGemOasis: true, // 自动派闲置矿工/兵占领空闲极品矿绿洲
      autoRobCaravan: true, // 每日免费 3 次自动截敌方商队白抢 40% 金币+可交易钻
      raidEnabled: false,
      raidMaxRatio: 0.65,
      raidExcludeMage: true
    },
    // 自动领奖（主线 / 日常 / 签到 / 战令 / VIP / 周榜 / 联盟与王城礼物）
    claims: {
      autoQuest: true,
      autoSign: true,
      autoPass: true,
      autoVip: true,
      autoWeekly: true,
      autoAllyGifts: true
    },
    // 交易市场与打金变现设置（一条龙模式达 Lv.18 后全动态自动接管；严格保底防贱卖）
    market: {
      dynamicAuto: false, // 开启后随全服实时盘口自动比价择优币种并动态校准保底价/每单钻数
      autoSellGem: false,
      autoSellRelic: false,
      autoSellCard: false, // 自动把闲置非VIP可交易极品卡按全服参考价挂单变现
      autoGacha20: false, // 绑定钻攒满 850 颗自动 20 连抽洗可卖极品卡（严禁动用可交易钻）
      autoReprice: false, // 挂单被压价超时后自动撤单重挂到第一名（mod v0.0.3：实时地板定价，高出地板>20%满30分钟也触发）
      autoCleanRelicListings: true, // mod v0.0.3：自动撤掉挂满 24h 未成交的圣物垃圾单（每 10 分钟最多撤 5 单）
      repriceMinAgeMin: 15, // 至少挂满多少分钟未成交且被压价才撤单重挂
      protectTradableGems: false,
      sellToken: 'USDT', // mod v0.0.4：挂单币种开关（钻/圣物/卡自动挂+手动挂钻+改价），'USDT' 默认 | 'BEM'；面板市场页切换，逐号独立
      token: 'USDT', // mod v0.0.4：sellToken 的镜像字段（兼容旧逻辑），始终与 sellToken 同步；'USDT' | 'BEM'
      priceMode: 'follow_market', // 'follow_market' | 'fixed'
      undercutPct: 0, // 跟全服真实深度价压低百分比 (默认 0% 平价排队，杜绝多号/朋友间互相砸盘卷地板)
      floorUnitPrice: 0.0002, // mod v0.0.5：保底价默认 0.0002（原版 0.0004 高于市价卖不掉）；自动定价实时贴地板，此值仅作求购单/手动参考下限
      autoSellToBids: false, // mod v0.0.5：自动卖给求购单（实验开关，接口确认前默认关）
      bidMinPremiumPct: 0, // mod v0.0.5：求购单成交价须 >= 地板价×(1+此%/100)
      fixedUnitPrice: 0.0009, // 固定单价模式或全服无参考价时的单价
      reserveGems: 10, // mod v0.0.1：留底可交易钻石固定 10 颗（不卖）
      batchQty: 2000, // mod v0.0.5：默认每单 2000 颗（1500~2000，防封参数差异化会在此基础上按号偏移）
      maxListings: 10, // 最多同时在售挂单数（服务端硬上限 30）
      relicPolicy: 'overflow5', // 'overflow5' | 'non_core' | 'all_spare'
      floorRelicPrice: 0.15, // 每层圣物保底总价（0.15 BEM ≈ $1.05）
      cooldownMs: 15000 // mod v0.0.3：挂单冷却 15s（原 60s+jitter），溢出满 1500 快速补满 3 槽
    },
    // mod v0.0.5 防封：行为抖动/错峰休息/参数差异化（默认开、强度保守）
    antiBan: {
      enabled: true, // 总开关：操作间隔随机抖动
      restEnabled: true, // 错峰休息开关
      restEveryMin: 180, // 约每 N 分钟休息一次（实际 ±30% 随机）
      restMin: 8, // 每次休息约 N 分钟（实际 ±50% 随机）
      paramJitter: true, // 挂单批量/冷却按号随机偏移（种子存 seed，逐号不同）
      seed: 0 // 0=首次运行自动生成并持久化
    },
    // 界面状态
    ui: {
      collapsed: false,
      showAdvanced: false,
      advTab: 'gather',
      logsCollapsed: false,
      lowPower: 'off', // 'off' | 'eco' (12fps/0.6x) | 'ultra' (3fps/0.45x) | 'zero' (0fps 纯无渲染后台挂机)
      monitorUrl: '', // 可选：局域网集群看板上报地址，如 http://192.168.x.x:18888/api/report
      monitorLabel: '', // 可选：集群看板显示名称
      posRight: 12,
      posTop: 64
    }
  };

  /**
   * 增量合并默认配置：永不覆盖用户已保存的自定义参数
   */
  function mergeConfigPreserveUser(defaults, saved) {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
      return JSON.parse(JSON.stringify(defaults));
    }
    const out = Array.isArray(saved) ? saved.slice() : { ...saved };
    for (const [k, v] of Object.entries(defaults)) {
      if (out[k] === undefined) {
        out[k] = v && typeof v === 'object' && !Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : v;
      } else if (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        out[k] = mergeConfigPreserveUser(v, out[k]);
      }
    }
    return out;
  }

  /**
   * 版本迁移：custom 用户全部参数原封不动保留；仅对旧版 smart 预设自动同步新版本百倍提效开关
   */
  function migrateSavedConfig(defaults, saved) {
    const merged = mergeConfigPreserveUser(defaults, saved);
    const oldVer = Number(saved?.version) || 0;
    // 若用户从 v4.3.0 升级且仍保持旧占位默认值 (0.01 / 0.02 / 100)，自动校准到实测市价默认值（不覆盖自定义值）
    if (
      oldVer === 31 &&
      merged.market &&
      merged.market.token === 'BEM' &&
      merged.market.floorUnitPrice === 0.01 &&
      merged.market.fixedUnitPrice === 0.02 &&
      merged.market.batchQty === 100
    ) {
      merged.market.floorUnitPrice = defaults.market.floorUnitPrice;
      merged.market.fixedUnitPrice = defaults.market.fixedUnitPrice;
      merged.market.batchQty = defaults.market.batchQty;
      if (merged.market.floorRelicPrice === 1) merged.market.floorRelicPrice = defaults.market.floorRelicPrice;
    }
    // 修复旧版「破墙 +10% 永久卡死在 95%」导致的木/石漏水黑洞：从 <v33 升级时把异常偏高的修墙线自动回调至 60%
    if (oldVer > 0 && oldVer < 33 && merged.wall && Number(merged.wall.repairThresholdPct) >= 0.85) {
      merged.wall.repairThresholdPct = 0.60;
    }
    // v6.0.0 (cfg v37) 双模式迁移：旧版 'auto' 合并入 'goldfarm'，旧版 'assist' 归并入 'smart'
    if (merged.presetMode === 'auto') merged.presetMode = 'goldfarm';
    else if (merged.presetMode === 'assist') merged.presetMode = 'smart';

    if (oldVer > 0 && oldVer < 36 && merged.market && (merged.presetMode === 'goldfarm' || merged.market.dynamicAuto)) {
      if (Number(merged.market.undercutPct) === 1) merged.market.undercutPct = 0;
      if (Number(merged.market.repriceMinAgeMin) === 10) merged.market.repriceMinAgeMin = 15;
    }
    // mod v0.0.4：sellToken 迁移——旧版用户若曾在面板手动切 BEM（token='BEM' 且无 sellToken），保留其选择；其余默认 USDT
    if (merged.market) {
      if (saved?.market && saved.market.sellToken === undefined && saved.market.token === 'BEM') {
        merged.market.sellToken = 'BEM';
      }
      if (merged.market.sellToken !== 'BEM') merged.market.sellToken = 'USDT';
      merged.market.token = merged.market.sellToken;
    }
    // mod v0.0.5：旧默认保底价 0.0004 高于市价卖不掉、批量 300 太小，升版自动校准（用户自定义的其它值不动）
    if (oldVer > 0 && oldVer < 48 && merged.market) {
      if (Number(merged.market.floorUnitPrice) === 0.0004) merged.market.floorUnitPrice = 0.0002;
      if (Number(merged.market.batchQty) > 0 && Number(merged.market.batchQty) < 1500) merged.market.batchQty = 2000;
    }
    if (saved && (merged.presetMode === 'smart' || merged.presetMode === 'goldfarm' || merged.presetMode === 'fusion') && oldVer < defaults.version) {
      applyPresetToConfig(merged, merged.presetMode);
      merged.version = defaults.version;
    } else if (oldVer < defaults.version) {
      merged.version = defaults.version;
    }
    return merged;
  }

  function applyPresetToConfig(cfg, presetMode) {
    const mode = presetMode === 'auto' ? 'goldfarm' : presetMode === 'assist' ? 'smart' : presetMode === 'smart' ? 'smart' : presetMode === 'fusion' ? 'fusion' : 'goldfarm'; // mod v0.0.5：新增 fusion
    cfg.presetMode = mode;

    // 公共基础效率开关（双模式共用）
    cfg.gather.autoClearPosts = mode === 'smart'; // mod v0.0.5：打金/融合不清据点（据点打断串钻，收益不抵）
    cfg.gather.safePostRadius = 22.5;
    cfg.chapterSwitch.seamlessMode = true;
    cfg.chapterSwitch.autoSelectMaps = true;
    cfg.chapterSwitch.nightCollectRadius = 24;
    cfg.chapterSwitch.nightSweepHighValue = true;
    cfg.chapterSwitch.forceNightGatherWithoutTowers = false;
    cfg.wall.autoRepair = true;
    cfg.wall.usePctThreshold = true;
    cfg.autoUpgrade = false; // mod v0.0.1：预设不得打开全量自动升级
    cfg.autoUpgradeBoundOnly = true; // mod v0.0.2：预设默认开仅绑定钻自动升级
    cfg.camp.autoSendMiners = true;
    cfg.camp.autoNftCollect = true;
    cfg.camp.autoDeployElites = true;
    cfg.camp.autoHire = true;
    cfg.camp.allowGemHire = true;
    cfg.caravan.enabled = true;
    cfg.caravan.unit = 'archer';
    cfg.claims.autoQuest = true;
    cfg.claims.autoSign = true;
    cfg.claims.autoPass = true;
    cfg.claims.autoVip = true;
    cfg.claims.autoWeekly = true;
    cfg.claims.autoAllyGifts = true;
    cfg.world.autoWorldBoss = true; // mod v0.0.5：世界首领默认开
    if (!cfg.world.alliancePolicy) cfg.world.alliancePolicy = 'join_or_create';
    cfg.world.autoGemOasis = true;
    cfg.world.autoRobCaravan = true;

    if (mode === 'smart') {
      // 🚀 升级模式：全力冲老家/兵营/武器/主线/高阶新图，不锁 Lv.18；默认开启「全图抢高阶大怪刷钻流」(40只/h) + 每日世界首领；
      // 同时默认开启「溢余钻平滑变现」：动态留足未来 2 级老家+武器+招兵钻，超出部分 0% 平价卖 USDT 且单号最多挂 1 单防砸盘
      cfg.gather.hungerThreshold = Math.max(38, Number(cfg.gather.hungerThreshold) || 38);
      cfg.chapterSwitch.harvestCycle = true; // mod：smart 也开切图重置循环（钻箱清光即切图重刷，冷却 12s）
      cfg.world.bossMode = 'hunt';
      cfg.world.autoWorldBoss = true;
      if (cfg.market) {
        cfg.market.dynamicAuto = true;
        cfg.market.sellToken = cfg.market.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4：预设尊重用户挂单币种，默认 USDT
        cfg.market.token = cfg.market.sellToken;
        cfg.market.priceMode = 'follow_market';
        cfg.market.undercutPct = 0;
        cfg.market.repriceMinAgeMin = 8;
        cfg.market.reserveGems = 10; // mod v0.0.1：留底 10 颗
        cfg.market.maxListings = 3; // mod：原 1 单 -> 3 单
        cfg.market.batchQty = Math.max(1500, Math.min(2000, Number(cfg.market.batchQty) || 1500));
        cfg.market.cooldownMs = 15000; // mod v0.0.3：挂单提速
        cfg.market.autoCleanRelicListings = true;
        cfg.market.autoSellGem = true;
        cfg.market.autoReprice = true;
        cfg.market.autoSellRelic = false;
        cfg.market.autoSellCard = false;
        cfg.market.autoGacha20 = false;
        cfg.market.protectTradableGems = false;
      }
    } else {
      // 💰 打金 / ⚡ 融合：低图双图串钻引擎；融合不锁级、绑定钻升级并行（见 resolveRuntimeEffectiveMode）
      cfg.gather.hungerThreshold = 28; // mod v0.0.5：饥饿阈值 32->28（移速惩罚线 food<30，别提前中断 TSP）
      cfg.chapterSwitch.harvestCycle = true;
      cfg.world.bossMode = cfg.world.bossHuntInGoldfarm === false ? 'off' : 'hunt'; // mod v0.0.5：打金补大怪（可关）
      if (cfg.market) {
        cfg.market.dynamicAuto = true;
        cfg.market.sellToken = cfg.market.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4：预设尊重用户挂单币种，默认 USDT
        cfg.market.token = cfg.market.sellToken;
        cfg.market.undercutPct = 0;
        cfg.market.reserveGems = 10; // mod v0.0.1：留底 10 颗
        cfg.market.repriceMinAgeMin = 8;
        cfg.market.batchQty = Math.max(1500, Math.min(2000, Number(cfg.market.batchQty) || 1500));
        cfg.market.cooldownMs = 15000; // mod v0.0.3：挂单提速
        cfg.market.autoCleanRelicListings = true;
        cfg.market.protectTradableGems = true;
        cfg.market.autoSellGem = true;
        cfg.market.autoSellRelic = true;
        cfg.market.autoSellCard = true;
        cfg.market.autoGacha20 = false; // mod v0.0.1：自动抽卡关闭，预设/毕业不得打开
        cfg.market.autoReprice = true;
      }
    }
    return cfg;
  }

  /**
   * macOS 非活动桌面/遮挡防冻保活：
   * - 前台可见时原生 requestAnimationFrame 正常触发（< 110ms），零介入、零开销；
  /**
   * 后台标签页 / macOS 跨桌面全速保活时钟 (v6.3.0 升级版)：
   * - 优先用 Blob Web Worker 33ms 独立心跳（不受 Chrome 后台标签页 1000ms 主线程定时器限速）；
   * - 前台原生 rAF 正常时零介入、零双跑；
   * - 切标签页或切 macOS 桌面导致原生 rAF 停帧超 95ms 时，自动按 30Hz 驱动 rAF 回调并派发后台 beat 给挂机 tick/看板上报；
   * - 支持从旧版 v1 keepalive 免刷新无损热升级。
   */
  function installRafKeepAlive(win = typeof window !== 'undefined' ? window : null) {
    if (!win || typeof win.requestAnimationFrame !== 'function') {
      return win?.__SC_RAF_KEEPALIVE__ || null;
    }
    if (win.__SC_RAF_KEEPALIVE__ && win.__SC_RAF_KEEPALIVE__.version >= 2) {
      return win.__SC_RAF_KEEPALIVE__;
    }
    if (win.__SC_RAF_KEEPALIVE__ && typeof win.__SC_RAF_KEEPALIVE__.stopPump === 'function') {
      try {
        win.__SC_RAF_KEEPALIVE__.stopPump();
      } catch {}
    }
    const origRAF = win.requestAnimationFrame.bind(win);
    const origCAF = typeof win.cancelAnimationFrame === 'function' ? win.cancelAnimationFrame.bind(win) : () => {};
    const nowFn = () => (win.performance && typeof win.performance.now === 'function' ? win.performance.now() : Date.now());
    const setInt = typeof win.setInterval === 'function' ? win.setInterval.bind(win) : setInterval;
    const clrInt = typeof win.clearInterval === 'function' ? win.clearInterval.bind(win) : clearInterval;

    const pending = new Map();
    const beatListeners = new Set();
    let nextHandle = 1;
    let lastNativeAt = nowFn();
    let pumpTimer = null;
    let worker = null;
    let workerUrl = null;
    let workerRunning = false;
    let fallbackTicks = 0;

    function runBeat() {
      const now = nowFn();
      if (beatListeners.size > 0) {
        for (const fn of beatListeners) {
          try {
            fn(now);
          } catch {}
        }
      }
      if (pending.size === 0) {
        if (beatListeners.size === 0) stopPumpInternal();
        return;
      }
      // 单池模式直接由 44ms (~22.7fps) 定时批次驱动（严守游戏 dt=0.05s 上限，100% 满速且立省 62% 帧循环与 vsync 唤醒）
      if (!win.__SC_POOL_WIN__ && now - lastNativeAt < 95) return;
      const batch = Array.from(pending.entries());
      pending.clear();
      fallbackTicks++;
      for (const [, entry] of batch) {
        if (entry.done) continue;
        entry.done = true;
        try {
          origCAF(entry.nativeId);
        } catch {}
        try {
          entry.cb(now);
        } catch (err) {
          setTimeout(() => {
            throw err;
          }, 0);
        }
      }
    }

    function initWorkerOnce() {
      // 后台单池已由 Chrome 参数解除后台定时器节流，免建 40 个独立 V8 Worker 线程（立省 ~40 线程与数百 MB 内存）
      if (win.__SC_POOL_WIN__) return false;
      if (worker || typeof win.Worker !== 'function' || typeof win.Blob !== 'function' || typeof win.URL?.createObjectURL !== 'function') {
        return false;
      }
      try {
        const src = `let t=null;self.onmessage=e=>{if(e.data==='start'&&!t){t=setInterval(()=>self.postMessage(1),33);}else if(e.data==='stop'&&t){clearInterval(t);t=null;}};`;
        const blob = new win.Blob([src], { type: 'application/javascript' });
        workerUrl = win.URL.createObjectURL(blob);
        worker = new win.Worker(workerUrl);
        worker.onmessage = runBeat;
        worker.onerror = () => {
          try {
            worker?.terminate();
          } catch {}
          worker = null;
          workerRunning = false;
          if (pending.size > 0 || beatListeners.size > 0) ensurePump();
        };
        return true;
      } catch {
        worker = null;
        return false;
      }
    }

    function stopPumpInternal() {
      if (worker && workerRunning) {
        try {
          worker.postMessage('stop');
        } catch {}
        workerRunning = false;
      }
      if (pumpTimer != null) {
        clrInt(pumpTimer);
        pumpTimer = null;
      }
    }

    function ensurePump() {
      if (pending.size === 0 && beatListeners.size === 0) return;
      if (worker || initWorkerOnce()) {
        if (!workerRunning) {
          try {
            worker.postMessage('start');
            workerRunning = true;
          } catch {
            worker = null;
            workerRunning = false;
          }
        }
        if (workerRunning) return;
      }
      if (pumpTimer != null) return;
      pumpTimer = setInt(runBeat, win.__SC_POOL_WIN__ ? 44 : 33);
    }

    win.requestAnimationFrame = function scKeepAliveRAF(cb) {
      if (typeof cb !== 'function') return origRAF(cb);
      const id = nextHandle++;
      const entry = { cb, done: false, nativeId: 0 };
      pending.set(id, entry);
      if (!win.__SC_POOL_WIN__) {
        entry.nativeId = origRAF((ts) => {
          lastNativeAt = nowFn();
          if (entry.done) return;
          entry.done = true;
          pending.delete(id);
          cb(ts);
        });
      }
      ensurePump();
      return id;
    };

    win.cancelAnimationFrame = function scKeepAliveCAF(id) {
      const entry = pending.get(id);
      if (entry) {
        entry.done = true;
        pending.delete(id);
        try {
          origCAF(entry.nativeId);
        } catch {}
        return;
      }
      try {
        origCAF(id);
      } catch {}
    };

    const ctrl = {
      version: 2,
      get hasWorker() {
        return Boolean(worker);
      },
      get fallbackTicks() {
        return fallbackTicks;
      },
      get lastNativeAt() {
        return lastNativeAt;
      },
      get pendingSize() {
        return pending.size;
      },
      addBeatListener(fn) {
        if (typeof fn === 'function') {
          beatListeners.add(fn);
          ensurePump();
        }
      },
      removeBeatListener(fn) {
        beatListeners.delete(fn);
        if (pending.size === 0 && beatListeners.size === 0) stopPumpInternal();
      },
      stopPump() {
        stopPumpInternal();
      }
    };
    win.__SC_RAF_KEEPALIVE__ = ctrl;
    return ctrl;
  }

  /**
   * 后台可见性与防休眠保活：
   * - 挂机开启期间让 document.hidden=false / visibilityState='visible'，确保游戏源码 kd() 切标签页或切 macOS 桌面时仍照常向服务端自动存档、不丢进度；
   * - 捕获拦截 visibilitychange/blur 防止游戏清掉 WASD 按键；
   * - 持有非阻塞 Web Lock 防止 Chrome 内存节省/冻结机制挂起标签页。
   */
  function installBackgroundKeepAliveGuard(win = typeof window !== 'undefined' ? window : null) {
    if (!win || !win.document || win.__SC_BG_GUARD_INSTALLED__) return;
    win.__SC_BG_GUARD_INSTALLED__ = true;
    const doc = win.document;
    const isActive = () => Boolean(win.__SC_AP_CTX__?.runtime?.config?.enabled);

    try {
      const hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
      const visDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
      if (hiddenDesc?.get) {
        Object.defineProperty(doc, 'hidden', {
          configurable: true,
          get() {
            return isActive() ? false : hiddenDesc.get.call(this);
          }
        });
      }
      if (visDesc?.get) {
        Object.defineProperty(doc, 'visibilityState', {
          configurable: true,
          get() {
            return isActive() ? 'visible' : visDesc.get.call(this);
          }
        });
      }
    } catch {}

    const blockWhenActive = (e) => {
      if (isActive()) {
        e.stopImmediatePropagation();
      }
    };
    doc.addEventListener('visibilitychange', blockWhenActive, true);
    win.addEventListener('blur', blockWhenActive, true);

    // 申请 Web Lock 阻止 Chrome 内存节省程序冻结/休眠后台游戏标签页
    try {
      if (win.navigator?.locks?.request && !win.__SC_BG_LOCK_HELD__) {
        win.__SC_BG_LOCK_HELD__ = true;
        win.navigator.locks.request('sc_tab_keepalive', () => new Promise(() => {})).catch(() => {});
      }
    } catch {}
  }

  function startBrowserAutopilot() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;

    // 第一时间挂载防冻 rAF 保活（必须在游戏模块注册主循环前就位）
    installRafKeepAlive(window);

    const EXT_VERSION = (typeof globalThis !== 'undefined' && globalThis.__SC_EXT_VERSION__) || '5.2.2';
    let isHotReload = false;
    let preservedHotState = null;

    // 0. 零刷新热更新：若页面已有运行中的旧实例，先无损交接 refs/状态并彻底卸载旧定时器与监听
    if (typeof window.__SC_AP_DISPOSE__ === 'function') {
      try {
        preservedHotState = window.__SC_AP_DISPOSE__() || window.__SC_AP_HOT_STATE__ || null;
        isHotReload = true;
      } catch {}
    } else if (window.__SC_AP_STARTED__ && window.__SC_AP_CTX__) {
      // 兼容从 v2.4.0 及更早无 dispose 钩子的在线实例直接热升级，无需刷新游戏页面
      try {
        const oldCtx = window.__SC_AP_CTX__;
        if (oldCtx.refs && typeof oldCtx.refs === 'object') {
          window.__SC_REFS__ = { ...(window.__SC_REFS__ || {}), ...oldCtx.refs };
        }
        if (oldCtx.runtime) {
          preservedHotState = {
            config: oldCtx.runtime.config ? JSON.parse(JSON.stringify(oldCtx.runtime.config)) : null,
            logs: Array.isArray(oldCtx.runtime.logs) ? oldCtx.runtime.logs.slice(0, 30) : [],
            repairsThisNight: Number(oldCtx.runtime.repairsThisNight) || 0,
            duskSwitched: Boolean(oldCtx.runtime.duskSwitched),
            prevPhase: oldCtx.runtime.prevPhase ?? null,
            prevDay: oldCtx.runtime.prevDay ?? null,
            prevWallHp: oldCtx.runtime.prevWallHp ?? null
          };
          oldCtx.runtime.config.enabled = false;
          if (oldCtx.runtime.config.ui) oldCtx.runtime.config.ui.collapsed = true;
        }
        if (oldCtx.refs) {
          oldCtx.refs.game = null;
          oldCtx.refs.hud = null;
        }
        document.getElementById('sc-autopilot-root')?.remove();
        isHotReload = true;
      } catch {}
    }
    window.__SC_AP_STARTED__ = true;

    const BRIDGE_REQ = 'SC_BRIDGE_TO_MAIN';
    const BRIDGE_RES = 'SC_MAIN_TO_BRIDGE';
    const refs = (window.__SC_REFS__ = window.__SC_REFS__ || { game: null, hud: null, world: null, market: null, net: null, cfg: null, stage: null });

    const runtime = {
      config: preservedHotState?.config
        ? migrateSavedConfig(DEFAULT_CONFIG, preservedHotState.config)
        : mergeConfigPreserveUser(DEFAULT_CONFIG, null),
      manualYieldUntil: 0,
      globalBackoffUntil: 0,
      backoffReason: '',
      botHeldKeys: new Set(),
      lockedNodeId: null,
      lockedEnemyId: null,
      stallState: null,
      slideState: null,
      postAvoidState: {},
      nodeBlacklist: {},
      duskSwitched: Boolean(preservedHotState?.duskSwitched),
      prevPhase: preservedHotState?.prevPhase ?? null,
      prevDay: preservedHotState?.prevDay ?? null,
      prevWallHp: preservedHotState?.prevWallHp ?? null,
      repairsThisNight: Number(preservedHotState?.repairsThisNight) || 0,
      hiredThisNight: 0,
      lastRepairWaitUntil: 0,
      manualWorldClosedNight: null,
      botEscapeWorldOpen: false,
      botBossCampingOpen: false,
      botBossCampOpenedAt: 0,
      bossCampManualPauseUntil: 0,
      forceReturnCamp: false,
      lastEconAt: 0,
      lastClaimAt: 0,
      econCooldowns: {},
      claimCooldowns: {},
      lastWorldPollAt: 0,
      lastBossFightAt: 0,
      bossHourUntil: 0,
      bossScanSectorIdx: Math.floor(Math.random() * 5),
      lastBossScanAt: 0,
      bossScanBusy: false,
      bossClaimPending: false,
      bossBrokerDownUntil: 0,
      bossBrokerClaimedIds: [],
      bossBrokerPending: new Map(),
      bossBrokerReqSeq: 1,
      bossOwnerRand: Math.random().toString(36).slice(2, 8),
      worldBossCache: {},
      bossDeadReport: [],
      bossHuntStats: preservedHotState?.bossHuntStats || { kills: 0, stolen: 0, gems: 0, lastAt: 0 },
      failedBossUntil: {},
      worldOpenGuardSince: 0,
      lastCaravanAttemptAt: 0,
      lastRaidAttemptAt: 0,
      lastSiegeTriggerAt: 0,
      siegeTriggerPending: false,
      lastQuestSyncAt: 0,
      moveDesyncSince: 0,
      marketBusy: false,
      lastMarketPollAt: 0,
      lastMarketListAt: 0,
      lastRepriceAt: 0,
      marketFailUntil: 0,
      marketJitterMs: Math.floor(Math.random() * 45000), // 多号随机错峰 0~45s，避免同秒齐刷刷撞单
      marketSnapshot: null,
      marketLastError: '',
      marketFastPoll: false, // mod v0.0.3：有可卖溢出钻时市场快照快轮询
      nextMarketCheckAt: 0, // mod v0.0.3：挂单成功后 ~15s 复查补槽
      lastRelicCleanupAt: 0, // mod v0.0.3：过期圣物单清理限频
      listingFirstSeen: (() => { try { return JSON.parse(localStorage.getItem('sc_listing_first_seen_v1') || '{}') || {}; } catch { return {}; } })(),
      lastWorldBossPollAt: 0,
      lastWorldBossFightAt: 0,
      lastOasisAttemptAt: 0,
      lastRobAttemptAt: 0,
      lastAllyGiftPollAt: 0,
      profitStats: preservedHotState?.profitStats || {
        startAt: Date.now(),
        lastTradable: null,
        farmedTradable: 0,
        suppressGainUntil: 0
      },
      choppingNodeId: null,
      eatingEmergency: false,
      healingRetreat: false,
      lastNightHoldWall: false,
      lastHarvestCycleAt: Number(preservedHotState?.lastHarvestCycleAt) || 0,
      lastTravelAt: 0,
      harvestCycleCh: null,
      mapHighValueHarvested: 0,
      prevAliveHighValueIds: new Set(),
      prevMapCh: null,
      outpostFailLog: preservedHotState?.outpostFailLog ? { ...preservedHotState.outpostFailLog } : {},
      outpostProbe: null,
      disengagingOutpost: null,
      campErrandWaitSince: 0,
      campErrandReturnCdUntil: 0,
      lastHireSquadLen: null,
      hireNoGrowthCount: 0,
      hireBlockedUntil: Number(preservedHotState?.hireBlockedUntil) || 0,
      hireBlockedSquadLen: preservedHotState?.hireBlockedSquadLen ?? null,
      navCache: null,
      mission: { id: 'IDLE', until: 0 },
      updateInfo: null,
      updateDismissedVer: null,
      popupSeenAt: {},
      lastCombatMode: null,
      rateSamples: [],
      actionText: '待机',
      logs: Array.isArray(preservedHotState?.logs) ? preservedHotState.logs.slice(0, 36) : []
    };

    function addLog(msg) {
      const d = new Date();
      const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      runtime.logs.unshift(`[${ts}] ${msg}`);
      if (runtime.logs.length > 36) runtime.logs.length = 36;
    }

    if (isHotReload) {
      addLog(`🔥 已免刷新热更新至 v${EXT_VERSION}`);
    }

    function setBackoff(ms, reason) {
      const until = Date.now() + ms;
      if (until > runtime.globalBackoffUntil) {
        runtime.globalBackoffUntil = until;
        runtime.backoffReason = reason || '限流退避';
        addLog(`触发全局退避 ${(ms / 1000).toFixed(0)}s (${runtime.backoffReason})`);
      }
    }

    // ---------------- 1. 只读 Object.assign 钩子捕获原生实例（单次安装，热更新零嵌套） ----------------
    // 重要：world (kl) 在 constructor 里先执行 Object.assign(this, ...)，之后才赋值 this.isOpen = !1，
    // 因此绝对不能在 hook 里判断 'isOpen' in target，而是直接匹配 onBossFight / onSiegeFight / open！
    function hookGameLoad(g) {
      if (!g || g.__scLoadHooked || typeof g.load !== 'function') return;
      g.__scLoadHooked = true;
      const origLoad = g.load;
      g.load = function (...args) {
        const prevGem = Math.floor(Number(g.inv?.gem) || 0);
        const prevCh = g.ch;
        const hadPlay = Number(g.day) > 0;
        const ret = origLoad.apply(this, args);
        try {
          if (ret && hadPlay) {
            const newGem = Math.floor(Number(g.inv?.gem) || 0);
            if (newGem < prevGem || g.ch !== prevCh) {
              window.__SC_ON_LOG__?.(
                `⚠️ 服务端存档重载 (g.load)：钻 ${prevGem}→${newGem} (${newGem - prevGem}) · 图 ${prevCh}→${g.ch}`
              );
            }
          }
          if (ret && typeof window.__SC_ON_GAME_LOAD__ === 'function') {
            window.__SC_ON_GAME_LOAD__();
          }
        } catch {}
        return ret;
      };
    }

    function hookNetDiagnostics(net) {
      if (!net || net.__scNetDiagHooked) return;
      net.__scNetDiagHooked = true;
      if (typeof net.onFix === 'function') {
        const origOnFix = net.onFix.bind(net);
        net.onFix = function (fix) {
          const g = window.__SC_REFS__?.game;
          const beforeGem = g ? Math.floor(Number(g.inv?.gem) || 0) : null;
          const ret = origOnFix(fix);
          const fixGem = fix?.inv && Number.isFinite(+fix.inv.gem) ? Math.floor(+fix.inv.gem) : null;
          const delta = beforeGem != null && fixGem != null ? fixGem - beforeGem : 0;
          if (delta < 0) {
            // 服务端回滚的未入袋钻石必须同步从 farmedTradable 扣除，防止毛产速率被高估
            try {
              const ps = window.__SC_AP_CTX__?.runtime?.profitStats;
              if (ps) {
                ps.farmedTradable = Math.max(0, (Number(ps.farmedTradable) || 0) + delta);
                if (g) ps.lastTradable = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0).tradable;
              }
            } catch {}
          }
          if (fix?.full || delta < 0) {
            window.__SC_ON_LOG__?.(
              `⚠️ 服务端校验修正 (onFix)：钻 ${beforeGem}→${fixGem ?? '?'} (${delta})${fix?.full ? ' [full重载]' : ''}`
            );
          }
          return ret;
        };
      }
      if (typeof net.onStale === 'function') {
        const origOnStale = net.onStale.bind(net);
        net.onStale = async function (...args) {
          const g = window.__SC_REFS__?.game;
          const beforeGem = g ? Math.floor(Number(g.inv?.gem) || 0) : null;
          const beforeCh = g ? g.ch : null;
          const ret = await origOnStale(...args);
          const g2 = window.__SC_REFS__?.game;
          const afterGem = g2 ? Math.floor(Number(g2.inv?.gem) || 0) : null;
          const afterCh = g2 ? g2.ch : null;
          window.__SC_ON_LOG__?.(
            `⚠️ 服务端存档冲突 (409 onStale)：钻 ${beforeGem}→${afterGem} (${(afterGem ?? 0) - (beforeGem ?? 0)}) · 图 ${beforeCh}→${afterCh}`
          );
          return ret;
        };
      }
    }

    function getBossBrokerOwner() {
      return String(refs.world?.myId || runtime.config.ui?.monitorLabel || refs.hud?.nameEl?.textContent?.trim() || `tab_${runtime.bossOwnerRand}`);
    }

    function getBossBrokerBaseUrl() {
      const mUrl = String(runtime.config.ui?.monitorUrl || '').trim();
      if (mUrl) {
        try {
          const u = new URL(mUrl);
          return `${u.origin}/api/boss`;
        } catch {}
      }
      return 'http://127.0.0.1:18888/api/boss';
    }

    async function bossBrokerCall(endpoint, payload) {
      const now = Date.now();
      if (now < (runtime.bossBrokerDownUntil || 0)) return null;
      const base = getBossBrokerBaseUrl();
      const url = `${base}/${endpoint}`;
      const body = { owner: getBossBrokerOwner(), ...(payload || {}) };
      const useBridge = Boolean(String(runtime.config.ui?.monitorUrl || '').trim());
      if (useBridge) {
        return new Promise((resolve) => {
          const reqId = runtime.bossBrokerReqSeq++;
          const timer = setTimeout(() => {
            runtime.bossBrokerPending.delete(reqId);
            resolve(null);
          }, 1200);
          runtime.bossBrokerPending.set(reqId, (data) => {
            clearTimeout(timer);
            resolve(data);
          });
          try {
            window.postMessage({ source: BRIDGE_RES, type: 'BOSS_BROKER', reqId, url, payload: body }, window.location.origin);
          } catch {
            clearTimeout(timer);
            runtime.bossBrokerPending.delete(reqId);
            resolve(null);
          }
        });
      }
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 700) : null;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: ctrl?.signal
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch {
        runtime.bossBrokerDownUntil = Date.now() + 60000;
        return null;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    function ensureBossHooks(net, world, hud) {
      if (net && !net.__scBossApiHooked) {
        net.__scBossApiHooked = true;
        if (typeof net.bossStart === 'function') {
          const origBossStart = net.bossStart.bind(net);
          net.bossStart = async function (bossId) {
            try {
              const res = await origBossStart(bossId);
              window.__SC_ON_BOSS_EVENT__?.({ type: 'start_ok', bossId, res });
              return res;
            } catch (err) {
              window.__SC_ON_BOSS_EVENT__?.({ type: 'start_err', bossId, code: err?.message || 'err' });
              throw err;
            }
          };
        }
        if (typeof net.bossEnd === 'function') {
          const origBossEnd = net.bossEnd.bind(net);
          net.bossEnd = async function (payload) {
            const res = await origBossEnd(payload);
            window.__SC_ON_BOSS_EVENT__?.({ type: 'end_ok', payload, res });
            return res;
          };
        }
      }
      if (world && typeof world.onPush === 'function' && !world.__scBossPushHooked) {
        world.__scBossPushHooked = true;
        const origOnPush = world.onPush.bind(world);
        world.onPush = function (ev) {
          const ret = origOnPush(ev);
          try {
            if (ev && ev.type === 'boss' && ev.boss) {
              window.__SC_ON_BOSS_EVENT__?.({ type: 'push_boss', boss: ev.boss });
            }
          } catch {}
          return ret;
        };
      }
      if (hud && typeof hud.arenaResult === 'function' && !hud.__scBossResHooked) {
        hud.__scBossResHooked = true;
        const origArenaResult = hud.arenaResult.bind(hud);
        hud.arenaResult = function (payload) {
          try {
            if (payload && !payload.world) {
              window.__SC_ON_BOSS_EVENT__?.({ type: 'arena_result', res: payload });
            }
          } catch {}
          return origArenaResult(payload);
        };
      }
    }

    window.__SC_ON_BOSS_EVENT__ = (ev) => {
      if (!ev) return;
      const now = Date.now();
      const cache = runtime.worldBossCache || (runtime.worldBossCache = {});
      if (ev.type === 'push_boss' && ev.boss && ev.boss.id != null) {
        if (Number(ev.boss.hp) > 0) cache[ev.boss.id] = { ...ev.boss, _seenAt: now };
        else {
          delete cache[ev.boss.id];
          runtime.bossDeadReport.push(ev.boss.id);
        }
      } else if (ev.type === 'start_err') {
        const code = String(ev.code || '');
        if (ev.bossId != null) {
          if (code === 'boss_gone' || code === 'gone') runtime.bossDeadReport.push(ev.bossId);
          bossBrokerCall('release', { bossId: ev.bossId, killed: code === 'boss_gone' || code === 'gone' });
        }
        if (code === 'boss_hour') {
          runtime.bossHourUntil = now + 180000;
          addLog('🏆 本小时 40 场大怪已打满 · 自动切回挖矿发育，3分钟后复检');
        } else if (code === 'rate' || code === 'busy') {
          setBackoff(12000, `boss_${code}`);
        } else if (ev.bossId != null) {
          runtime.failedBossUntil[ev.bossId] = now + 25000;
          delete cache[ev.bossId];
        }
      } else if (ev.type === 'arena_result' && ev.res) {
        const r = ev.res;
        const got = r.got || {};
        const gemGot = Math.max(0, Math.floor(Number(got.gem) || 0));
        const goldGot = Math.max(0, Math.floor(Number(got.gold) || 0));
        const dead = Boolean(r.killed || r.gone || Number(r.hp) <= 0);
        if (runtime.lastHuntBossId != null) {
          if (dead) {
            delete cache[runtime.lastHuntBossId];
            runtime.bossDeadReport.push(runtime.lastHuntBossId);
          }
          bossBrokerCall('release', { bossId: runtime.lastHuntBossId, killed: dead });
        }
        runtime.bossHuntStats = runtime.bossHuntStats || { kills: 0, stolen: 0, gems: 0, lastAt: 0 };
        runtime.bossHuntStats.lastAt = now;
        const secTxt = r.sec != null ? `${r.sec}s` : '?s';
        const lvTxt = r.lv || runtime.lastHuntBossLv || '?';
        if (r.killed || gemGot > 0) {
          runtime.bossHuntStats.kills++;
          runtime.bossHuntStats.gems += gemGot;
          const relTxt = got.relic ? ` +圣物(${got.relic})` : '';
          addLog(`🐉 斩杀 Lv.${lvTxt} 大怪 (${secTxt})：+${gemGot} 钻 +${goldGot} 金${relTxt}`);
        } else if (r.gone) {
          runtime.bossHuntStats.stolen = (runtime.bossHuntStats.stolen || 0) + 1;
          addLog(`⚔️ Lv.${lvTxt} 大怪被他服抢先 (${secTxt})：+${goldGot} 金`);
        }
      }
    };

    window.__SC_ON_GAME_LOAD__ = () => {
      runtime.lastEconAt = Date.now();
      runtime.lastClaimAt = Date.now();
    };
    window.__SC_ON_LOG__ = addLog;
    window.__SC_ON_BACKOFF__ = setBackoff;
    window.__SC_HOOK_NET_DIAG__ = hookNetDiagnostics;
    if (refs.game) hookGameLoad(refs.game);
    if (refs.net) hookNetDiagnostics(refs.net);
    if (refs.net || refs.world || refs.hud) ensureBossHooks(refs.net, refs.world, refs.hud);

    if (!window.__SC_GLOBAL_HOOKS_INSTALLED__) {
      window.__SC_GLOBAL_HOOKS_INSTALLED__ = true;
      const origAssign = Object.assign;
      Object.assign = function (target, ...sources) {
        const res = origAssign.apply(this, arguments);
        try {
          const shared = window.__SC_REFS__;
          if (shared && target && typeof target === 'object') {
            if (target.stage && target.game && target.cfg) {
              if (!shared.stage) {
                shared.stage = target.stage;
                window.__SC_APPLY_LOW_POWER__?.();
              }
              if (!shared.game) {
                shared.game = target.game;
                shared.cfg = target.cfg;
                hookGameLoad(target.game);
              }
            }
            if (target.game && target.cfg && typeof target.onTravel === 'function' && typeof target.onClaim === 'function') {
              shared.hud = target;
              shared.game = target.game;
              shared.cfg = target.cfg;
              hookGameLoad(target.game);
              window.__SC_ON_LOG__?.('已连接游戏 HUD 与主控实例');
            }
            if (target.net && target.game && typeof target.onBossFight === 'function' && typeof target.onSiegeFight === 'function') {
              shared.world = target;
              shared.net = target.net;
              shared.game = target.game;
              hookGameLoad(target.game);
              window.__SC_HOOK_NET_DIAG__?.(target.net);
              window.__SC_ON_LOG__?.('已连接大地图与网络模块');
            }
            if (target.net && target.game && typeof target.flush === 'function' && typeof target.onChanged === 'function' && typeof target.elitesOut === 'function') {
              shared.market = target;
              shared.net = target.net;
              shared.game = target.game;
              hookGameLoad(target.game);
              window.__SC_HOOK_NET_DIAG__?.(target.net);
              window.__SC_ON_LOG__?.('已连接交易市场模块');
            }
            if (target.net && target.game && !shared.net) {
              shared.net = target.net;
              if (!shared.game) shared.game = target.game;
            }
          }
        } catch {
          // 永不干扰游戏初始化
        }
        return res;
      };

      if (typeof window.fetch === 'function') {
        const origFetch = window.fetch;
        window.fetch = function (...args) {
          const p = origFetch.apply(this, args);
          try {
            p.then((res) => {
              if (res && res.status === 429) {
                window.__SC_ON_BACKOFF__?.(15000, 'HTTP 429');
              }
            }).catch(() => {});
          } catch {}
          return p;
        };
      }
    }

    // ---------------- 2. 标准 KeyboardEvent 驱动 + 用户按键让权 ----------------
    const KEY_META = {
      w: { key: 'w', code: 'KeyW', keyCode: 87 },
      a: { key: 'a', code: 'KeyA', keyCode: 65 },
      s: { key: 's', code: 'KeyS', keyCode: 83 },
      d: { key: 'd', code: 'KeyD', keyCode: 68 },
      ' ': { key: ' ', code: 'Space', keyCode: 32 }
    };

    function emitKey(type, k) {
      const meta = KEY_META[k];
      if (!meta) return;
      try {
        const ev = new KeyboardEvent(type, {
          key: meta.key,
          code: meta.code,
          keyCode: meta.keyCode,
          which: meta.keyCode,
          bubbles: true,
          cancelable: true
        });
        window.dispatchEvent(ev);
      } catch {}
    }

    function setBotKeys(desiredSet) {
      for (const k of Array.from(runtime.botHeldKeys)) {
        if (!desiredSet.has(k)) {
          runtime.botHeldKeys.delete(k);
          emitKey('keyup', k);
        }
      }
      for (const k of desiredSet) {
        if (!runtime.botHeldKeys.has(k)) {
          runtime.botHeldKeys.add(k);
          emitKey('keydown', k);
        }
      }
    }

    function releaseAllBotKeys() {
      if (runtime.botHeldKeys.size > 0) {
        setBotKeys(new Set());
      }
    }

    function applyVectorToKeys(moveVec, attack, strictAxis = false) {
      const keys = new Set();
      if (moveVec) {
        const ax = moveVec.x || 0;
        const az = moveVec.z || 0;
        // 施密特触发器迟滞死区：按下需 > 0.36，松开需 < 0.14，彻底消除 0°/45° 临界角高频抖动
        const onTh = strictAxis ? 0.18 : 0.36;
        const offTh = strictAxis ? 0.08 : 0.14;

        const heldA = runtime.botHeldKeys.has('a');
        const heldD = runtime.botHeldKeys.has('d');
        const heldW = runtime.botHeldKeys.has('w');
        const heldS = runtime.botHeldKeys.has('s');

        if (ax < -(heldA ? offTh : onTh)) keys.add('a');
        else if (ax > (heldD ? offTh : onTh)) keys.add('d');

        if (az < -(heldW ? offTh : onTh)) keys.add('w');
        else if (az > (heldS ? offTh : onTh)) keys.add('s');
      }
      if (attack) {
        keys.add(' ');
        // 防游戏失焦/弹窗清空 wd 导致按键假死：若攻击冷却已就绪却超过 0.25s 未出刀，重发一次空格脉冲
        const g = refs.game;
        if (g && g.hero && g.hero.atkT < -0.25 && runtime.botHeldKeys.has(' ')) {
          runtime.botHeldKeys.delete(' ');
          emitKey('keyup', ' ');
        }
      }
      // 防移动键失步假死：若 bot 认为正按着 WASD，但游戏内 g.hero.moving 已为 false 超过 250ms（如战报弹窗/切窗口清空了游戏按键集），立即重发一次 keydown 脉冲！
      const wantsMove = keys.has('w') || keys.has('a') || keys.has('s') || keys.has('d');
      const gNow = refs.game;
      if (wantsMove && gNow && gNow.hero && !gNow.down && !gNow.arena && !gNow.hero.moving) {
        const tNow = Date.now();
        if (!runtime.moveDesyncSince) {
          runtime.moveDesyncSince = tNow;
        } else if (tNow - runtime.moveDesyncSince >= 250) {
          runtime.moveDesyncSince = tNow;
          for (const mk of ['w', 'a', 's', 'd']) {
            if (runtime.botHeldKeys.has(mk)) {
              runtime.botHeldKeys.delete(mk);
              emitKey('keyup', mk);
            }
          }
        }
      } else {
        runtime.moveDesyncSince = 0;
      }
      setBotKeys(keys);
    }

    function toggleEnabled(sourceLabel = 'F8') {
      runtime.config.enabled = !runtime.config.enabled;
      releaseAllBotKeys();
      persistConfig();
      addLog(`${sourceLabel} ${runtime.config.enabled ? '启动自动辅助' : '暂停自动辅助'}`);
      renderPanel();
    }

    const onKeyDown = (e) => {
      if (!e.isTrusted) return;
      const k = String(e.key || '').toLowerCase();
      // 支持 F8 或 Alt+P（避免部分 Mac 笔记本 F8 被系统设为媒体播放键）
      if (e.key === 'F8' || (e.altKey && k === 'p')) {
        e.preventDefault();
        toggleEnabled(e.key === 'F8' ? 'F8' : 'Alt+P');
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        const path0 = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
        if (path0 && ['INPUT', 'SELECT', 'TEXTAREA'].includes(path0.tagName)) return;
        runtime.manualYieldUntil = Date.now() + 3500;
        releaseAllBotKeys();
      }
    };
    const onVisibilityChange = () => {
      if (!runtime.config.enabled && document.hidden) releaseAllBotKeys();
    };
    const onBlurKeepAlive = () => {
      if (!runtime.config.enabled) releaseAllBotKeys();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('blur', onBlurKeepAlive);
    window.addEventListener('focus', onBlurKeepAlive);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // ---------------- 3. 配置持久化通信 (MAIN <-> ISOLATED) ----------------
    function persistConfig() {
      try {
        window.postMessage({ source: BRIDGE_RES, type: 'SAVE_CFG', config: runtime.config }, window.location.origin);
      } catch {}
    }

    const onBridgeMessage = (ev) => {
      if (ev.origin !== window.location.origin) return;
      const msg = ev.data;
      if (!msg || msg.source !== BRIDGE_REQ) return;
      if (msg.type === 'LOAD_CFG' && msg.config) {
        runtime.config = migrateSavedConfig(DEFAULT_CONFIG, msg.config);
        try {
          const defLp = !msg.config?.ui?.lowPower && localStorage.getItem('sc_low_power_default');
          if (defLp && ['off', 'eco', 'ultra', 'zero'].includes(defLp)) {
            runtime.config.ui.lowPower = defLp;
          }
        } catch {}
        applyLowPowerMode();
        applyHostPosition();
        renderShell();
      } else if (msg.type === 'TOGGLE_UI') {
        runtime.config.ui.collapsed = !runtime.config.ui.collapsed;
        persistConfig();
        renderShell();
      } else if (msg.type === 'MONITOR_COMMANDS' && Array.isArray(msg.commands)) {
        for (const c of msg.commands) {
          if (!c || !c.action) continue;
          if (c.action === 'enable' || c.action === 'disable') {
            runtime.config.enabled = c.action === 'enable';
            persistConfig();
            renderShell();
          } else if (c.action === 'lowPower' && typeof window.__SC_SET_LOW_POWER__ === 'function') {
            window.__SC_SET_LOW_POWER__(c.value);
          } else if (c.action === 'preset' && typeof window.__SC_SET_PRESET__ === 'function') {
            window.__SC_SET_PRESET__(c.value);
          }
        }
      } else if (msg.type === 'BOSS_BROKER_RES' && msg.reqId != null) {
        const resolver = runtime.bossBrokerPending?.get(msg.reqId);
        if (resolver) {
          runtime.bossBrokerPending.delete(msg.reqId);
          resolver(msg.ok ? msg.data : null);
        }
      } else if (msg.type === 'UPDATE_INFO' && msg.info) {
        runtime.updateInfo = msg.info;
        if (msg.info.manual) {
          if (!msg.info.ok) addLog(`更新失败：${msg.info.error || '网络异常'}`);
          else if (msg.info.updated) {
            addLog(`✅ 已更新到 v${msg.info.remoteVersion}，刷新页面生效…`);
            if (!runtime.__scUpdateReloading) {
              runtime.__scUpdateReloading = true;
              setTimeout(() => { try { window.location.reload(); } catch {} }, 800);
            }
          } else if (msg.info.hasUpdate) addLog(`🆕 发现新版本 v${msg.info.remoteVersion}，点顶部横幅更新`);
          else addLog(`当前已是最新版本 v${EXT_VERSION}`);
        }
        renderUpdateBanner();
      }
    };
    window.addEventListener('message', onBridgeMessage);

    try {
      const defLp = localStorage.getItem('sc_low_power_default');
      if (defLp && ['off', 'eco', 'ultra', 'zero'].includes(defLp) && runtime.config.ui.lowPower === 'off') {
        runtime.config.ui.lowPower = defLp;
      }
    } catch {}

    // ---------------- 3.5 多开 3D 渲染省电减负（仅降画质/帧率，零改游戏逻辑） ----------------
    function applyLowPowerMode() {
      const st = refs.stage;
      if (!st || !st.renderer || !st.composer) return;
      if (!st.__scOrigRender) {
        st.__scOrigRender = {
          maxRatio: st.maxRatio || 2,
          composerRender: st.composer.render.bind(st.composer),
          rendererRender: typeof st.renderer.render === 'function' ? st.renderer.render.bind(st.renderer) : null,
          stageResize: typeof st.resize === 'function' ? st.resize.bind(st) : null,
          stageSky: typeof st.sky === 'function' ? st.sky.bind(st) : null,
          hudUpdate: refs.hud && typeof refs.hud.update === 'function' ? refs.hud.update.bind(refs.hud) : null,
          shadowEnabled: Boolean(st.renderer.shadowMap?.enabled),
          bloomEnabled: st.bloom ? Boolean(st.bloom.enabled) : true
        };
      }
      const orig = st.__scOrigRender;
      const mode = runtime.config?.ui?.lowPower || 'off';
      const canvas = st.renderer.domElement;
      const w = Math.max(1, canvas?.clientWidth || window.innerWidth || 960);
      const h = Math.max(1, canvas?.clientHeight || window.innerHeight || 600);
      const isPoolWin = Boolean(window.__SC_POOL_WIN__);

      const setPoolZeroStyle = (on) => {
        try {
          const id = 'sc-pool-zero-css';
          let el = document.getElementById(id);
          if (on && isPoolWin) {
            if (!el) {
              el = document.createElement('style');
              el.id = id;
              el.textContent = `*,*::before,*::after{animation:none!important;transition:none!important;backdrop-filter:none!important;filter:none!important;box-shadow:none!important;}canvas,#hud,#sc-autopilot-root{display:none!important;}`;
              (document.head || document.documentElement).appendChild(el);
            }
          } else if (el) {
            el.remove();
          }
        } catch {}
      };

      if (mode === 'off') {
        setPoolZeroStyle(false);
        const hEl = document.getElementById('sc-autopilot-root');
        if (hEl) hEl.style.display = '';
        st.maxRatio = orig.maxRatio;
        if (st.renderer.shadowMap) st.renderer.shadowMap.enabled = orig.shadowEnabled;
        if (st.bloom) st.bloom.enabled = orig.bloomEnabled;
        st.renderer.setPixelRatio(Math.min(orig.maxRatio, window.devicePixelRatio || 1));
        st.composer.render = orig.composerRender;
        if (orig.rendererRender) st.renderer.render = orig.rendererRender;
        if (orig.stageResize) st.resize = orig.stageResize;
        if (orig.stageSky) st.sky = orig.stageSky;
        if (refs.hud && orig.hudUpdate) refs.hud.update = orig.hudUpdate;
        try {
          st.resize(w, h);
        } catch {}
        return;
      }

      if (mode === 'zero') {
        st.maxRatio = 1;
        if (st.renderer.shadowMap) st.renderer.shadowMap.enabled = false;
        if (st.bloom) st.bloom.enabled = false;
        const inGameReady = Boolean(refs.game && refs.hud && refs.net && !document.querySelector('form.lg-form'));
        try {
          st.renderer.setPixelRatio(1);
          st.renderer.setSize(1, 1, false);
          st.composer.setPixelRatio(1);
          st.composer.setSize(1, 1);
          const hEl = document.getElementById('sc-autopilot-root');
          // 仅后台单池小号进入游戏后才隐藏面板与离屏合成层，避免遮挡登录表单或正常浏览器页签
          if (hEl && isPoolWin && inGameReady) hEl.style.display = 'none';
          setPoolZeroStyle(inGameReady);
        } catch {}
        st.resize = function () {};
        if (orig.stageSky) st.sky = function () {};
        st.composer.render = function () {};
        if (isPoolWin && orig.rendererRender) {
          st.renderer.render = function () {};
        }
        // 后台单池 0fps 模式下将 HUD 纯 DOM 刷写节流至 2s 一次，避免 40 号高频无意义 DOM/合成层重绘
        if (isPoolWin && refs.hud && orig.hudUpdate) {
          let lastHudAt = 0;
          refs.hud.update = function (...args) {
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (now - lastHudAt < 2000) return;
            lastHudAt = now;
            return orig.hudUpdate(...args);
          };
        }
        return;
      }
      setPoolZeroStyle(false);
      if (orig.rendererRender) st.renderer.render = orig.rendererRender;
      if (refs.hud && orig.hudUpdate) refs.hud.update = orig.hudUpdate;
      const hEl = document.getElementById('sc-autopilot-root');
      if (hEl) hEl.style.display = '';

      const scale = mode === 'ultra' ? 0.45 : 0.6;
      const minFrameMs = mode === 'ultra' ? 333 : 83; // ultra≈3fps, eco≈12fps
      let lastDrawAt = 0;

      st.maxRatio = scale;
      if (st.renderer.shadowMap) st.renderer.shadowMap.enabled = false;
      if (st.bloom) st.bloom.enabled = false;
      if (orig.stageSky) st.sky = orig.stageSky;
      try {
        st.renderer.setPixelRatio(scale);
        st.renderer.setSize(w, h, false);
        // 缩小 EffectComposer 离屏 4x MSAA 浮点缓冲到 1x1，立即释放显存/统一内存
        st.composer.setPixelRatio(1);
        st.composer.setSize(1, 1);
        if (st.camera) {
          st.camera.aspect = w / h;
          st.camera.updateProjectionMatrix();
        }
      } catch {}

      st.resize = function (nw, nh) {
        const cw = Math.max(1, nw || w);
        const ch = Math.max(1, nh || h);
        try {
          st.renderer.setPixelRatio(scale);
          st.renderer.setSize(cw, ch, false);
          st.composer.setPixelRatio(1);
          st.composer.setSize(1, 1);
          if (st.camera) {
            st.camera.aspect = cw / ch;
            st.camera.updateProjectionMatrix();
          }
        } catch {}
      };

      st.composer.render = function () {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastDrawAt < minFrameMs) return;
        lastDrawAt = now;
        try {
          st.renderer.render(st.scene, st.camera);
        } catch {}
      };
    }

    window.__SC_APPLY_LOW_POWER__ = applyLowPowerMode;
    window.__SC_RENDER_ONE_FRAME__ = () => {
      const st = refs.stage;
      if (!st || !st.renderer || !st.scene || !st.camera) return false;
      const origRender = st.__scOrigRender?.rendererRender || st.renderer.render.bind(st.renderer);
      const zeroStyle = document.getElementById('sc-pool-zero-css');
      const hadZeroStyle = Boolean(zeroStyle);
      if (zeroStyle) zeroStyle.disabled = true;
      try {
        if (refs.hud && st.__scOrigRender?.hudUpdate) st.__scOrigRender.hudUpdate(0.016);
      } catch {}
      const canvas = st.renderer.domElement;
      const w = Math.max(320, canvas?.clientWidth || window.innerWidth || 400);
      const h = Math.max(240, canvas?.clientHeight || window.innerHeight || 300);
      try {
        st.renderer.setPixelRatio(1);
        st.renderer.setSize(w, h, false);
        st.camera.aspect = w / h;
        st.camera.updateProjectionMatrix();
        origRender(st.scene, st.camera);
        if (runtime.config?.ui?.lowPower === 'zero') {
          setTimeout(() => {
            try {
              st.renderer.setSize(1, 1, false);
              if (hadZeroStyle && zeroStyle) zeroStyle.disabled = false;
            } catch {}
          }, 450);
        }
        return true;
      } catch {
        if (hadZeroStyle && zeroStyle) zeroStyle.disabled = false;
        return false;
      }
    };
    window.__SC_SET_LOW_POWER__ = (mode) => {
      if (!['off', 'eco', 'ultra', 'zero'].includes(mode)) return false;
      runtime.config.ui.lowPower = mode;
      persistConfig();
      applyLowPowerMode();
      renderShell();
      return true;
    };
    window.__SC_SET_PRESET__ = (mode) => {
      const normalized = mode === 'auto' ? 'goldfarm' : mode === 'assist' ? 'smart' : mode;
      if (!['smart', 'goldfarm', 'fusion'].includes(normalized)) return false;
      applyPresetToConfig(runtime.config, normalized);
      runtime.autoPhaseTag = null;
      persistConfig();
      renderShell();
      return true;
    };
    if (refs.stage) applyLowPowerMode();

    try {
      window.postMessage({ source: BRIDGE_RES, type: 'REQUEST_CFG' }, window.location.origin);
    } catch {}

    // ---------------- 4. 网络门控与安全调用辅助 ----------------
    function canNetworkAction() {
      const now = Date.now();
      if (now < runtime.globalBackoffUntil) return false;
      const net = refs.net;
      if (!net) return false;
      if (net.busy || net.failing || net.merging) return false;
      if (Array.isArray(net.pins) && net.pins.length > 0) return false;
      return true;
    }

    // mod v0.0.5 防封：逐号种子参数差异化 + 操作抖动 + 错峰休息
    function antiBanSeed() {
      const ab = runtime.config.antiBan || (runtime.config.antiBan = { ...DEFAULT_CONFIG.antiBan });
      if (!ab.seed) {
        ab.seed = Math.floor(Math.random() * 1e9) + 1;
        persistConfig();
      }
      return ab.seed;
    }
    function seededRand(salt) {
      let h = antiBanSeed() ^ (salt * 2654435761);
      h = Math.imul(h ^ (h >>> 15), 2246822519);
      h ^= h >>> 13;
      return ((h >>> 0) % 10000) / 10000;
    }
    function antiBanJitterMs(baseMs, spread = 0.4) {
      if (runtime.config.antiBan?.enabled === false) return baseMs;
      return Math.round(baseMs * (1 - spread / 2 + Math.random() * spread));
    }
    function antiBanRestGate(g, now) {
      const ab = runtime.config.antiBan;
      if (!ab || ab.enabled === false || ab.restEnabled === false) return false;
      if (!runtime.nextRestAt) {
        const every = Math.max(30, Number(ab.restEveryMin) || 180) * 60000;
        runtime.nextRestAt = now + every * (0.7 + seededRand(7) * 0.6);
        return false;
      }
      if (now < runtime.nextRestAt) return false;
      if (!runtime.restUntil) {
        if (g.phase !== 'day' || !g.inCamp) return false; // 只在白天营内开始休息，不打断夜防/野外
        const restMs = Math.max(1, Number(ab.restMin) || 8) * 60000 * (0.5 + Math.random());
        runtime.restUntil = now + restMs;
        addLog(`🛌 错峰休息 ${Math.round(restMs / 60000)} 分钟（防封，可在设置关闭）`);
      }
      if (now < runtime.restUntil) {
        runtime.actionText = `错峰休息中（剩 ${Math.ceil((runtime.restUntil - now) / 60000)} 分钟）`;
        releaseAllBotKeys();
        return true;
      }
      runtime.restUntil = 0;
      const every = Math.max(30, Number(ab.restEveryMin) || 180) * 60000;
      runtime.nextRestAt = now + every * (0.7 + Math.random() * 0.6);
      addLog('🛌 休息结束，继续刷钻');
      return false;
    }

    function tryEconCall(actionKey, cooldownMs, fn, label) {
      const now = Date.now();
      if (!canNetworkAction()) return false;
      if (refs.hud?.claiming) return false;
      const minGap = antiBanJitterMs(actionKey === 'repair' ? 850 : 750, 0.5); // mod v0.0.5：操作间隔抖动
      if (now - runtime.lastEconAt < minGap) return false;
      if (actionKey !== 'repair' && now - runtime.lastClaimAt < 1000) return false;
      if (now < (runtime.econCooldowns[actionKey] || 0)) return false;

      let res = false;
      try {
        res = fn();
      } catch {
        runtime.econCooldowns[actionKey] = now + 5000;
        return false;
      }
      if (res === false) return false;

      runtime.lastEconAt = now;
      runtime.campErrandWaitSince = now;
      runtime.econCooldowns[actionKey] = now + cooldownMs;
      if (label) addLog(label);
      return true;
    }

    function tryClaimCall(claimKey, cooldownMs, fn, label) {
      const now = Date.now();
      if (!canNetworkAction()) return false;
      if (refs.hud?.claiming) return false;
      if (now - runtime.lastEconAt < 1200) return false;
      if (now < (runtime.claimCooldowns[claimKey] || 0)) return false;
      runtime.claimCooldowns[claimKey] = now + cooldownMs;
      runtime.lastClaimAt = now;
      try {
        const res = fn();
        if (label) addLog(label);
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            runtime.claimCooldowns[claimKey] = Date.now() + 45000;
          });
        }
        return true;
      } catch {
        runtime.claimCooldowns[claimKey] = Date.now() + 45000;
        return false;
      }
    }

    function getEffectiveSpeed(g) {
      const hero = g.hero || {};
      const base = F.HERO_BASE_SPEED;
      const boots = 1 + 0.08 * (g.relics?.boots || 0);
      const hungry = (hero.food ?? 100) < 30 ? 0.82 : 1;
      const storm = (g.stormT || 0) > 0 ? 0.6 : 1;
      return base * boots * hungry * storm;
    }

    function buildQuestStateSnapshot(g) {
      if (typeof g.questState === 'function') {
        try {
          return g.questState();
        } catch {}
      }
      return {
        gathered: g.gathered || 0,
        kills: g.kills || 0,
        vg: g.vg,
        vk: g.vk,
        bossKills: g.bossKills || 0,
        relics: g.relics || {},
        shelter: g.shelter || { lv: 0 },
        hero: g.hero || { w: 0 },
        survived: g.survived || 0,
        barracks: g.barracks || 0,
        mine: g.mine || 0,
        store: g.store || 0,
        squad: g.squad || [],
        cleared: g.cleared || [],
        ch: g.ch || 0,
        quest: { main: g.questMain || 0, daily: g.daily || null }
      };
    }

    function hasActiveBossQuest(g) {
      // 仅在「当前主线任务」明确卡大怪时才触发打大怪，不再因为日常 d_boss 或支线反复拉进大怪竞技场打断发育！
      const mainQ = F.getActiveMainQuest(g.questMain || 0);
      return Boolean(mainQ && mainQ.world === 'boss');
    }

    function dismissSignModalSoon(hud) {
      setTimeout(() => {
        try {
          if (hud?.modal && !hud.modal.classList.contains('hidden') && hud.modal.querySelector?.('.d-signcard')) {
            hud.modal.classList.add('hidden');
          }
        } catch {}
      }, 1400);
    }

    function dismissGamePopups(hud) {
      const now = Date.now();
      if (now - (runtime.lastPopupDismissAt || 0) < 700) return;
      runtime.lastPopupDismissAt = now;
      const seen = runtime.popupSeenAt || (runtime.popupSeenAt = {});

      const readyAfter = (key, delayMs) => {
        if (!seen[key]) {
          seen[key] = now;
          return delayMs <= 0;
        }
        return now - seen[key] >= delayMs;
      };
      const clearSeen = (key) => {
        if (seen[key]) delete seen[key];
      };

      try {
        // 1) 主线引导提示条（「知道了」）& 添加主屏提示 (a2hs)
        if (hud?.tipBox && !hud.tipBox.classList.contains('hidden') && hud.tipOk) {
          hud.tipOk.click();
          addLog('自动关闭引导提示「知道了」');
        } else {
          const tipBtn = document.querySelector?.('.h-tip:not(.hidden) .h-tipok');
          if (tipBtn && typeof tipBtn.click === 'function') tipBtn.click();
        }

        // 2) 限时礼包弹出卡片 (.h-offer .h-ofx) —— 不影响左侧折叠角标 .h-offbadge
        const offerClose = document.querySelector?.('.h-offer .h-ofx');
        if (offerClose && typeof offerClose.click === 'function') {
          if (readyAfter('offer', 600)) {
            offerClose.click();
            clearSeen('offer');
            addLog('自动关闭限时礼包弹窗');
          }
        } else {
          clearSeen('offer');
        }

        // 3) 版本更新公告弹窗 (.wn-wrap .wn-ok)
        const wnOk = document.querySelector?.('.wn-wrap .wn-ok');
        if (wnOk && typeof wnOk.click === 'function') {
          wnOk.click();
          addLog('自动关闭版本更新公告');
        }

        // 4) 王城新国王公告弹窗 (.k-news) —— 严格只点「知道了」(.w-act.alt)，绝不误点「去看看」
        const newsOk = document.querySelector?.('.k-news .w-act.alt');
        if (newsOk && typeof newsOk.click === 'function') {
          newsOk.click();
          addLog('自动关闭王城公告弹窗');
        }

        // 5) 3D 抽卡全屏遮罩（如领战令触发自动抽卡停在拆包/结算界面）
        const dsSkip = document.querySelector?.('.ds-skip');
        const dsRoot = dsSkip?.parentElement;
        if (dsRoot && !dsRoot.classList.contains('hidden')) {
          const dsTotal = dsRoot.querySelector?.('.ds-total:not(.hidden)');
          if (dsTotal && readyAfter('draw_done', 1400)) {
            dsRoot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            clearSeen('draw_done');
            clearSeen('draw_skip');
          } else if (dsSkip && readyAfter('draw_skip', 2600)) {
            dsSkip.click();
            clearSeen('draw_skip');
          }
        } else {
          clearSeen('draw_skip');
          clearSeen('draw_done');
        }

        // 6) hud.modal 严格按系统推送弹窗白名单自动关闭（绝不误关用户手动打开的设置/商店/排行/任务/军团面板）
        const modal = hud?.modal || document.querySelector?.('#hud .modal, .modal');
        if (modal && !modal.classList.contains('hidden')) {
          const panel = modal.dataset?.panel || '';
          if (panel === 'offline' || modal.querySelector?.('.m-offcard')) {
            if (readyAfter('modal_offline', 900)) {
              const btn = modal.querySelector?.('.rmclose');
              if (btn) btn.click();
              else modal.classList.add('hidden');
              clearSeen('modal_offline');
              addLog('自动关闭离线战报弹窗');
            }
          } else if (panel === 'invwel' || modal.querySelector?.('.d-invwel')) {
            const btn = modal.querySelector?.('.rmclose');
            if (btn) btn.click();
            else modal.classList.add('hidden');
            addLog('自动关闭邀请欢迎弹窗');
          } else if (panel === 'sign' || modal.querySelector?.('.d-signcard')) {
            const claimBtn = modal.querySelector?.('.d-signcard .d-abtn.ok:not([disabled])');
            if (runtime.config.claims.autoSign && claimBtn) {
              claimBtn.click();
              addLog('自动点击弹窗领取 7 天签到');
            } else if (readyAfter('modal_sign', 1200)) {
              const btn = modal.querySelector?.('.rmclose');
              if (btn) btn.click();
              else modal.classList.add('hidden');
              clearSeen('modal_sign');
            }
          } else if (panel === 'arena' || panel === 'siege' || modal.querySelector?.('.d-arenacard')) {
            // 仅在已有结算关闭钮 .rmclose 时（排除 arenaWait 加载中状态）延迟 1.8s 自动关闭
            const closeBtn = modal.querySelector?.('.d-arenacard .rmclose');
            if (closeBtn && readyAfter('modal_arena', 1800)) {
              closeBtn.click();
              clearSeen('modal_arena');
              addLog('自动关闭大怪/攻城结算弹窗');
            }
          }
        } else {
          clearSeen('modal_offline');
          clearSeen('modal_sign');
          clearSeen('modal_arena');
        }
      } catch {}
    }

    function canRunClaims(g, now) {
      const c = runtime.config.claims;
      const hud = refs.hud;
      if (!hud || hud.claiming || !canNetworkAction()) return;

      if (c.autoSign && hud.signReady) {
        if (
          tryClaimCall(
            'sign',
            50000,
            () => {
              const p = hud.onSign?.();
              dismissSignModalSoon(hud);
              return p;
            },
            '自动领取 7 天签到'
          )
        ) {
          return;
        }
      }

      if (c.autoVip && hud.meta?.vip?.daily && !hud.meta.vip.claimed) {
        if (tryClaimCall('vip', 50000, () => hud.onVipClaim?.(), '自动领取 VIP 每日礼包')) return;
      }

      if (c.autoWeekly && hud.meta?.weekly?.mine && !hud.meta.weekly.mine.claimed) {
        if (tryClaimCall('weekly', 60000, () => hud.onWeekly?.(), '自动领取周榜奖励')) return;
      }

      if (c.autoPass && hud.meta?.pass) {
        const p = hud.meta.pass;
        const cappedTier = Math.min(F.MAX_PASS_TIER, Math.floor(Number(p.tier) || 0));
        if (cappedTier >= 1 && cappedTier <= F.MAX_PASS_TIER) {
          let hasUnclaimed = false;
          for (let t = 1; t <= cappedTier; t++) {
            if (!Array.isArray(p.free) || !p.free.includes(t)) {
              hasUnclaimed = true;
              break;
            }
            if (p.paid === p.season && (!Array.isArray(p.prem) || !p.prem.includes(t))) {
              hasUnclaimed = true;
              break;
            }
          }
          if (hasUnclaimed) {
            if (tryClaimCall('pass', 55000, () => hud.onPassClaimAll?.(), `自动领取战令奖励 (≤${cappedTier}级)`)) return;
          }
        }
      }

      if (!c.autoQuest) return;

      const qs = buildQuestStateSnapshot(g);
      const facts = g.facts || {};

      // 1. 主线任务完成后第一时间秒领（2.5s 冷却实现连续多任务秒链领）
      const mainReady = F.getClaimableMainQuest(qs, facts);
      if (mainReady) {
        if (
          tryClaimCall(
            `quest_main_${mainReady.id}`,
            2500,
            () => hud.onClaim?.(mainReady.id),
            `自动领取主线 #${mainReady.index + 1} (${mainReady.id})`
          )
        ) {
          return;
        }
      }

      // 2. 日常任务：全部已达标任务自动领取
      if (now - runtime.lastQuestSyncAt > 8000) {
        runtime.lastQuestSyncAt = now;
        const dailyList = F.getClaimableDailyQuests(qs, facts, Boolean(g.leftVillage));
        for (const dq of dailyList) {
          if (
            tryClaimCall(
              `quest_${dq.id}`,
              25000,
              () => hud.onClaim?.(dq.id),
              `自动领取日常 (${dq.id})`
            )
          ) {
            return;
          }
        }

        // 出村后若正好卡在 wopen ("打开大地图") 且还没拿到 city facts，主动轻量刷一次大地图完成该任务
        const curMain = F.getActiveMainQuest(g.questMain || 0);
        if (
          curMain?.id === 'wopen' &&
          g.leftVillage &&
          g.phase === 'day' &&
          g.left > 15 &&
          refs.world &&
          !refs.world.isOpen &&
          !(facts.city >= 1) &&
          now - (runtime.lastWorldPingAt || 0) > 25000
        ) {
          runtime.lastWorldPingAt = now;
          try {
            refs.world.open?.();
            setTimeout(() => {
              try {
                if (refs.world?.isOpen && !runtime.botBossCampingOpen && !runtime.botEscapeWorldOpen) {
                  refs.world.close?.();
                }
              } catch {}
            }, 900);
            addLog('自动打开大地图以完成「打开大地图」主线');
          } catch {}
        }
      }
    }

    async function dispatchFarthestCaravan(g, manual = false) {
      const world = refs.world;
      const net = refs.net;
      if (!world || !net || !canNetworkAction()) return false;
      const now = Date.now();
      if (!manual && now - runtime.lastCaravanAttemptAt < 12000) return false;
      runtime.lastCaravanAttemptAt = now;

      if (!world.data && typeof world.refresh === 'function') {
        try {
          await world.refresh();
        } catch {
          return false;
        }
      }

      const res = P.evaluateCaravanDispatch({
        enabled: manual ? true : runtime.config.caravan.enabled,
        caravanUnit: runtime.config.caravan.unit,
        shelterLv: g.shelter?.lv || 0,
        phase: g.phase,
        left: g.left,
        arena: g.arena,
        down: g.down,
        incomingCount: refs.hud?.inc?.size || 0,
        squad: g.squad || [],
        worldData: world.data,
        myId: world.myId
      });

      if (!res.ok) {
        if (manual) addLog(`商队未发车: ${res.reason}`);
        return false;
      }

      try {
        addLog(`派遣商队 [${res.unitKey}×1] -> 商站 #${res.post.id} (${Math.round(res.dist)}m, 预计+${res.reward.gem}钻)`);
        await world.onState?.('flush');
        await net.march({ type: 'post', id: res.post.id }, res.army);
        await world.onState?.('reload');
        await world.refresh?.();
        return true;
      } catch (err) {
        const msg = err?.message || '';
        if (msg === 'rate' || msg === 'busy') setBackoff(12000, `商队 ${msg}`);
        addLog(`商队发车失败: ${msg || 'err'}`);
        return false;
      }
    }

    async function tryWorldBossAndRaid(g, questDir = null) {
      const world = refs.world;
      const wCfg = runtime.config.world;
      if (!world || !canNetworkAction()) return false;
      const now = Date.now();

      const combatAlliesCount = (g.squad || []).filter((u) => u && (u.hp == null || u.hp > 0) && u.t !== 'worker').length;
      const heroHpOk = (g.hero?.hp ?? 100) / Math.max(1, g.maxHp || 100) >= 0.72;
      const mainQNow = F.getActiveMainQuest(g.questMain || 0);
      const isMainBossQuest = Boolean(mainQNow && mainQNow.world === 'boss');
      const allowQuestBoss = wCfg.bossMode === 'quest' || runtime.autoPhaseTag === 'goldfarm_prep';
      const wantBoss =
        combatAlliesCount >= 2 &&
        heroHpOk &&
        (wCfg.bossMode === 'always' ||
          (allowQuestBoss && (isMainBossQuest || Boolean(questDir?.wantBoss)) && (g.power || 0) >= 240));

      if (wCfg.bossMode === 'hunt') {
        ensureBossHooks(refs.net, world, refs.hud);
        if (g.phase === 'day' && g.left >= 18 && !g.arena && !g.down && g.leftVillage && now >= (runtime.bossHourUntil || 0)) {
          // 1) 后台轮询扫描全图 5 大区块（每 3.0s 扫 1 个区块，并同步到集群共享雷达 + 拿回队友已锁定列表，21 号合力 0.5 秒覆盖全图！）
          const SECTORS = [
            [30, 30],
            [90, 30],
            [30, 90],
            [90, 90],
            [60, 60]
          ];
          const net = refs.net || world.net;
          if (net && typeof net.worldArea === 'function' && !runtime.bossScanBusy && now - (runtime.lastBossScanAt || 0) >= 3000) {
            runtime.bossScanBusy = true;
            runtime.lastBossScanAt = now;
            const [sx, sy] = SECTORS[runtime.bossScanSectorIdx % SECTORS.length];
            runtime.bossScanSectorIdx = (runtime.bossScanSectorIdx + 1) % SECTORS.length;
            net
              .worldArea(sx, sy, 35)
              .then(async (areaData) => {
                const cache = runtime.worldBossCache || (runtime.worldBossCache = {});
                const ts = Date.now();
                const seenIds = new Set();
                const freshList = [];
                const deadIds = [];
                for (const b of areaData?.bosses || []) {
                  if (!b || b.id == null) continue;
                  seenIds.add(b.id);
                  if (Number(b.hp) > 0) {
                    cache[b.id] = { ...b, _seenAt: ts };
                    freshList.push(b);
                  } else {
                    delete cache[b.id];
                    deadIds.push(b.id);
                  }
                }
                const a = areaData?.area;
                for (const [k, v] of Object.entries(cache)) {
                  if (!v || ts - (v._seenAt || 0) > 40000) {
                    delete cache[k];
                  } else if (a && v.x >= a.x0 && v.x <= a.x1 && v.y >= a.y0 && v.y <= a.y1 && !seenIds.has(v.id)) {
                    delete cache[k];
                    deadIds.push(v.id);
                  }
                }
                const syncRes = await bossBrokerCall('sync', { bosses: freshList, deadIds });
                if (syncRes && syncRes.ok) {
                  runtime.bossBrokerClaimedIds = Array.isArray(syncRes.claimedIds) ? syncRes.claimedIds : [];
                  for (const sb of Array.isArray(syncRes.bosses) ? syncRes.bosses : []) {
                    if (sb && sb.id != null && Number(sb.hp) > 0) {
                      cache[sb.id] = { ...sb, _seenAt: Math.max(ts, Number(sb.seenAt) || ts) };
                    }
                  }
                }
              })
              .catch(() => {})
              .finally(() => {
                runtime.bossScanBusy = false;
              });
          }

          // 2) 优先执行集群 CDP 中心排他派单（1 怪严格只派 1 个我方号，零撞车零代理依赖）；
          //    非集群独立号或本机大号走 broker/本地自主抢怪
          const squadOk = (g.squad?.length || 0) >= Math.max(4, Math.floor((g.cap || 0) * 0.65));
          const huntReady = combatAlliesCount >= Math.min(6, Math.max(2, (g.cap || 0) - (g.workers || 0))) && heroHpOk && squadOk;
          const fleetCoordActive = now - (Number(window.__SC_FLEET_BOSS_COORD__) || 0) < 8000;
          const assignedBoss = window.__SC_ASSIGNED_BOSS__;
          if (assignedBoss && now - (assignedBoss.assignedAt || 0) > 6000) {
            window.__SC_ASSIGNED_BOSS__ = null;
          }
          if (huntReady && assignedBoss && now - (assignedBoss.assignedAt || 0) <= 6000 && typeof world.onBossFight === 'function') {
            window.__SC_ASSIGNED_BOSS__ = null;
            runtime.lastBossFightAt = now;
            runtime.bossQuotaUsed = (runtime.bossQuotaUsed || 0) + 1;
            runtime.lastHuntBossLv = assignedBoss.lv;
            runtime.lastHuntBossId = assignedBoss.id;
            const hpPct = assignedBoss.max > 0 ? Math.round((assignedBoss.hp / assignedBoss.max) * 100) : 100;
            addLog(`🐉 集群独占派单：挑战 Lv.${assignedBoss.lv} 大怪 #${assignedBoss.id} (血量 ${hpPct}% · 门槛Lv.${assignedBoss.effectiveMinLv || '?'}+)`);
            Promise.resolve(world.onBossFight({ id: assignedBoss.id, lv: assignedBoss.lv, hp: assignedBoss.hp, max: assignedBoss.max })).finally(() => {
              setTimeout(() => {
                try {
                  const gCheck = refs.game;
                  if (gCheck && !gCheck.arena) {
                    runtime.failedBossUntil[assignedBoss.id] = Date.now() + 25000;
                    delete runtime.worldBossCache[assignedBoss.id];
                    runtime.bossDeadReport.push(assignedBoss.id);
                  }
                } catch {}
              }, 2600);
            });
            return true;
          }
          if (!fleetCoordActive && huntReady && !runtime.bossClaimPending && now - (runtime.lastBossFightAt || 0) >= 4200) {
            const cache = runtime.worldBossCache || (runtime.worldBossCache = {});
            for (const b of world.data?.bosses || []) {
              if (b && b.id != null && Number(b.hp) > 0) cache[b.id] = { ...b, _seenAt: now };
            }
            const poolBosses = Object.values(cache).filter((b) => b && Number(b.hp) > 0 && now - (b._seenAt || 0) <= 40000);
            const livePower = Number(g.power) || Number(g.summary?.()?.power) || 0;
            const pick = P.selectWorldBossHuntTarget({
              bosses: poolBosses,
              shelterLv: g.shelter?.lv || 1,
              power: livePower,
              minLv: Number(wCfg.bossHuntMinLv) > 0 ? Number(wCfg.bossHuntMinLv) : null,
              minuteOfHour: new Date(now).getMinutes(),
              quotaUsed: (() => { const h = new Date(now).getHours(); if (runtime.bossQuotaHour !== h) { runtime.bossQuotaHour = h; runtime.bossQuotaUsed = 0; } return runtime.bossQuotaUsed || 0; })(),
              failedIds: runtime.failedBossUntil,
              claimedIds: runtime.bossBrokerClaimedIds,
              nowMs: now
            });
            if (pick?.boss && typeof world.onBossFight === 'function') {
              const boss = pick.boss;
              runtime.bossClaimPending = true;
              bossBrokerCall('claim', { bossId: boss.id, ttlMs: 22000 })
                .then((claimRes) => {
                  runtime.bossClaimPending = false;
                  if (claimRes && claimRes.ok === false) {
                    runtime.failedBossUntil[boss.id] = Date.now() + 20000;
                    if (claimRes.reason === 'dead') delete runtime.worldBossCache[boss.id];
                    return;
                  }
                  const gNow = refs.game;
                  if (!gNow || gNow.arena || gNow.down || gNow.phase !== 'day' || gNow.left < 15) {
                    bossBrokerCall('release', { bossId: boss.id, killed: false });
                    return;
                  }
                  runtime.lastBossFightAt = Date.now();
                  runtime.bossQuotaUsed = (runtime.bossQuotaUsed || 0) + 1;
                  runtime.lastHuntBossLv = boss.lv;
                  runtime.lastHuntBossId = boss.id;
                  const hpPct = boss.max > 0 ? Math.round((boss.hp / boss.max) * 100) : 100;
                  addLog(`🐉 独占抢怪：挑战 Lv.${boss.lv} 大怪 #${boss.id} (血量 ${hpPct}% · 门槛Lv.${pick.effectiveMinLv}+)`);
                  Promise.resolve(world.onBossFight({ id: boss.id, lv: boss.lv, hp: boss.hp, max: boss.max })).finally(() => {
                    setTimeout(() => {
                      try {
                        const gCheck = refs.game;
                        if (gCheck && !gCheck.arena) {
                          runtime.failedBossUntil[boss.id] = Date.now() + 25000;
                          delete runtime.worldBossCache[boss.id];
                          bossBrokerCall('release', { bossId: boss.id, killed: false });
                        }
                      } catch {}
                    }, 2600);
                  });
                })
                .catch(() => {
                  runtime.bossClaimPending = false;
                });
              return true;
            }
          }
        }
        // hunt 模式绝不滞留大地图
        if (world.isOpen && !g.arena && !runtime.botEscapeWorldOpen) {
          world.close?.();
        }
      } else if (wantBoss && g.phase === 'day' && !g.arena && !g.down && g.leftVillage) {
        if (wCfg.bossCampWorld && !world.isOpen && now >= runtime.bossCampManualPauseUntil && now - runtime.lastBossFightAt > 25000) {
          runtime.botBossCampingOpen = true;
          runtime.botBossCampOpenedAt = now;
          world.open();
          addLog('打开大地图检索合适大怪');
          return true;
        }

        if (world.data?.bosses?.length && now - runtime.lastBossFightAt > 12000) {
          const failedMap = runtime.failedBossUntil || (runtime.failedBossUntil = {});
          const eligibleBosses = world.data.bosses.filter((b) => b && !(failedMap[b.id] > now));
          const boss = P.selectWorldBoss(eligibleBosses, g.shelter?.lv || 1, wCfg.bossLevelOffset, {
            maxOverRecommended: wCfg.bossMode === 'quest' ? 1 : null
          });
          if (boss && typeof world.onBossFight === 'function') {
            runtime.lastBossFightAt = now;
            runtime.botBossCampingOpen = false;
            runtime.botBossCampOpenedAt = 0;
            addLog(`挑战大地图 Lv.${boss.lv} 大怪`);
            Promise.resolve(world.onBossFight({ id: boss.id, lv: boss.lv, hp: boss.hp, max: boss.max }))
              .catch((e) => {
                const m = e?.message || '';
                if (m === 'boss_hour' || m === 'rate' || m === 'busy') setBackoff(20000, `boss_${m}`);
              })
              .finally(() => {
                // 关键防死锁：若发起挑战 2.5s 后仍未进入竞技场且大地图依然开着，立刻关闭大地图并拉黑该大怪 5 分钟 + 冷却 90s，绝不冻住主世界！
                setTimeout(() => {
                  try {
                    const gNow = refs.game;
                    const wNow = refs.world;
                    if (gNow && !gNow.arena) {
                      failedMap[boss.id] = Date.now() + 300000;
                      runtime.lastBossFightAt = Date.now() + 90000;
                      if (wNow?.isOpen && !runtime.botEscapeWorldOpen) {
                        wNow.close?.();
                        addLog(`大怪 #${boss.id} 挑战未进场（可能已满次/不可达），已自动关闭大地图防停帧`);
                      }
                    }
                  } catch {}
                }, 2500);
              });
            return true;
          }
          // 大地图已加载完但没有匹配等级的大怪：立刻关闭大地图回老家继续刷资源（绝不永久冻住老家时钟！）
          if (world.isOpen && !runtime.botEscapeWorldOpen && (runtime.botBossCampingOpen || now - (runtime.worldOpenGuardSince || now) >= 4000)) {
            runtime.botBossCampingOpen = false;
            runtime.lastBossFightAt = now + 60000;
            world.close?.();
            addLog('大地图暂无可打大怪 · 自动返回老家继续发育');
            return false;
          }
        } else if (runtime.botBossCampingOpen && world.isOpen && now - (runtime.botBossCampOpenedAt || 0) >= 6500) {
          runtime.botBossCampingOpen = false;
          runtime.lastBossFightAt = now + 45000;
          world.close?.();
          addLog('大地图加载超时 · 自动返回老家防止冻结');
          return false;
        }
      } else if (runtime.botBossCampingOpen && world.isOpen) {
        runtime.botBossCampingOpen = false;
        world.close?.();
        addLog('条件变化 · 自动退出大地图返回老家');
      }

      // 兜底防大地图永久停帧看门狗：挂机开启时若非避险状态大地图连续打开超 15 秒且未进竞技场，自动关掉恢复主世界时钟
      if (world.isOpen && !g.arena && !runtime.botEscapeWorldOpen) {
        if (!runtime.worldOpenGuardSince) runtime.worldOpenGuardSince = now;
        else if (now - runtime.worldOpenGuardSince >= 15000) {
          runtime.worldOpenGuardSince = 0;
          runtime.botBossCampingOpen = false;
          runtime.lastBossFightAt = Math.max(runtime.lastBossFightAt || 0, now + 60000);
          try {
            world.close?.();
            addLog('🛡️ 防冻看门狗：大地图滞留超 15s，已自动关闭恢复主世界运行');
          } catch {}
        }
      } else {
        runtime.worldOpenGuardSince = 0;
      }

      // 攻城/王城部队到达城下自动点「开打」(onSiegeFight)：彻底根治「没来开打，部队返回」导致主线卡 0/1 的问题！
      const myMarches = (world.data?.marches || []).filter((m) => m && m.userId === world.myId && m.state !== 'done');
      const activeAttackMarch = myMarches.find((m) => m.kind === 'attack' || m.kind === 'king');
      const readySiegeMarch = myMarches.find((m) => m.state === 'wait');
      if (readySiegeMarch && !g.arena && !g.down && !runtime.siegeTriggerPending && now - (runtime.lastSiegeTriggerAt || 0) > 6000) {
        runtime.siegeTriggerPending = true;
        runtime.lastSiegeTriggerAt = now;
        addLog(`${readySiegeMarch.kind === 'king' ? '王城争夺' : '攻城'}部队已抵城下 · 自动点击「开打」进入战斗`);
        try {
          await world.onSiegeFight?.(readySiegeMarch);
          return true;
        } catch (err) {
          const m = err?.message || '';
          if (m === 'rate' || m === 'busy') setBackoff(12000, `siege_${m}`);
          addLog(`自动开打攻城失败: ${m || 'err'}`);
          return false;
        } finally {
          runtime.siegeTriggerPending = false;
        }
      }

      // 若有攻城/王城部队正在行军途中（即使大地图窗口未打开），每 4s 静默后台拉一次行军状态，确保一到城下立刻秒点「开打」
      if ((activeAttackMarch || now - runtime.lastRaidAttemptAt < 180000 || now - (runtime.lastKingAttemptAt || 0) < 180000) && now - runtime.lastWorldPollAt > 4000) {
        runtime.lastWorldPollAt = now;
        try {
          await world.refresh?.();
        } catch {}
      }

      // 主线「加入/创建联盟 (wally)」及王城前置：按用户配置的联盟策略自动加入开放联盟或自建联盟
      const allyPolicy = wCfg.alliancePolicy || 'join_or_create';
      const needAllyNow = Boolean(questDir?.wantAlly && allyPolicy !== 'off' && g.leftVillage && !world.data?.me?.allianceId);
      if (needAllyNow && !runtime.allyActionPending && now - (runtime.lastAllyAttemptAt || 0) > 35000 && refs.net) {
        runtime.allyActionPending = true;
        runtime.lastAllyAttemptAt = now;
        try {
          const mine = await refs.net.myAlliance?.().catch(() => null);
          if (mine?.alliance) {
            await world.refresh?.();
          } else {
            let joined = false;
            if (allyPolicy === 'join_or_create' || allyPolicy === 'join') {
              const listRes = await refs.net.alliances?.('').catch(() => null);
              const openList = (listRes?.list || [])
                .filter((a) => a && a.id && a.mode !== 'apply' && (Number(a.members) || 0) < 78)
                .sort((a, b) => (Number(b.power) || 0) - (Number(a.power) || 0));
              for (const cand of openList.slice(0, 3)) {
                try {
                  const jr = await refs.net.joinAlliance(cand.id);
                  if (!jr?.applied) {
                    joined = true;
                    addLog(`🤝 已自动加入开放联盟 [${cand.tag}] ${cand.name} 完成主线`);
                    await world.refresh?.();
                    break;
                  }
                } catch {}
              }
            }
            if (!joined && (allyPolicy === 'join_or_create' || allyPolicy === 'create')) {
              const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
              const tag = `S${suffix.slice(0, 3)}`.slice(0, 4);
              const name = `SunCrown_${suffix}`;
              await world.onState?.('flush');
              await refs.net.createAlliance(name, tag);
              await world.onState?.('reload');
              await world.refresh?.();
              addLog(`🏰 未找到可直加开放联盟 · 已自动创建联盟 [${tag}] ${name} 完成主线`);
            }
          }
        } catch (err) {
          const m = err?.message || '';
          if (m === 'rate' || m === 'busy') setBackoff(15000, `ally_${m}`);
          else addLog(`自动处理联盟任务暂缓: ${m || 'err'}`);
        } finally {
          runtime.allyActionPending = false;
        }
        return true;
      }

      // 主线「参加一次王城争夺 (king1)」：需已加入联盟 + 至少 10 名非矿工战斗兵，派兵到王城 (60,60) 并在城下自动开打
      const incomingCount = refs.hud?.inc?.size || 0;
      const wantKing = Boolean(questDir?.wantKing);
      if (wantKing && !world.data?.me?.allianceId && now - runtime.lastWorldPollAt > 12000) {
        runtime.lastWorldPollAt = now;
        try {
          await world.refresh?.();
        } catch {}
      }
      if (
        wantKing &&
        world.data?.me?.allianceId &&
        world.kingRel?.() !== 'ally' &&
        !activeAttackMarch &&
        incomingCount === 0 &&
        g.phase === 'day' &&
        g.left > 20 &&
        !g.arena &&
        !g.down &&
        now - (runtime.lastKingAttemptAt || 0) > 30000
      ) {
        const buildKingArmy = (excludeMage) => {
          const map = {};
          for (const u of g.squad || []) {
            if (!u || u.t === 'worker') continue;
            if (excludeMage && (u.t === 'e_flamesage' || u.t === 'mage')) continue;
            if (!map[u.t]) map[u.t] = { t: u.t, n: 0, cList: [] };
            map[u.t].n++;
            if (u.c) map[u.t].cList.push(u.c);
          }
          const arr = Object.values(map).map((x) => (x.cList.length ? { t: x.t, n: x.n, c: x.cList } : { t: x.t, n: x.n }));
          return { arr, total: arr.reduce((s, x) => s + x.n, 0) };
        };
        let pick = buildKingArmy(Boolean(wCfg.raidExcludeMage));
        if (pick.total < 10) pick = buildKingArmy(false);
        if (pick.total >= 10) {
          runtime.lastKingAttemptAt = now;
          try {
            addLog(`👑 自动外派 ${pick.total} 名战斗兵参加王城争夺（到城下将自动开打完成主线）`);
            await world.onState?.('flush');
            await refs.net.march({ type: 'king', id: 'king' }, pick.arr);
            await world.onState?.('reload');
            await world.refresh?.();
            return true;
          } catch (err) {
            const m = err?.message || '';
            if (m === 'rate' || m === 'busy') setBackoff(15000, `king_${m}`);
            else addLog(`王城争夺派兵暂缓: ${m || 'err'}`);
            return false;
          }
        }
      }

      const wantRaid = Boolean(wCfg.raidEnabled || questDir?.wantAttack);
      if (wantRaid && !world.data?.cities?.length && now - runtime.lastWorldPollAt > 12000) {
        runtime.lastWorldPollAt = now;
        try {
          await world.refresh?.();
        } catch {}
      }
      if (
        wantRaid &&
        !activeAttackMarch &&
        incomingCount === 0 &&
        g.phase === 'day' &&
        g.left > 22 &&
        !g.arena &&
        !g.down &&
        (g.shelter?.lv || 0) >= 12 &&
        world.data?.cities?.length &&
        now - runtime.lastRaidAttemptAt > 25000
      ) {
        const myCity = world.data.me?.city;
        const myPower = g.power || myCity?.power || 0;
        const targetCity = P.selectLowPowerCity(world.data.cities, {
          myId: world.myId,
          myAllianceId: world.data.me?.allianceId,
          myPower,
          maxRatio: questDir?.wantAttack && !wCfg.raidEnabled ? Math.min(0.55, wCfg.raidMaxRatio) : wCfg.raidMaxRatio,
          allowNpc: true
        });
        if (targetCity) {
          const armyMap = {};
          for (const u of g.squad || []) {
            if (!u || u.t === 'worker') continue;
            if (wCfg.raidExcludeMage && (u.t === 'e_flamesage' || u.t === 'mage')) continue;
            if (!armyMap[u.t]) armyMap[u.t] = { t: u.t, n: 0, cList: [] };
            armyMap[u.t].n++;
            if (u.c) armyMap[u.t].cList.push(u.c);
          }
          const army = Object.values(armyMap).map((x) => (x.cList.length ? { t: x.t, n: x.n, c: x.cList } : { t: x.t, n: x.n }));
          const totalSent = army.reduce((s, x) => s + x.n, 0);
          if (totalSent >= 3) {
            runtime.lastRaidAttemptAt = now;
            try {
              addLog(`外派 ${totalSent} 兵进攻 ${targetCity.name || '沙匪营地'} (战力 ${targetCity.defPower ?? targetCity.power})，到城下将自动开打`);
              await world.onState?.('flush');
              await refs.net.march({ type: 'city', id: targetCity.id }, army);
              await world.onState?.('reload');
              await world.refresh?.();
              return true;
            } catch (err) {
              const m = err?.message || '';
              if (m === 'rate' || m === 'busy') setBackoff(15000, `march_${m}`);
              return false;
            }
          }
        }
      }

      if (world.isOpen && now - runtime.lastWorldPollAt > 28000) {
        runtime.lastWorldPollAt = now;
        try {
          await world.loadArea?.();
        } catch {}
      }

      return false;
    }

    // ---------------- 2.5 交易市场实时行情扫描与安全自动变现引擎 ----------------
    async function refreshMarketSnapshot(force = false) {
      const net = refs.net || refs.market?.net;
      if (!net || typeof net.api !== 'function' || runtime.marketBusy) return runtime.marketSnapshot;
      const now = Date.now();
      // mod v0.0.3：有可卖溢出时快照缓存 75s -> 15s，避免行情/挂单状态滞后拖慢补单
      const pollCacheMs = runtime.marketFastPoll ? 15000 : 60000;
      if (!force && runtime.marketSnapshot && now - runtime.lastMarketPollAt < pollCacheMs) {
        return runtime.marketSnapshot;
      }
      runtime.marketBusy = true;
      runtime.lastMarketPollAt = now;
      try {
        const token = runtime.config.market?.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4：盘口按 sellToken 拉（BEM 时拉 BEM 盘口算地板/深度）
        // mod v0.0.4：钻盘口跨页拉 3 页合并（sort=price 是整单总价序，单价地板/深度须跨页按单价算，BEM 盘尤其明显）
        const [gemPages, relicRes, cardRes, mineRes, awayRes] = await Promise.all([
          Promise.all([0, 1, 2].map((pg) => net.api(`/market?kind=gem&token=${token}&sort=price&page=${pg}`).catch(() => null))),
          net.api(`/market?kind=relic&token=${token}&sort=price&page=0`).catch(() => null),
          net.api(`/market?kind=card&token=${token}&sort=price&page=0`).catch(() => null),
          net.api('/market/mine?lang=zh').catch(() => null),
          net.api('/world/elites-out').catch(() => null)
        ]);
        const gemListAll = gemPages.flatMap((r) => (Array.isArray(r?.list) ? r.list : []));
        const bemUsd = Number(gemPages.find((r) => Number(r?.bemUsd) > 0)?.bemUsd || relicRes?.bemUsd || cardRes?.bemUsd || 0) || 0;
        const orderBook = P.analyzeMarketOrderBook({
          gemList: gemListAll,
          relicList: relicRes?.list || [],
          cardList: cardRes?.list || [],
          token,
          bemUsd
        });

        const mCfg = runtime.config.market;
        const lvNow = refs.game?.shelter?.lv || 0;
        // 仅当真正拉到全服钻石盘口有效报价时才动态校准，绝不在网络抖动返回空盘口时覆盖为过时默认价！
        const hasLiveGemBook = Boolean(orderBook && (orderBook.gemDepthRefUnit > 0 || orderBook.gemLowestUnit > 0));
        if (mCfg && hasLiveGemBook && mCfg.dynamicAuto && lvNow >= F.MARKET_CFG.MIN_SELL_HOME_LV) {
          const prevFloor = Number(mCfg.floorUnitPrice) || 0;
          const prevBatch = Number(mCfg.batchQty) || 0;
          const prevReserve = Number(mCfg.reserveGems) || 0;
          const dyn = P.computeDynamicMarketConfig({
            orderBook,
            bemUsd,
            currentCfg: { ...mCfg, token },
            presetMode: runtime.config.presetMode,
            shelterLv: lvNow,
            weaponIdx: refs.game?.hero?.w || 0,
            barracksLv: refs.game?.barracks || 0
          });
          Object.assign(mCfg, dyn);
          const changed =
            Math.abs(prevFloor - dyn.floorUnitPrice) > Math.max(0.00005, prevFloor * 0.03) ||
            prevBatch !== dyn.batchQty ||
            prevReserve !== dyn.reserveGems;
          if (changed) {
            persistConfig();
            const resNote = dyn.reserveGems > 0 ? ` · 安全留底 ${dyn.reserveGems} 钻` : '';
            // mod v0.0.3：校准日志显示实时地板价与选定挂单单价
            addLog(`🤖 动态市场校准：${dyn.token} · 地板价 ${dyn.liveFloorUnit ? P.formatUnitPrice(dyn.liveFloorUnit) : '--'} · 挂单单价 ${dyn.chosenUnitPrice ? P.formatUnitPrice(dyn.chosenUnitPrice) : '--'} · 每单 ${dyn.batchQty} 钻${resNote}`);
          }
        }
        const awayCardIds = Array.isArray(awayRes?.cards) ? awayRes.cards : [];
        const soldArr = Array.isArray(mineRes?.sold) ? mineRes.sold : [];
        let soldBemRaw = 0;
        let soldUsdtRaw = 0;
        for (const s of soldArr) {
          if (!s) continue;
          if (s.token === 'USDT') soldUsdtRaw += Number(s.net) || 0;
          else soldBemRaw += Number(s.net) || 0;
        }
        const snapshot = {
          at: now,
          token,
          bemUsd,
          marketOn: mineRes?.rules ? Boolean(mineRes.rules.on) : true,
          balance: mineRes?.balance || { BEM: 0, USDT: 0 },
          listings: Array.isArray(mineRes?.listings) ? mineRes.listings : [],
          box: Array.isArray(mineRes?.box) ? mineRes.box : [],
          soldCount: soldArr.length,
          soldBemRaw,
          soldUsdtRaw,
          awayCardIds,
          orderBook
        };
        runtime.marketSnapshot = snapshot;
        runtime.marketLastError = '';
        // mod v0.0.3：记录挂单首次见到时间（圣物过期清理/改价年龄判定，服务端无时间戳时兜底），持久化防刷新重置
        try {
          const seen = runtime.listingFirstSeen || (runtime.listingFirstSeen = {});
          const aliveIds = new Set();
          for (const li of snapshot.listings) {
            if (!li || !li.id) continue;
            aliveIds.add(String(li.id));
            if (!seen[li.id]) seen[li.id] = Number(li.at || li.createdAt || 0) || now;
          }
          for (const id of Object.keys(seen)) if (!aliveIds.has(String(id))) delete seen[id];
          localStorage.setItem('sc_listing_first_seen_v1', JSON.stringify(seen));
        } catch {}
        return snapshot;
      } catch (err) {
        runtime.marketLastError = err?.message || 'net_err';
        return runtime.marketSnapshot;
      } finally {
        runtime.marketBusy = false;
      }
    }

    async function executeMarketListing(body, label) {
      const market = refs.market;
      const net = market?.net || refs.net;
      if (!market || typeof market.flush !== 'function' || typeof market.onChanged !== 'function') {
        addLog('市场挂单需刷新一次游戏页激活市场模块（当前仅可预览行情）');
        return { ok: false, reason: 'need_page_refresh' };
      }
      if (!net || !canNetworkAction() || runtime.marketBusy) {
        return { ok: false, reason: 'busy' };
      }
      runtime.marketBusy = true;
      try {
        await market.flush();
        await net.api('/market/list', { method: 'POST', body });
        await market.onChanged();
        runtime.lastMarketListAt = Date.now();
        addLog(`💰 自动挂单成功：${label}`);
        return { ok: true };
      } catch (err) {
        const msg = err?.message || 'unknown';
        // mod v0.0.3：限流类失败只挡 20s（与全局退避对齐），退避一过钻单优先重试；其它失败仍挡 60s
        runtime.marketFailUntil = Date.now() + (msg === 'rate' || msg === 'busy' ? 20000 : 60000);
        if (msg === 'rate' || msg === 'busy') setBackoff(15000, `market_${msg}`);
        const cnErr = msg === 'sell_lv' ? '老家需达到 18 级才能挂卖单' : msg;
        addLog(`挂单失败 (${label}): ${cnErr}`);
        return { ok: false, reason: msg };
      } finally {
        runtime.marketBusy = false;
      }
    }

    async function triggerGemListing(g, manual = false) {
      const snap = await refreshMarketSnapshot(manual);
      if (!snap || snap.marketOn === false) {
        if (manual) addLog('当前交易市场未开放或网络读取失败');
        return false;
      }
      const mCfg = runtime.config.market || DEFAULT_CONFIG.market;
      const isSmartSurplus = runtime.config.presetMode === 'smart' && Boolean(mCfg.dynamicAuto);
      // mod v0.0.5 参数差异化：批量按号种子偏移 -200~0（仍在 1500~2000）、冷却 ±25%，多号不再同参
      const abJitter = runtime.config.antiBan?.paramJitter !== false && runtime.config.antiBan?.enabled !== false;
      const jitteredBatch = abJitter
        ? Math.max(1500, Math.min(2000, Math.floor((Number(mCfg.batchQty) || 2000) - seededRand(11) * 200)))
        : mCfg.batchQty;
      const jitteredCooldown = abJitter ? Math.round((Number(mCfg.cooldownMs) || 15000) * (0.85 + seededRand(13) * 0.4)) : mCfg.cooldownMs;
      const effectiveMarketCfg = isSmartSurplus
        ? {
            ...mCfg,
            batchQty: jitteredBatch,
            cooldownMs: jitteredCooldown,
            reserveGems: 10, // mod v0.0.1：留底固定 10 颗
            maxListings: Math.max(1, Math.min(Number(mCfg.maxListings) || 3, 3)) // mod：smart 同时最多 3 单（原硬钳 1 单）
          }
        : { ...mCfg, batchQty: jitteredBatch, cooldownMs: jitteredCooldown, reserveGems: 10 };
      if (snap.listings.length >= 30) {
        // mod：服务端总挂单上限 30，圣物/卡单占满时钻单挂不出去，提示清理
        if (manual) addLog('总挂单已达 30 单上限，请先撤掉部分圣物/卡挂单再卖钻');
        return false;
      }
      const plan = P.planAutoGemListing({
        enabled: Boolean(effectiveMarketCfg.autoSellGem),
        manual,
        shelterLv: g.shelter?.lv || 0,
        invGem: g.inv?.gem || 0,
        gemBound: g.gemBound || 0,
        marketCfg: effectiveMarketCfg,
        // mod 修复：同时挂单上限只数钻单。原版拿全部挂单数（含圣物/卡）比上限，
        // 圣物单占满时钻单永远挂不出去（实测 25 单圣物 vs 上限 3 单被永久拦截）
        myListingsCount: snap.listings.filter((l) => l && l.kind === 'gem').length,
        marketRef: snap.orderBook,
        nowMs: Date.now(),
        lastListAtMs: runtime.lastMarketListAt
      });
      if (!plan.shouldList) {
        if (manual) {
          const reasonMap = {
            sell_lv: `老家需达到 Lv.${plan.minLv} 才能在交易市场挂卖单（当前 Lv.${plan.shelterLv}，请先冲级）`,
            insufficient_tradable_gems: `可交易钻不足（可卖 ${plan.tradable} 钻，需留底 ${plan.reserveGems} + 每单 ${plan.batchQty}）`,
            max_listings: `已达同时挂单上限 (${plan.myListingsCount}/${plan.maxListings})`,
            no_market_ref: '全服暂无同币种参考单，请填固定单价或切换币种',
            below_min_order_value: `总价 ${plan.rawTotalDec} 低于市场最低挂单门槛`,
            high_fee_rounding_loss: `单笔过小导致实际税率高达 ${plan.effectiveFeePct}%（已拦截，请调大每单数量）`
          };
          addLog(`暂不挂单：${reasonMap[plan.reason] || plan.reason}`);
        }
        return false;
      }
      const res = await executeMarketListing(
        { kind: 'gem', token: plan.token, price: plan.rawPrice, qty: plan.qty },
        `${plan.qty} 可交易钻 -> ${plan.displayPrice} ${plan.token} (单价 ${P.formatUnitPrice(plan.unitPrice)} · 地板价 ${plan.floorUnit ? P.formatUnitPrice(plan.floorUnit) : '--'} · 税后实得 ${plan.netDec.toFixed(2)})`
      );
      if (res.ok) {
        runtime.nextMarketCheckAt = Date.now() + 15000; // mod v0.0.3：15s 后复查，溢出还够就补满剩余槽位
        await refreshMarketSnapshot(true);
        renderShell();
      }
      return res.ok;
    }

    // mod v0.0.1：手动挂钻——数量用户自填，单价适配最新地板价（全服最低单价），
    // 不受自动卖钻开关/留底/每单数量限制；绑定钻永不计入可卖量。
    // mod v0.0.4：币种跟随 sellToken（默认 USDT，可在市场页切 BEM），定价/价格保护/最小总价按该币种盘口与规则。
    async function triggerManualGemListing(g, qtyInput) {
      const qty = Math.floor(Number(qtyInput));
      if (!Number.isFinite(qty) || qty < 1) {
        addLog(`手动挂钻失败：数量必须是 >=1 的整数（收到 ${qtyInput}）`);
        return false;
      }
      if ((g.shelter?.lv || 0) < F.MARKET_CFG.MIN_SELL_HOME_LV) {
        addLog(`手动挂钻失败：老家需达到 Lv.${F.MARKET_CFG.MIN_SELL_HOME_LV} 才能挂卖单（当前 Lv.${g.shelter?.lv || 0}）`);
        return false;
      }
      const gems = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0);
      if (qty > gems.tradable) {
        addLog(`手动挂钻失败：可交易钻只有 ${gems.tradable} 颗（绑定 ${gems.bound} 颗不能卖），不够挂 ${qty} 颗`);
        return false;
      }
      const snap = await refreshMarketSnapshot(true);
      if (!snap || snap.marketOn === false) {
        addLog('手动挂钻失败：当前交易市场未开放或网络读取失败');
        return false;
      }
      if (snap.listings.length >= 30) {
        addLog('手动挂钻失败：总挂单已达 30 单上限，请先撤掉部分挂单');
        return false;
      }
      // mod v0.0.3：拉最新钻盘口，按深度参考价定价（累计 5000 钻深度价与地板×1.02 取低），
      // 不再直接跟单笔最低钓鱼/砸盘单；拟挂单价低于深度参考 80% 时弹窗确认防贱卖
      // mod v0.0.4：盘口/定价/确认/编码全部按 sellToken 币种（跨页拉 3 页按单价算地板与深度，sort=price 是整单总价序）
      const sellTok = runtime.config.market?.sellToken === 'BEM' ? 'BEM' : 'USDT';
      let obNow = snap.token === sellTok ? snap.orderBook : null;
      const net = refs.net || refs.market?.net;
      if (net && typeof net.api === 'function') {
        try {
          const pages = await Promise.all([0, 1, 2].map((pg) =>
            net.api(`/market?kind=gem&token=${sellTok}&sort=price&page=${pg}`).catch(() => null)
          ));
          const gemList = pages.flatMap((r) => (Array.isArray(r?.list) ? r.list : []));
          const bemUsdNow = Number(pages.find((r) => Number(r?.bemUsd) > 0)?.bemUsd) || 0;
          const ob = P.analyzeMarketOrderBook({ gemList, token: sellTok, bemUsd: bemUsdNow });
          if (ob.gemLowestUnit > 0 || ob.gemDepth5000Unit > 0) obNow = ob;
        } catch {}
      }
      const depthRef = Number(obNow?.gemDepth5000Unit) > 0 ? Number(obNow.gemDepth5000Unit) : Number(obNow?.gemDepthRefUnit) || 0;
      const priced = P.computeGemUnitPrice({ floorUnit: Number(obNow?.gemLowestUnit) || 0, depthRefUnit: depthRef, token: sellTok });
      const unit = priced.unit;
      if (!unit || !(unit > 0)) {
        addLog(`手动挂钻失败：全服暂无 ${sellTok} 钻参考单，无法适配最新价`);
        return false;
      }
      if (P.needsManualPriceConfirm(unit, depthRef)) {
        const ok = typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`拟挂单价 ${P.formatUnitPrice(unit)} ${sellTok}/钻，低于深度参考价 ${P.formatUnitPrice(depthRef)} 的 80%（地板价 ${P.formatUnitPrice(obNow?.gemLowestUnit || 0)}）。确认按此低价挂 ${qty} 颗？`)
          : false;
        if (!ok) {
          addLog(`手动挂钻已取消：单价 ${P.formatUnitPrice(unit)} ${sellTok} 低于深度参考价 ${P.formatUnitPrice(depthRef)} 的 80%`);
          return false;
        }
      }
      // 服务端单笔下限：USDT 0.10（10 美分）/ BEM 0.01（1e6 单位，价格按 0.01 BEM 步长量化），低于下限时抬到下限
      const minTotalDec = P.rawToDecimalPrice(sellTok, F.MARKET_CFG.BOUNDS[sellTok].min);
      const totalDec = Math.max(minTotalDec, Math.round(qty * unit * 100) / 100);
      const rawPrice = P.encodeMarketPrice(sellTok, totalDec);
      if (!rawPrice) {
        addLog(`手动挂钻失败：总价 ${totalDec.toFixed(2)} ${sellTok} 超出市场单笔合法范围`);
        return false;
      }
      const res = await executeMarketListing(
        { kind: 'gem', token: sellTok, price: rawPrice, qty },
        `手动挂钻 ${qty} 颗 -> ${P.formatMarketPrice(sellTok, rawPrice)} ${sellTok} (单价 ${P.formatUnitPrice(P.rawToDecimalPrice(sellTok, rawPrice) / qty)} · 地板价 ${P.formatUnitPrice(obNow?.gemLowestUnit || 0)} · 深度参考 ${P.formatUnitPrice(depthRef)})`
      );
      if (res.ok) {
        await refreshMarketSnapshot(true);
        renderShell();
      }
      return res.ok;
    }

    async function triggerRelicListing(g, manual = false) {
      const snap = await refreshMarketSnapshot(manual);
      if (!snap || snap.marketOn === false) {
        if (manual) addLog('当前交易市场未开放或网络读取失败');
        return false;
      }
      const mCfg = runtime.config.market || DEFAULT_CONFIG.market;
      const plan = P.planAutoRelicListing({
        enabled: Boolean(mCfg.autoSellRelic),
        manual,
        shelterLv: g.shelter?.lv || 0,
        relics: g.relics || {},
        marketCfg: mCfg,
        myListingsCount: snap.listings.length,
        marketRef: snap.orderBook,
        nowMs: Date.now(),
        lastListAtMs: runtime.lastMarketListAt
      });
      if (!plan.shouldList) {
        if (manual) {
          addLog(
            plan.reason === 'sell_lv'
              ? `老家需达到 Lv.${plan.minLv} 才能在交易市场挂卖单（当前 Lv.${plan.shelterLv}）`
              : '暂无满足溢出/保底策略且有全服参考价的圣物可卖'
          );
        }
        return false;
      }
      const res = await executeMarketListing(
        { kind: 'relic', token: plan.token, price: plan.rawPrice, item: plan.item },
        `圣物【${plan.zh}】1层 (${plan.count}/5) -> ${plan.displayPrice} ${plan.token} (参考价 ${plan.marketRefDec.toFixed(2)} · 实得 ${plan.netDec.toFixed(2)})`
      );
      if (res.ok) {
        await refreshMarketSnapshot(true);
        renderShell();
      }
      return res.ok;
    }

    async function triggerCardListing(g, cardId) {
      const snap = await refreshMarketSnapshot(true);
      if (!snap || snap.marketOn === false) {
        addLog('市场数据未就绪，请稍后重试');
        return false;
      }
      const mCfg = runtime.config.market || DEFAULT_CONFIG.market;
      const token = mCfg.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4
      const sellables = P.evaluateSellableCards({
        cards: g.cards || [],
        squad: g.squad || [],
        awayCardIds: snap.awayCardIds,
        marketRef: snap.orderBook,
        token
      });
      const card = sellables.find((c) => c.id === cardId);
      if (!card) {
        addLog('该极品卡当前不可出售（可能已上阵/外派/VIP专属）');
        return false;
      }
      if (!card.marketRefDec || card.marketRefDec <= 0) {
        addLog(`全服暂无【${card.zh} ${card.star}★】同款在售参考价，请手动进游戏市场定价避免贱卖`);
        return false;
      }
      const rawCardUndercut = mCfg.undercutPct;
      const undercutPct = Math.max(0, Math.min(20, rawCardUndercut != null && Number.isFinite(Number(rawCardUndercut)) ? Number(rawCardUndercut) : 0));
      const targetDec = Math.max(
        Math.max(0.1, Number(mCfg.floorRelicPrice) || 1),
        Math.round(card.marketRefDec * (1 - undercutPct / 100) * 100) / 100
      );
      const rawPrice = P.encodeMarketPrice(token, targetDec);
      if (!rawPrice) {
        addLog('计算价格超出市场合法范围');
        return false;
      }
      const netDec = P.rawToDecimalPrice(token, P.computeMarketNet(rawPrice, token));
      const res = await executeMarketListing(
        { kind: 'card', token, price: rawPrice, item: card.id },
        `极品卡【${card.zh} ${card.star}★】 -> ${P.formatMarketPrice(token, rawPrice)} ${token} (税后实得 ${netDec.toFixed(2)})`
      );
      if (res.ok) {
        await refreshMarketSnapshot(true);
        renderShell();
      }
      return res.ok;
    }

    async function executeMarketReprice(g, plan) {
      const market = refs.market;
      const net = market?.net || refs.net;
      if (!market || !net || !canNetworkAction() || runtime.marketBusy) return false;
      runtime.marketBusy = true;
      runtime.lastRepriceAt = Date.now();
      try {
        // 撤单退回的钻/圣物 12 秒内不计入“本局新刷可交易钻”统计，保证收益看板精确不虚高
        runtime.profitStats.suppressGainUntil = Date.now() + 12000;
        await net.api('/market/cancel', { method: 'POST', body: { id: plan.cancelId } });
        await market.onChanged();
        const desc =
          plan.kind === 'gem'
            ? `${plan.qty}钻 (原 ${P.formatUnitPrice(plan.oldUnit)} -> 新 ${P.formatUnitPrice(plan.newUnit)} ${plan.token})`
            : `圣物【${plan.zh}】 (原 ${plan.oldDec.toFixed(2)} -> 新 ${plan.newDec.toFixed(2)} ${plan.token})`;
        addLog(`🔄 挂单被压价 · 已自动撤单准备重挂第一名：${desc}`);
        // 撤单完成后立即可重挂（清掉发单冷却，让下一拍按最新最低价重挂）
        runtime.lastMarketListAt = 0;
        return true;
      } catch (err) {
        runtime.marketFailUntil = Date.now() + 60000;
        addLog(`防压价撤单失败: ${err?.message || 'err'}`);
        return false;
      } finally {
        runtime.marketBusy = false;
      }
    }

    async function claimMarketBoxIfAny() {
      const market = refs.market;
      const net = market?.net || refs.net;
      const box = runtime.marketSnapshot?.box;
      if (!market || !net || !Array.isArray(box) || !box.length || runtime.marketBusy || !canNetworkAction()) return false;
      runtime.marketBusy = true;
      try {
        const item = box[0];
        runtime.profitStats.suppressGainUntil = Date.now() + 12000;
        await market.flush();
        await net.api('/market/claim', { method: 'POST', body: { d: item.d } });
        await market.onChanged();
        addLog('📦 已自动领取交易市场待领箱物品');
        return true;
      } catch {
        return false;
      } finally {
        runtime.marketBusy = false;
      }
    }

    // mod v0.0.3：过期圣物垃圾单自动清理（挂满 24h 未成交，每 10 分钟最多撤 5 单，只撤圣物）
    async function executeRelicCleanup() {
      const market = refs.market;
      const net = market?.net || refs.net;
      const snap = runtime.marketSnapshot;
      if (!market || !net || !snap?.listings?.length || runtime.marketBusy || !canNetworkAction()) return false;
      const plan = P.planRelicCleanup({
        listings: snap.listings,
        nowMs: Date.now(),
        maxAgeMs: 86400000,
        maxCancel: 5,
        firstSeenById: runtime.listingFirstSeen || {}
      });
      if (!plan.length) return false;
      runtime.marketBusy = true;
      let cancelled = 0;
      try {
        for (const item of plan) {
          try {
            await net.api('/market/cancel', { method: 'POST', body: { id: item.id } });
            cancelled++;
            addLog(`🧹 自动清理过期圣物单：${F.RELIC_MAP?.[item.item]?.zh || item.item || item.id}（已挂 ${Math.floor(item.ageMs / 3600000)} 小时未成交）`);
          } catch (err) {
            const msg = err?.message || '';
            if (msg === 'rate' || msg === 'busy') {
              setBackoff(15000, `relic_cleanup_${msg}`);
              break;
            }
          }
        }
        if (cancelled > 0) await market.onChanged();
      } finally {
        runtime.marketBusy = false;
      }
      return cancelled > 0;
    }

    async function executeBidSale(g) {
      const net = refs.market?.net || refs.net;
      const mCfg = runtime.config.market || DEFAULT_CONFIG.market;
      if (!net || typeof net.api !== 'function' || runtime.marketBusy) return false;
      const tok = mCfg.sellToken === 'BEM' ? 'BEM' : 'USDT';
      let res;
      try {
        res = await net.api('/market/bids?kind=gem&sort=price_desc&page=0');
      } catch {
        runtime.bidFailUntil = Date.now() + 120000;
        return false;
      }
      const bids = (Array.isArray(res?.list) ? res.list : [])
        .filter((b) => b && b.kind === 'gem' && b.status === 'open' && !b.mine)
        .map((b) => ({
          id: b.id,
          token: b.token,
          qty: Math.floor(Number(b.left) || 0),
          // unit 为每 100 颗价：USDT 美分 -> 美元/颗；BEM 1e-8 -> BEM/颗
          unit: b.token === 'BEM' ? Number(b.unit) / 1e8 / 100 : Number(b.unit) / 100 / 100
        }));
      if (!bids.length) return false;
      const gemSplit = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0);
      const floorUnit = Number(runtime.marketSnapshot?.orderBook?.gemLowestUnit) || 0;
      const plan = P.planBidSale({
        bids,
        token: tok,
        floorUnit,
        tradable: gemSplit.tradable,
        reserveGems: 10,
        premiumPct: Number(mCfg.bidMinPremiumPct) || 0
      });
      if (!plan.shouldSell) return false;
      const n = Math.floor(plan.qty / 100) * 100; // 服务端要求 100 倍数
      if (n < 500) return false;
      runtime.marketBusy = true;
      try {
        const fill = await net.api('/market/bid/fill', { method: 'POST', body: { id: plan.bidId, n } });
        addLog(`🤝 卖给求购单 ${n} 颗 @ ${P.formatUnitPrice(plan.unit)} ${tok}/颗（地板 ${floorUnit ? P.formatUnitPrice(floorUnit) : '--'}，到手 ${fill?.got ?? '?'}${fill?.later ? '，异步处理中' : ''}）`);
        return true;
      } catch (err) {
        const msg = err?.message || '';
        addLog(`求购单成交失败：${msg || 'err'}（退避 2 分钟）`);
        runtime.bidFailUntil = Date.now() + 120000;
        return false;
      } finally {
        runtime.marketBusy = false;
      }
    }

    function tryMarketMaintenance(g, now) {
      const mCfg = runtime.config.market;
      if (!mCfg || g.arena || g.down || !canNetworkAction() || runtime.marketBusy) return;
      const uiOnMarketTab = Boolean(runtime.config.ui?.showAdvanced && runtime.config.ui?.advTab === 'market');
      const isGoldfarmLv18 = (runtime.config.presetMode === 'goldfarm' || runtime.config.presetMode === 'fusion') && (g.shelter?.lv || 0) >= F.MARKET_CFG.MIN_SELL_HOME_LV;
      const isAutoLv18 = (isGoldfarmLv18 || Boolean(mCfg.dynamicAuto)) && (g.shelter?.lv || 0) >= F.MARKET_CFG.MIN_SELL_HOME_LV;
      const autoOn = Boolean(isAutoLv18 || mCfg.autoSellGem || mCfg.autoSellRelic || mCfg.autoSellCard || mCfg.autoGacha20 || mCfg.autoReprice || mCfg.autoCleanRelicListings);
      if (!autoOn && !uiOnMarketTab) return;

      // mod v0.0.3：可卖溢出判定（可交易-留底10 >= 1500 且钻单槽未满）——溢出存在时市场快轮询、钻单优先、免 jitter、夜间可挂
      const gemSplit = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0);
      const snapListings = runtime.marketSnapshot?.listings || [];
      const gemLotCount = snapListings.filter((l) => l && l.kind === 'gem').length;
      const gemMaxLots = runtime.config.presetMode === 'smart' ? 3 : Math.max(1, Math.min(30, Number(mCfg.maxListings) || 10));
      const gemOverflow = Boolean(
        mCfg.autoSellGem &&
        (g.shelter?.lv || 0) >= F.MARKET_CFG.MIN_SELL_HOME_LV &&
        gemSplit.tradable - 10 >= 1500 &&
        gemLotCount < gemMaxLots &&
        snapListings.length < 30
      );
      runtime.marketFastPoll = gemOverflow;

      const pollGapMs = gemOverflow ? 20000 : 60000;
      if (now - runtime.lastMarketPollAt >= pollGapMs || (gemOverflow && now >= (runtime.nextMarketCheckAt || 0) && now - runtime.lastMarketPollAt >= 15000)) {
        refreshMarketSnapshot(false).then(() => {
          if (uiOnMarketTab) renderShell();
        });
        if (!gemOverflow) return;
        // 溢出时刷新与挂单同拍进行：快照稍旧也可先挂（定价用最近盘口），不等下一轮
      }
      if (!refs.market) return;
      if (runtime.marketSnapshot?.box?.length && !gemOverflow) {
        claimMarketBoxIfAny().then((ok) => {
          if (ok) refreshMarketSnapshot(true).then(() => uiOnMarketTab && renderShell());
        });
        return;
      }
      if (!autoOn) return;
      if ((g.shelter?.lv || 0) < F.MARKET_CFG.MIN_SELL_HOME_LV) return;
      if (now < (runtime.marketFailUntil || 0)) return;

      const isDay = g.phase === 'day';

      // 绑定钻洗钱机：严格校验「绑定钻 >= 850」(绝不动用可交易钻) 自动 20 连抽洗可卖极品卡（仅打金模式默认开启，冲级模式留钻升级）
      if (isDay && !gemOverflow && mCfg.autoGacha20 && typeof g.draw === 'function' && !g.drawPending) {
        if (gemSplit.bound >= F.GACHA_PACKS[20] && now - (runtime.lastGachaAt || 0) > 30000) {
          runtime.lastGachaAt = now;
          if (tryEconCall('gacha20', 25000, () => g.draw(20), `🎲 绑定钻满 ${gemSplit.bound} 颗 · 自动 20 连抽洗可卖极品卡！`)) {
            return;
          }
        }
      }

      // mod v0.0.3：过期圣物单清理（10 分钟一轮、最多撤 5 单；钻溢出时让路给钻单）
      if (!gemOverflow && mCfg.autoCleanRelicListings !== false && runtime.marketSnapshot?.listings?.length && now - (runtime.lastRelicCleanupAt || 0) >= 600000) {
        runtime.lastRelicCleanupAt = now;
        executeRelicCleanup().then((ok) => {
          if (ok) refreshMarketSnapshot(true).then(() => uiOnMarketTab && renderShell());
        });
        return;
      }

      // mod v0.0.5 卖给求购单（实验开关默认关）：轮询钻求购单，价 >= 地板价直接成交绕过持有期
      // 接口已实证：GET /market/bids?kind=gem&sort=price_desc（unit=每100颗价，USDT美分/BEM 1e-8，left=剩余量）
      // 成交 POST /market/bid/fill {id,n}（n 须 100 倍数）静态确认未实测，故默认关、单飞、失败退避
      if (mCfg.autoSellToBids === true && !gemOverflow && now - (runtime.lastBidPollAt || 0) >= antiBanJitterMs(60000, 0.5) && now >= (runtime.bidFailUntil || 0)) {
        runtime.lastBidPollAt = now;
        executeBidSale(g).then((ok) => {
          if (ok) refreshMarketSnapshot(true).then(() => uiOnMarketTab && renderShell());
        });
        return;
      }

      // 优先检查是否有超时被压价的在售挂单需要撤单重挂第一名（钻溢出时先挂新单，改价让路）
      if (!gemOverflow && mCfg.autoReprice && runtime.marketSnapshot?.listings?.length) {
        const repPlan = P.planMarketReprice({
          enabled: true,
          myListings: runtime.marketSnapshot.listings.map((li) => ({ ...li, firstSeenAt: runtime.listingFirstSeen?.[li.id] || 0 })),
          marketRef: runtime.marketSnapshot.orderBook,
          marketCfg: {
            ...mCfg,
            repriceMinAgeMs: Math.max(1, Number(mCfg.repriceMinAgeMin) || 15) * 60000
          },
          nowMs: now,
          lastRepriceAtMs: runtime.lastRepriceAt
        });
        if (repPlan.shouldReprice) {
          executeMarketReprice(g, repPlan).then((ok) => {
            if (ok) refreshMarketSnapshot(true).then(() => uiOnMarketTab && renderShell());
          });
          return;
        }
      }

      // mod v0.0.3：钻溢出时免 jitter、冷却只看 15s 挂单间隔，夜间照常挂；圣物/卡仍走原冷却+jitter 且仅白天
      const sinceLastList = now - runtime.lastMarketListAt;
      const gemCooldownMs = Math.max(10000, Number(mCfg.cooldownMs) || 15000);
      if (gemOverflow && sinceLastList >= gemCooldownMs) {
        triggerGemListing(g, false);
        return;
      }
      if (!isDay) return;
      const jitterMs = Number(runtime.marketJitterMs) || 0;
      if (sinceLastList < Math.max(30000, Number(mCfg.cooldownMs) || 15000) + jitterMs) return;

      const tryNextSell = async () => {
        if (mCfg.autoSellRelic) {
          const didRelic = await triggerRelicListing(g, false);
          if (didRelic) return;
        }
        if (mCfg.autoSellCard && runtime.marketSnapshot) {
          const snap = runtime.marketSnapshot;
          const tok = mCfg.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4
          const maxL = Math.max(1, Math.min(30, Number(mCfg.maxListings) || 10));
          const minFloor = Math.max(0.1, Number(mCfg.floorRelicPrice) || (tok === 'USDT' ? 0.8 : 0.14));
          if ((snap.listings?.length || 0) < maxL) {
            const sellables = P.evaluateSellableCards({
              cards: g.cards || [],
              squad: g.squad || [],
              awayCardIds: snap.awayCardIds || [],
              marketRef: snap.orderBook,
              token: tok
            });
            const bestCard = sellables.find((c) => c && c.marketRefDec >= minFloor);
            if (bestCard) {
              const didCard = await triggerCardListing(g, bestCard.id);
              if (didCard) return;
            }
          }
        }
        if (mCfg.autoSellGem) {
          await triggerGemListing(g, false);
        }
      };
      tryNextSell();
    }

    // ---------------- 2.6 大地图高收益自动化：停服补偿 / 世界首领(拿圣物) / 空极品矿绿洲 / 每日3次截商队 / 联盟与王城礼物 ----------------
    async function tryWorldEconomyTasks(g, now) {
      const world = refs.world;
      const net = world?.net || refs.net;
      if (!net || !canNetworkAction() || g.arena || g.down) return;
      const wCfg = runtime.config.world;
      const cCfg = runtime.config.claims;

      // 0) 自动检查并领取官方停服补偿（GET /meta -> POST /comp，每 10 分钟检查一次，新手村与出村全覆盖）
      if (now - (runtime.lastCompPollAt || 0) > 600000) {
        runtime.lastCompPollAt = now;
        try {
          const meta = await net.api('/meta');
          if (meta?.comp) {
            const cRes = await net.api('/comp', { method: 'POST', body: {} });
            await world?.onState?.('reload');
            const got = cRes?.got || meta.comp.give || {};
            const desc = Object.entries(got)
              .filter(([, v]) => Number(v) > 0)
              .map(([k, v]) => `${k}+${v}`)
              .join(' ');
            addLog(`🎁 自动领取官方停服补偿：${desc || '已到账'}`);
            return;
          }
        } catch {}
      }

      if (!world || !g.leftVillage) return;

      // 1) 自动领联盟礼物、王城礼物与官职俸禄（每 5 分钟静默检查一次）
      if (cCfg.autoAllyGifts !== false && now - runtime.lastAllyGiftPollAt > 300000) {
        runtime.lastAllyGiftPollAt = now;
        try {
          const gRes = await net.api('/world/gifts');
          if (Array.isArray(gRes?.list) && gRes.list.length > 0) {
            await net.api('/world/gifts', { method: 'POST', body: {} });
            await world.onState?.('reload');
            addLog(`🎁 自动领取 ${gRes.list.length} 份联盟礼物`);
          }
          if (gRes?.king) {
            await net.api('/world/king/gift', { method: 'POST', body: {} });
            await world.onState?.('reload');
            addLog('👑 自动领取王城全民礼物');
          }
          if (world.data?.me?.salary) {
            await net.api('/world/king/salary', { method: 'POST', body: {} });
            await world.onState?.('reload');
            addLog('💰 自动领取王城官职每日俸禄');
          }
        } catch {}
        return;
      }

      if (g.phase !== 'day' || g.left < 18) return;

      // 2) 世界首领 (wboss)：刷新且今日有次数时自动参战摸伤害，白嫖可交易极品矿 + 排名永久圣物
      if (wCfg.autoWorldBoss === true && now - runtime.lastWorldBossPollAt > 30000 && now - runtime.lastWorldBossFightAt > 90000) { // mod v0.0.5：世界首领轮询 120s->30s
        runtime.lastWorldBossPollAt = now;
        try {
          const wbRes = await net.api('/world/wboss');
          const combatAllies = (g.squad || []).filter((u) => u && (u.hp == null || u.hp > 0) && u.t !== 'worker').length;
          const heroHpPct = (g.hero?.hp ?? 100) / Math.max(1, g.maxHp || 100);
          const wbPlan = P.evaluateWorldBossParticipation({
            wbossData: wbRes,
            phase: g.phase,
            down: g.down,
            arena: g.arena,
            heroHpPct,
            combatAllies
          });
          if (wbPlan.shouldFight && typeof world.onBossFight === 'function') {
            runtime.lastWorldBossFightAt = now;
            addLog(`🐉 发现世界首领存活 (剩余挑战 ${wbPlan.leftFights} 次) · 自动进场摸奖拿极品矿与圣物！`);
            Promise.resolve(world.onBossFight(wbPlan.arg)).catch((err) => {
              const m = err?.message || '';
              if (m === 'rate' || m === 'busy') setBackoff(15000, `wboss_${m}`);
            });
            return;
          }
        } catch {}
      }

      // 后台每 75s 静默刷新一次大地图数据（不弹界面、不冻结时钟），确保能实时发现新上路的敌方商队与刚空出来的极品矿绿洲！
      const needWorldData =
        (wCfg.autoGemOasis !== false && now - runtime.lastOasisAttemptAt > 90000) ||
        (wCfg.autoRobCaravan !== false && (g.shelter?.lv || 0) >= F.CARAVAN_MIN_HOME_LV && now - runtime.lastRobAttemptAt > 60000);
      const worldStale = !world.data?.me?.city || now - runtime.lastWorldPollAt > 75000;
      if (needWorldData && worldStale && now - runtime.lastWorldPollAt > 20000) {
        runtime.lastWorldPollAt = now;
        try {
          await world.refresh?.();
        } catch {}
      }
      if (!world.data?.me?.city) return;

      // 3) 自动占领空闲「极品矿绿洲」(优先派 1~2 名闲置矿工吃 3 倍采集加成，全天候被动挖可交易钻)
      if (wCfg.autoGemOasis !== false && now - runtime.lastOasisAttemptAt > 90000) {
        runtime.lastOasisAttemptAt = now;
        const oaPlan = P.selectBestGemOasis({
          oases: world.data.oases || [],
          marches: world.data.marches || [],
          myCity: world.data.me.city,
          myId: world.myId,
          squad: g.squad || []
        });
        if (oaPlan.ok) {
          try {
            await world.onState?.('flush');
            await net.march({ type: 'oasis', id: oaPlan.oasis.id }, oaPlan.army);
            await world.onState?.('reload');
            await world.refresh?.();
            addLog(`🏝 自动派兵占领空闲 Lv.${oaPlan.oasis.lv} 极品矿绿洲 (被动产可交易钻)`);
            return;
          } catch (err) {
            const m = err?.message || '';
            if (m === 'rate' || m === 'busy') setBackoff(15000, `oasis_${m}`);
          }
        }
      }

      // 4) 每日免费 3 次自动截敌方商队（抢 40% 金币 + 可交易钻，2 只弩手即可零损秒切 1 炮灰商队，每 40s 扫描一次）
      const incomingCount = refs.hud?.inc?.size || 0;
      if (
        wCfg.autoRobCaravan !== false &&
        incomingCount === 0 &&
        (g.shelter?.lv || 0) >= F.CARAVAN_MIN_HOME_LV &&
        now - runtime.lastRobAttemptAt > 40000
      ) {
        runtime.lastRobAttemptAt = now;
        const robPlan = P.selectRobbableCaravan({
          marches: world.data.marches || [],
          myCity: world.data.me.city,
          myId: world.myId,
          myAllianceId: world.data.me.allianceId,
          dayStats: world.data.day || {},
          shelterLv: g.shelter?.lv || 0,
          nowMs: now
        });
        if (robPlan.ok) {
          // 商队守军通常只有 1 只炮灰弓箭手，派 2~4 只主力即可零损秒截，不掏空老家防御
          const armyMap = {};
          let pickedN = 0;
          for (const u of g.squad || []) {
            if (!u || u.t === 'worker') continue;
            if (wCfg.raidExcludeMage && (u.t === 'e_flamesage' || u.t === 'mage')) continue;
            if (pickedN >= 4) break;
            if (!armyMap[u.t]) armyMap[u.t] = { t: u.t, n: 0, cList: [] };
            armyMap[u.t].n++;
            if (u.c) armyMap[u.t].cList.push(u.c);
            pickedN++;
          }
          const army = Object.values(armyMap).map((x) => (x.cList.length ? { t: x.t, n: x.n, c: x.cList } : { t: x.t, n: x.n }));
          if (pickedN >= 2) {
            try {
              await world.onState?.('flush');
              await net.march({ type: 'caravan', id: robPlan.march.id }, army);
              await world.onState?.('reload');
              await world.refresh?.();
              addLog(`🐪 自动截击敌方商队 (预计抢 ~${robPlan.estGemSteal} 可交易钻 + 40% 金币)`);
              return;
            } catch (err) {
              const m = err?.message || '';
              if (m === 'rate' || m === 'busy') setBackoff(15000, `rob_${m}`);
            }
          }
        }
      }
    }

    function clearNavCache() {
      runtime.navCache = null;
    }

    /**
     * v4.0.0 全局 A* + 视线拉直 (String-Pulling) 丝滑路点跟随器：
     *  - 统一绕开石墙（严格走南门）、所有树石障碍和未清据点 21.5m 警戒圈；
     *  - 缓存平滑路点 (950ms 刷新或偏离时重算)，彻底消除局部避障冲突导致的来回抖动；
     *  - 若目标完全被围死不可达，直接返回 reachable: false 立即换点，绝不撞墙 6.5 秒！
     */
    function moveTowardsPoint(
      g,
      targetPt,
      { attack = false, allowObstacleSteer = true, unclearedPosts = [], ignoreNodeId = null } = {}
    ) {
      const hero = g.hero;
      const wallsUp = Boolean(g.wallsUp);
      const realDist = P.dist2D(hero.x, hero.z, targetPt.x, targetPt.z);
      if (realDist < 0.35 && (!wallsUp || P.isInsideCamp(hero.x, hero.z) === P.isInsideCamp(targetPt.x, targetPt.z))) {
        applyVectorToKeys(null, attack);
        return { x: 0, z: 0, reachable: true, blockingNode: null };
      }

      const now = Date.now();
      const targetIgnoreId = ignoreNodeId != null ? ignoreNodeId : runtime.lockedNodeId;
      let nextWp = targetPt;
      let reachable = true;
      let inGateCorridor = false;

      if (allowObstacleSteer && N && typeof N.findSmoothPath === 'function') {
        const postSig = `${g.ch || 0}:${(unclearedPosts || []).length}`;
        const cache = runtime.navCache;
        const needReplan =
          !cache ||
          cache.ch !== (g.ch || 0) ||
          cache.wallsUp !== wallsUp ||
          cache.postSig !== postSig ||
          cache.ignoreNodeId !== targetIgnoreId ||
          P.dist2D(cache.goalX, cache.goalZ, targetPt.x, targetPt.z) > 2.2 ||
          now - cache.at > 950 ||
          cache.wpIdx >= cache.waypoints.length;

        if (needReplan) {
          const safeR = Number(runtime.config.gather.safePostRadius) || 22.5;
          const res = N.findSmoothPath(hero, targetPt, {
            wallsUp,
            nodes: g.nodes || [],
            ignoreNodeId: targetIgnoreId,
            unclearedPosts: P.isInsideCamp(targetPt.x, targetPt.z) ? unclearedPosts : unclearedPosts,
            postHardRadius: Math.max(20.8, safeR - 1.0),
            postSoftRadius: safeR + 2.0
          });
          runtime.navCache = {
            goalX: targetPt.x,
            goalZ: targetPt.z,
            ignoreNodeId: targetIgnoreId,
            ch: g.ch || 0,
            wallsUp,
            postSig,
            waypoints: res.reachable && res.waypoints.length ? res.waypoints : [{ x: targetPt.x, z: targetPt.z }],
            wpIdx: 0,
            at: now,
            reachable: res.reachable
          };
        }

        const plan = runtime.navCache;
        reachable = plan.reachable;
        while (plan.wpIdx < plan.waypoints.length - 1 && P.dist2D(hero.x, hero.z, plan.waypoints[plan.wpIdx].x, plan.waypoints[plan.wpIdx].z) < 1.65) {
          plan.wpIdx++;
        }
        nextWp = plan.waypoints[Math.min(plan.wpIdx, plan.waypoints.length - 1)] || targetPt;

        // 若 Hero 偏离当前路点太远（被怪击退/推开），下一帧触发重算
        if (plan.wpIdx > 0 && P.dist2D(hero.x, hero.z, nextWp.x, nextWp.z) > 18) {
          plan.at = 0;
        }
      } else {
        const wp = P.planGateWaypoint(hero, targetPt, wallsUp);
        nextWp = wp;
        inGateCorridor = Boolean(wp.inGateCorridor);
      }

      const hr = Math.hypot(hero.x, hero.z);
      if (wallsUp && hr >= F.WALL_R - 1.6 && hr <= F.WALL_R + 1.8 && hero.z > 0 && Math.abs(hero.x) < 2.1) {
        inGateCorridor = true;
      }

      const dx = nextWp.x - hero.x;
      const dz = nextWp.z - hero.z;
      const d = Math.hypot(dx, dz);
      const dir = d > 1e-4 ? { x: dx / d, z: dz / d } : { x: 0, z: 1 };

      // 轻量贴脸挡路检查：若 1.35m 内突然冒出刚刷新的树/石，返回 blockingNode 顺手清障并让 A* 立刻重算
      let blockingNode = null;
      if (allowObstacleSteer && !inGateCorridor) {
        for (const n of g.nodes || []) {
          if (!n || !n.alive || n.id === targetIgnoreId) continue;
          const vx = n.x - hero.x;
          const vz = n.z - hero.z;
          const proj = vx * dir.x + vz * dir.z;
          if (proj <= 0 || proj > 1.8) continue;
          const perp = Math.abs(vx * dir.z - vz * dir.x);
          const safeR = (n.r || F.RESOURCE_RADII[n.kind] || 0.85) + F.HERO_RADIUS + 0.15;
          if (perp < safeR) {
            blockingNode = n;
            if (runtime.navCache) runtime.navCache.at = 0;
            break;
          }
        }
      }

      applyVectorToKeys(dir, attack, inGateCorridor);
      return { ...dir, reachable, blockingNode };
    }

    /**
     * 战斗走A统一安全路由：
     *  - 绝不让英雄在围墙闭环时盲目按直线 WASD 顶墙干等（如跨墙追踪敌军时强制走南门；或墙内定点隔墙打击）；
     *  - 若需回营/出城交战，平滑经南门走廊进出，彻底杜绝“近战主角躲在墙后面壁发呆”。
     */
    function routeAndApplyCombat(g, target, combat, { holdWall = false } = {}) {
      if (!combat) {
        releaseAllBotKeys();
        return;
      }
      if (combat.mode === 'approach' && target && g.wallsUp) {
        const heroIn = P.isInsideCamp(g.hero.x, g.hero.z);
        const tgtIn = P.isInsideCamp(target.x, target.z);
        if (holdWall && heroIn && !tgtIn) {
          const intercept = P.planWallInterceptPoint(target, g.weapon || {});
          const dPt = P.dist2D(g.hero.x, g.hero.z, intercept.point.x, intercept.point.z);
          if (dPt <= 0.45) {
            applyVectorToKeys(null, intercept.reachable && combat.attack);
            return;
          }
          moveTowardsPoint(g, intercept.point, {
            attack: intercept.reachable && combat.attack,
            allowObstacleSteer: false
          });
          return;
        }
        if (heroIn !== tgtIn || g.wallsUp) {
          moveTowardsPoint(g, target, {
            attack: combat.attack,
            allowObstacleSteer: true
          });
          return;
        }
      }
      applyVectorToKeys(combat.move, combat.attack);
    }

    function resolveRuntimeEffectiveMode(g) {
      const cfg = runtime.config;
      if (cfg.presetMode === 'fusion') {
        // mod v0.0.5 融合引擎：Lv.18+ 且双图解锁后锁低图刷钻+绑定钻升级并行；未达标按 smart 起号
        const lv = g?.shelter?.lv || 0;
        const unlocked = P.resolveDefaultDayNightChapters({ shelterLv: lv, questMain: g?.questMain || 0, currentCh: g?.ch || 0, profitOptimal: true }).unlockedCount;
        if (lv >= F.MARKET_CFG.MIN_SELL_HOME_LV && unlocked >= 2) {
          if (runtime.autoPhaseTag !== 'fusion') {
            runtime.autoPhaseTag = 'fusion';
            cfg.chapterSwitch.harvestCycle = true;
            if (cfg.world.bossHuntInGoldfarm !== false) cfg.world.bossMode = 'hunt';
            addLog(`⚡ 融合模式成型 (Lv.${lv}) → 低图双图刷钻 + 绑定钻升级并行 + 大怪 hunt`);
          }
          return 'fusion';
        }
        runtime.autoPhaseTag = 'fusion_prep';
        return 'smart';
      }
      if (cfg.presetMode !== 'goldfarm') {
        runtime.autoPhaseTag = 'smart';
        return 'smart';
      }
      const shelterLv = g?.shelter?.lv || 0;
      const unlockedCount = P.resolveDefaultDayNightChapters({
        shelterLv,
        questMain: g?.questMain || 0,
        currentCh: g?.ch || 0,
        profitOptimal: false
      }).unlockedCount;
      const res = P.resolveEffectivePreset({
        presetMode: 'goldfarm',
        shelterLv,
        barracksLv: g?.barracks || 0,
        workers: g?.workers || 0,
        unlockedCount
      });
      if (runtime.autoPhaseTag !== res.stageTag) {
        const prevTag = runtime.autoPhaseTag;
        runtime.autoPhaseTag = res.stageTag;
        if (res.effectiveMode === 'goldfarm') {
          cfg.chapterSwitch.harvestCycle = true;
          if (cfg.world.bossHuntInGoldfarm !== false) cfg.world.bossMode = 'hunt'; // mod v0.0.5：毕业不再强制关大怪
          // 仅在刚从起号期 (goldfarm_prep) 达标毕业到打金期时自动打开全套变现开关；普通刷新/热更绝不覆盖用户手动关闭的开关
          if (prevTag === 'goldfarm_prep') {
            if (cfg.market) {
              cfg.market.dynamicAuto = true;
              cfg.market.protectTradableGems = true;
              cfg.market.autoSellGem = true;
              cfg.market.autoSellRelic = true;
              cfg.market.autoSellCard = true;
              cfg.market.autoGacha20 = false; // mod v0.0.1：自动抽卡关闭，预设/毕业不得打开
              cfg.market.autoReprice = true;
            }
            addLog(`💰 打金模式已成型 (Lv.${shelterLv}) → 自动开启锁级刷钻 + 全动态 USDT 市场变现`);
            persistConfig();
            renderShell();
          }
        } else {
          cfg.chapterSwitch.harvestCycle = false;
          cfg.world.bossMode = 'quest';
          if (prevTag) {
            if (cfg.market) cfg.market.protectTradableGems = true;
            addLog(`💰 打金起号期：全力速冲 Lv.18（全程保护可交易钻，达标自动转打金变现）`);
          }
        }
      }
      return res.effectiveMode;
    }

    function resolveChapterTargets(g, questDir = null) {
      const effMode = resolveRuntimeEffectiveMode(g);
      const ctx = {
        shelterLv: g.shelter?.lv || 0,
        questMain: g.questMain || 0,
        currentCh: g.ch || 0,
        profitOptimal: effMode === 'goldfarm' || effMode === 'fusion' // mod v0.0.5：融合锁低图
      };
      const defaults = P.resolveDefaultDayNightChapters(ctx);
      const base = runtime.config.chapterSwitch.autoSelectMaps
        ? defaults
        : {
            dayCh: runtime.config.chapterSwitch.dayCh,
            nightCh: runtime.config.chapterSwitch.nightCh,
            unlockedCount: defaults.unlockedCount
          };
      // mod v0.0.5 融合材料模式：升级材料缺口严重时临时切最高图采材料，补满自动回低图（runtime.fusionMatMode 由 tick 按 needWeights 置位）
      if (effMode === 'fusion' && runtime.fusionMatMode) {
        const hi = P.resolveDefaultDayNightChapters({ ...ctx, profitOptimal: false });
        return { ...base, dayCh: hi.dayCh, nightCh: base.nightCh };
      }
      // 赚钱打金/融合严格锁低血双图 (沙漠⇄草地)，绝不被高血主线任务图拽回戈壁/城池！
      if (effMode === 'smart' && questDir?.overrideDayCh != null && g.canTravel?.(questDir.overrideDayCh)) {
        return { ...base, dayCh: questDir.overrideDayCh };
      }
      return base;
    }

    // ---------------- 5. 主循环 Tick (120ms) ----------------
    let lastTickMs = Date.now();
    function tick() {
      const now = Date.now();
      const dtMs = Math.min(500, Math.max(20, now - lastTickMs));
      lastTickMs = now;

      const g = refs.game;
      const hud = refs.hud;
      const world = refs.world;
      const cfg = runtime.config;

      if (!g || !hud) return;

      if (world) {
        if (runtime.botEscapeWorldOpen && !world.isOpen && g.phase === 'night') {
          runtime.botEscapeWorldOpen = false;
          runtime.manualWorldClosedNight = g.day;
          addLog(`第 ${g.day} 夜用户手动关闭大地图，本夜不再自动弹开`);
        }
        if (runtime.botBossCampingOpen && !world.isOpen && g.phase === 'day') {
          runtime.botBossCampingOpen = false;
          runtime.bossCampManualPauseUntil = now + 5 * 60 * 1000;
          addLog('用户离开大地图，暂停自动蹲守大怪 5 分钟');
        }
      }

      if (runtime.prevPhase !== g.phase || runtime.prevDay !== g.day) {
        if (runtime.prevPhase === 'night' && g.phase === 'day') {
          const sh = g.shelter || {};
          if (
            runtime.repairsThisNight === 0 &&
            sh.max > 0 &&
            (sh.hp || 0) >= sh.max * 0.72 &&
            cfg.wall.usePctThreshold &&
            cfg.wall.repairThresholdPct > 0.60
          ) {
            cfg.wall.repairThresholdPct = Math.max(0.55, Number((cfg.wall.repairThresholdPct - 0.05).toFixed(2)));
            persistConfig();
            addLog(`安全渡夜 · 修墙比例自动回落至 ${Math.round(cfg.wall.repairThresholdPct * 100)}%（省木石冲级）`);
          }
        }
        if (g.phase === 'night') {
          runtime.duskSwitched = false;
          runtime.harvestCycleCh = null;
          runtime.repairsThisNight = 0;
          runtime.hiredThisNight = 0;
        }
        runtime.prevPhase = g.phase;
        runtime.prevDay = g.day;
      }

      // 追踪本局实打可交易钻石净增量（自动剔除撤单退回造成的假增量）
      const curTradable = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0).tradable;
      const ps = runtime.profitStats;
      if (ps.lastTradable == null) {
        ps.lastTradable = curTradable;
      } else {
        const diff = curTradable - ps.lastTradable;
        // 单拍 (50ms) 实刷不可能超过 40 钻，过滤手动撤单/市场领箱退钻导致的 钻/时 虚高
        if (diff > 0 && diff <= 40 && now >= (ps.suppressGainUntil || 0)) {
          ps.farmedTradable += diff;
        }
        ps.lastTradable = curTradable;
      }

      // 追踪本图真实采收的高价值节点数（金宝箱/钻石矿），切图时清零，防止据点遮挡误判“清光”导致空切图
      if (runtime.prevMapCh !== g.ch) {
        runtime.prevMapCh = g.ch;
        runtime.mapHighValueHarvested = 0;
        runtime.prevAliveHighValueIds = new Set(
          (g.nodes || []).filter((n) => n && n.alive && (n.kind === 'chest' || n.kind === 'gem')).map((n) => n.id)
        );
      } else {
        const curAliveHv = new Set();
        for (const n of g.nodes || []) {
          if (n && n.alive && (n.kind === 'chest' || n.kind === 'gem')) curAliveHv.add(n.id);
        }
        for (const oldId of runtime.prevAliveHighValueIds || []) {
          if (!curAliveHv.has(oldId)) runtime.mapHighValueHarvested++;
        }
        runtime.prevAliveHighValueIds = curAliveHv;
      }

      // 破墙自适应 +10% 升阈值（支持百分比与固定阈值）
      const shelter = g.shelter || { lv: 0, hp: 0, max: 0 };
      const wallEval = P.evaluateWallState({
        shelterLv: shelter.lv,
        shelterHp: shelter.hp,
        shelterMax: shelter.max,
        prevWallHp: runtime.prevWallHp,
        repairThreshold: cfg.wall.repairThreshold,
        repairThresholdPct: cfg.wall.usePctThreshold ? cfg.wall.repairThresholdPct : null,
        inv: g.inv || {}
      });
      runtime.prevWallHp = shelter.hp;
      if (wallEval.thresholdBumped) {
        cfg.wall.repairThreshold = wallEval.nextThreshold;
        if (wallEval.nextPct != null) cfg.wall.repairThresholdPct = wallEval.nextPct;
        persistConfig();
        addLog(`检测到破墙！修墙阈值永久上调 +10% -> ${wallEval.nextThreshold}`);
      }

      if (!cfg.enabled) {
        releaseAllBotKeys();
        return;
      }

      if (now < runtime.manualYieldUntil) {
        releaseAllBotKeys();
        return;
      }
      if (cfg.gather.pauseOnPostCombat && !cfg.gather.autoClearPosts && g.garrison != null) {
        releaseAllBotKeys();
        return;
      }
      if (g.over) {
        releaseAllBotKeys();
        return;
      }

      // 1) 防大地图永久冻结自愈：游戏源码在 world.isOpen 时会暂停老家主循环 (Wd=0)，
      //    主角阵亡留在老家 3s 会原生自动复活并跳过黑夜回血，因此严禁再自动切大地图冻结复活！
      //    若当前正因旧版避险或主角倒下卡在大地图，立刻自动关闭大地图恢复运行。
      if (world && world.isOpen && !g.arena && (runtime.botEscapeWorldOpen || g.down)) {
        runtime.botEscapeWorldOpen = false;
        world.close?.();
        addLog('检测到老家时钟被大地图冻结 · 已自动返回老家复活/继续运行');
        return;
      }

      // 2) 大地图开启期间：白天查大怪/商队，不发地面键盘，但保持弹窗清理与防超时退出
      if (world && world.isOpen && !g.arena) {
        releaseAllBotKeys();
        dismissGamePopups(hud);
        tryWorldBossAndRaid(g);
        return;
      }

      if (g.down) {
        releaseAllBotKeys();
        dismissGamePopups(hud);
        return;
      }

      // 3) 攻城演武期间不接管；竞技场打大怪智能走A与防撞边界绕圈拉扯
      if (g.arena) {
        dismissGamePopups(hud);
        if (g.arena.kind === 'siege') {
          releaseAllBotKeys();
          return;
        }
        const hero = g.hero;
        const enemies = g.enemies || [];
        const arenaCenter = { x: Number(g.arena.x) || 0, z: Number(g.arena.z) || 0 };
        // v7.3.0 极限抢首杀：源码 updateArena 在 arenaBoss 倒下瞬间立刻结束战斗并清除全场小怪！
        // 100% 全程集火 arenaBoss，绝不分心清理小怪白送 3~5 秒给对手抢先手！
        const bossEnemy = enemies.find((e) => e && e.arenaBoss);
        const tgt = bossEnemy || enemies[0] || null;
        const act = P.decideCombatAction({
          hero: { ...hero, maxHp: g.maxHp || 100 },
          target: tgt ? { ...tgt, radius: g.cfg?.enemies?.[tgt.kind]?.radius || 0.8 } : null,
          enemies,
          shots: g.shots || [],
          atkCdLeft: hero.atkT || 0,
          weapon: g.weapon || {},
          wallsUp: false,
          inCamp: false,
          prevMode: runtime.lastCombatMode
        });
        runtime.lastCombatMode = act.mode;
        const arenaHpPct = (hero.hp || 0) / Math.max(1, g.maxHp || 100);
        const nearEdge = Math.abs(hero.x) > F.WORLD_BOUND - 9 || Math.abs(hero.z) > F.WORLD_BOUND - 9;

        if (act.mode === 'dodge') {
          runtime.actionText = '大怪竞技场 · 躲避弹幕';
          applyVectorToKeys(act.move, false);
        } else if ((arenaHpPct < 0.34 && tgt && act.mode === 'approach') || (act.mode === 'kite' && nearEdge)) {
          // 防卡墙角：始终沿朝向竞技场中心的切线绕圈拉扯，绝不再顶死在 (-58, +58) 地图边缘！
          const kiteVec = P.computeArenaKiteVector(hero, tgt, arenaCenter, F.WORLD_BOUND);
          runtime.actionText = `大怪竞技场 · 绕圈回血 (${Math.round(arenaHpPct * 100)}%)`;
          applyVectorToKeys(kiteVec, Boolean(act.attack));
        } else {
          runtime.actionText = tgt ? `大怪竞技场 · ${act.mode} (${tgt.kind})` : '大怪竞技场 · 搜寻目标';
          applyVectorToKeys(act.move, act.attack);
        }
        return;
      }

      // 4) 解析当前生效模式（升级 smart / 打金 goldfarm）
      const effectiveMode = resolveRuntimeEffectiveMode(g);

      // 一键手动回营
      if (runtime.forceReturnCamp) {
        if (g.inCamp) {
          runtime.forceReturnCamp = false;
          releaseAllBotKeys();
          addLog('已回到营地');
        } else {
          moveTowardsPoint(g, { x: 0, z: 2 }, { allowObstacleSteer: true });
        }
        return;
      }

      // 5) 全游戏主线任务智能时序与切图规划
      const heroHpPct = (g.hero?.hp ?? 100) / Math.max(1, g.maxHp || 100);
      const nextPost = typeof g.nextPost === 'object' ? g.nextPost : (typeof g.nextPost === 'function' ? null : g.nextPost);
      const activeQuest = F.getActiveMainQuest(g.questMain || 0);
      const activeQuestGoal = activeQuest?.goal || null;
      const questDir = P.resolveQuestDirective({
        activeMainQuest: activeQuest,
        shelterLv: shelter.lv,
        ch: g.ch || 0,
        phase: g.phase,
        left: g.left || 0,
        power: g.power || 0,
        heroDmg: g.dmg || 0,
        heroAtkCd: g.atkCd || g.weapon?.cd || 0.85,
        heroMaxHp: g.maxHp || 100,
        heroHpPct,
        weapon: g.weapon || {},
        weaponIdx: g.hero?.w || 0,
        barracksLv: g.barracks || 0,
        squad: g.squad || [],
        cleared: g.cleared || [],
        leftVillage: Boolean(g.leftVillage),
        canTravelFn: (idx) => g.canTravel(idx),
        nextPost,
        outpostFailLog: runtime.outpostFailLog,
        nowMs: now
      });
      const stageInfo = P.resolveStageStrategy({
        shelterLv: shelter.lv,
        questMain: g.questMain || 0,
        currentCh: g.ch || 0,
        barracksLv: g.barracks || 0,
        squad: g.squad || [],
        squadCap: g.cap || 0
      });
      const chPlan = resolveChapterTargets(g, questDir);
      const allowNightGather = Boolean(stageInfo.shouldNightGather || cfg.chapterSwitch.forceNightGatherWithoutTowers);
      const effectiveDayCh =
        cfg.chapterSwitch.harvestCycle && runtime.harvestCycleCh != null && g.ch === runtime.harvestCycleCh
          ? runtime.harvestCycleCh
          : chPlan.dayCh;
      const trans = P.planChapterAndNightTransition({
        seamlessMode: (cfg.chapterSwitch.seamlessMode && chPlan.unlockedCount >= 2) || questDir.overrideDayCh != null,
        allowNightGather,
        phase: g.phase,
        left: g.left,
        ch: g.ch,
        inCamp: g.inCamp,
        wallsUp: g.wallsUp,
        hero: g.hero,
        speed: getEffectiveSpeed(g),
        dayCh: effectiveDayCh,
        nightCh: chPlan.nightCh,
        duskSwitched: runtime.duskSwitched,
        returnHomeBeforeSec: cfg.chapterSwitch.returnHomeBeforeSec,
        seamlessBufferSec: cfg.chapterSwitch.seamlessBufferSec,
        canTravelFn: (idx) => g.canTravel(idx)
      });

      if (trans.clearDuskLock) runtime.duskSwitched = false;

      // 紧急修墙（绝不在修墙后 releaseAllBotKeys 冻结战斗！异步发请求后继续全速砍怪/走A）
      if (cfg.wall.autoRepair && wallEval.emergencyRepair) {
        if (!g.inCamp) {
          // 边退边砍近身威胁怪，防止回营途中白挨刀
          const blockThreat = P.selectFieldEnemy({
            hero: g.hero,
            enemies: g.enemies || [],
            squad: g.squad || [],
            lockedEnemyId: runtime.lockedEnemyId,
            phase: g.phase
          });
          const reach = Number(g.weapon?.reach) || 2.1;
          const canSlashWhileRetreating =
            blockThreat && P.dist2D(g.hero.x, g.hero.z, blockThreat.x, blockThreat.z) <= reach + 0.5;
          moveTowardsPoint(g, { x: 0, z: 2 }, { attack: Boolean(canSlashWhileRetreating) });
          return;
        }
        if (g.inCamp) {
          if (tryEconCall('repair', 1800, () => g.repair())) {
            if (g.phase === 'night') runtime.repairsThisNight++;
            addLog(`紧急修墙 (第 ${runtime.repairsThisNight} 次 · 耐久 ${Math.round(shelter.hp)}/${shelter.max})`);
          }
        }
      }

      if (trans.travelTo != null && g.travelOk(trans.travelTo)) {
        if (canNetworkAction() && now - (runtime.lastTravelAt || 0) >= 5000 && hud.onTravel(trans.travelTo)) {
          runtime.lastTravelAt = now;
          if (trans.setDuskLock) runtime.duskSwitched = true;
          runtime.lockedNodeId = null;
          runtime.choppingNodeId = null;
          addLog(`无缝切图 -> 【${F.CHAPTERS[trans.travelTo]?.zh || trans.travelTo}】`);
          return;
        }
        // 防南门 8.3m 边界切图抽搐：已在营内等待网络同步切图时，往营地内侧多迈一步站稳等待，绝不穿透出门又被拉回！
        runtime.actionText = `营内等待切图 -> 【${F.CHAPTERS[trans.travelTo]?.zh || trans.travelTo}】`;
        if (Math.hypot(g.hero.x, g.hero.z) > 6.5) {
          moveTowardsPoint(g, { x: 0, z: 5.2 }, { attack: false, allowObstacleSteer: false });
        } else {
          releaseAllBotKeys();
        }
        return;
      }
      if (trans.needReturnCamp && (g.phase !== 'night' || trans.nightGatherAllowed)) {
        const rThreat = P.selectFieldEnemy({
          hero: g.hero,
          enemies: g.enemies || [],
          squad: g.squad || [],
          lockedEnemyId: runtime.lockedEnemyId,
          phase: g.phase
        });
        const reach = Number(g.weapon?.reach) || 2.1;
        const hitOnWay = rThreat && P.dist2D(g.hero.x, g.hero.z, rThreat.x, rThreat.z) <= reach + 0.5;
        runtime.actionText = '回营准备无缝切图';
        moveTowardsPoint(g, { x: 0, z: 2 }, { attack: Boolean(hitOnWay) });
        return;
      }

      // 6) 营地待办事务评估 + 一站式办理（统计外派行军/商队/绿洲驻守占编 + 连续招兵无增长自动退避，绝不因“小弟满了”死卡营地）
      let awayTroops = Number(hud.eliteAwayN) || 0;
      const wdNow = refs.world?.data;
      const myUid = refs.world?.myId || wdNow?.me?.userId || wdNow?.me?.city?.id;
      if (wdNow && Array.isArray(wdNow.marches)) {
        for (const m of wdNow.marches) {
          if (!m || m.state === 'done') continue;
          if (myUid && m.userId !== myUid) continue;
          if (Array.isArray(m.army)) {
            for (const item of m.army) awayTroops += Math.max(0, Number(item?.n) || 0);
          } else if (m.kind === 'caravan') {
            awayTroops += 1;
          }
        }
      }
      if (wdNow && Array.isArray(wdNow.oases) && myUid) {
        for (const o of wdNow.oases) {
          if (!o) continue;
          const ownerId = o.ownerId || o.userId || o.owner?.userId || o.owner;
          if (ownerId !== myUid) continue;
          if (Array.isArray(o.army)) {
            for (const item of o.army) awayTroops += Math.max(0, Number(item?.n) || 0);
          } else if (Number(o.troops) > 0) {
            awayTroops += Number(o.troops);
          }
        }
      }
      if (runtime.lastHireSquadLen != null && (g.squad?.length || 0) > runtime.lastHireSquadLen) {
        runtime.hireNoGrowthCount = 0;
        runtime.lastHireSquadLen = g.squad.length;
      }

      // 若因外派兵占编处于招兵退避期，一旦在营兵力实际减少（战损或遣散）立刻解除退避补兵
      if (runtime.hireBlockedUntil > now && runtime.hireBlockedSquadLen != null && (g.squad?.length || 0) < runtime.hireBlockedSquadLen) {
        runtime.hireBlockedUntil = 0;
        runtime.hireBlockedSquadLen = null;
      }

      const campErrands = P.evaluateCampErrands({
        shelterLv: shelter.lv,
        barracksLv: g.barracks || 0,
        weaponIdx: g.hero?.w || 0,
        storeLv: g.store || 0,
        mineLv: g.mine || 0,
        inv: g.inv || {},
        squad: g.squad || [],
        squadCap: g.cap || 0,
        awayTroops,
        hirePaused: now < (runtime.hireBlockedUntil || 0),
        recruitLv: g.recruitLv || 1,
        workers: g.workers || 0,
        minersOut: Boolean(g.minersOut),
        cards: g.cards || [],
        vipLv: g.vip || 0,
        eliteAway: hud.eliteAway || [],
        nftReady: Boolean(g.nft && (g.nftStored?.()?.gem || 0) >= 1),
        activeQuestGoal,
        campCfg: cfg.camp,
        caravanEnabled: Boolean(cfg.caravan.enabled),
        presetMode: effectiveMode,
        rawPresetMode: cfg.presetMode,
        hiredThisNight: runtime.hiredThisNight,
        phase: g.phase,
        gemBound: g.gemBound || 0,
        protectTradableGems: Boolean(cfg.market?.protectTradableGems),
        allowDismissExcessWorkers: cfg.presetMode === 'smart',
        bossMode: cfg.world?.bossMode || 'quest',
        bossHuntCombatReserve: cfg.world?.bossHuntCombatReserve ?? 6,
        autoUpgrade: cfg.autoUpgrade === true, // mod v0.0.1：全量自动升级（可动用可交易钻）
        autoUpgradeBoundOnly: cfg.autoUpgradeBoundOnly !== false // mod v0.0.2：仅绑定钻自动升级，缺省开
      });

      if (g.inCamp) {
        // 白天有游戏自带免费回血 (wallRegen)，严禁在 90%+ 血线浪费宝贵木/石修墙！仅在黑夜、白天低血 <=55% 或临近黄昏 <=14s 且 <=72% 时才修墙
        const allowRoutineRepair =
          g.phase === 'night'
            ? true
            : shelter.max > 0 && (shelter.hp <= shelter.max * 0.55 || (g.left <= 14 && shelter.hp <= shelter.max * 0.72));
        if (cfg.wall.autoRepair && wallEval.needsRepair && allowRoutineRepair) {
          if (tryEconCall('repair', 1200, () => g.repair())) {
            if (g.phase === 'night') runtime.repairsThisNight++;
            addLog(`修复围墙 (耐久 ${Math.round(shelter.hp)}/${shelter.max})`);
          }
        }

        // 游戏源码已证实：minersOut=true 时矿工无敌且白天黑夜全天候全图挖木/石/金/钻！必须校验 g.minersOut 真实翻转防假日志
        if (campErrands.needMiners) {
          tryEconCall(
            'miners',
            3200,
            () => {
              if (typeof hud.onMiners === 'function') hud.onMiners();
              return Boolean(g.minersOut);
            },
            `全天候派遣 ${g.workers} 名矿工全图挖矿`
          );
        }

        if (cfg.camp.autoNftCollect && g.nft && (g.nftStored?.()?.gem || 0) >= 1) {
          tryEconCall('nftCollect', 15000, () => g.nftCollect(), '自动收取 NFT 矿机');
        }

        // 升级模式自动精简打金遗留的多余矿工（如 17 -> 10），腾出宝贵人口招满高爆发兵！
        if (campErrands.dismissExcessWorker && typeof g.dismiss === 'function') {
          if (
            tryEconCall(
              'dismiss',
              1200,
              () => g.dismiss('worker'),
              `升级模式精简多余矿工 (${campErrands.workerCount}→${campErrands.targetWorkers})`
            )
          ) {
            runtime.campErrandWaitSince = now;
          }
        } else if (campErrands.upgradeTroopDismiss && typeof g.dismiss === 'function') {
          if (
            tryEconCall(
              'dismiss',
              1600,
              () => g.dismiss(campErrands.upgradeTroopDismiss),
              `大怪爆发队换装：退编普通弩手换招斧王/火法师`
            )
          ) {
            runtime.campErrandWaitSince = now;
          }
        }

        // 免费自动上阵闲置精英卡（3~5★战力远超普通兵，0 费用）
        if (campErrands.elitePlan) {
          if (campErrands.elitePlan.action === 'deploy' && typeof g.eliteOn === 'function') {
            const uName = F.UNITS[campErrands.elitePlan.card.t]?.zh || campErrands.elitePlan.card.t;
            tryEconCall('eliteOn', 1600, () => g.eliteOn(campErrands.elitePlan.card.i), `免费上阵精英 ${uName} ${campErrands.elitePlan.card.s || 1}★`);
          } else if (campErrands.elitePlan.action === 'make_room' && typeof g.dismiss === 'function') {
            const dName = F.UNITS[campErrands.elitePlan.dismissUnit]?.zh || campErrands.elitePlan.dismissUnit;
            tryEconCall('dismiss', 1800, () => g.dismiss(campErrands.elitePlan.dismissUnit), `腾出普通兵位 (${dName}) 换上高星精英`);
          }
        }

        const upg = campErrands.upgradePlan;
        // mod v0.0.2：仅绑定钻模式执行日志标注钻耗/绑定钻余额；绑定钻不足跳过时节流提示（60s 一次）
        const boundTag = upg.boundOnly ? `（仅绑定钻 ${Number(upg.cost?.gem) || 0}/${upg.boundGems}）` : '';
        if (upg.action === 'shelter') tryEconCall('build', 1200, () => g.build(), `升级老家 -> Lv.${shelter.lv + 1}${boundTag}`);
        else if (upg.action === 'barracks') tryEconCall('barracks', 1200, () => g.upgradeBarracks(), `升级兵营 -> Lv.${g.barracks + 1}${boundTag}`);
        else if (upg.action === 'weapon') {
          if (tryEconCall('forge', 1200, () => g.forge(), `锻造升级武器 -> #${(g.hero?.w || 0) + 1}${boundTag}`)) {
            runtime.campErrandWaitSince = now;
          }
        }
        else if (upg.action === 'store') tryEconCall('store', 1200, () => g.upgradeStore(), `升级仓库 -> Lv.${g.store + 1}${boundTag}`);
        else if (upg.action === 'mine') tryEconCall('mine', 1200, () => g.upgradeMine(), `升级金矿场 -> Lv.${g.mine + 1}${boundTag}`);
        else if (campErrands.boundUpgradeSkip && now - (runtime.lastBoundUpgradeSkipLogAt || 0) > 60000) {
          runtime.lastBoundUpgradeSkipLogAt = now;
          const skipName = { shelter: '升老家', barracks: '升兵营', weapon: '锻造武器', store: '升仓库', mine: '升金矿' }[campErrands.boundUpgradeSkip.action] || campErrands.boundUpgradeSkip.action;
          addLog(`仅绑定钻升级跳过${skipName}：需 ${campErrands.boundUpgradeSkip.gemCost} 绑定钻，现有 ${campErrands.boundUpgradeSkip.boundGems}（可交易钻不动）`);
        }

        // 分阶段智能招兵（优先补齐全部空位拉高战力；仅在真正发起下一次招兵仍见上次招兵未涨人口时，判定外派占编并退避 35s）
        if (campErrands.hirePlan) {
          const curSqLen = g.squad?.length || 0;
          const readyToHire = canNetworkAction() && !refs.hud?.claiming && now - runtime.lastEconAt >= 750 && now - runtime.lastClaimAt >= 1000 && now >= (runtime.econCooldowns.hire || 0);
          if (readyToHire) {
            if (runtime.lastHireSquadLen === curSqLen) {
              runtime.hireNoGrowthCount = (runtime.hireNoGrowthCount || 0) + 1;
            } else {
              runtime.hireNoGrowthCount = 0;
            }
            if (runtime.hireNoGrowthCount >= 2) {
              runtime.hireBlockedUntil = now + 300000;
              runtime.hireBlockedSquadLen = curSqLen;
              runtime.hireNoGrowthCount = 0;
              runtime.lastHireSquadLen = null;
              runtime.campErrandWaitSince = 0;
              addLog('检测到外派兵占编/服务端满员，暂停招兵 5 分钟继续外出发育（若减员立刻恢复）');
            } else {
              const uDef = F.UNITS[campErrands.hirePlan.unitKey];
              if (tryEconCall('hire', 1100, () => g.hire(campErrands.hirePlan.unitKey), `自动招募 ${uDef?.zh || campErrands.hirePlan.unitKey}`)) {
                runtime.lastHireSquadLen = curSqLen;
                if (g.phase === 'night') runtime.hiredThisNight++;
              }
            }
          }
        }
      }

      // 后台自动领奖 / 关教学提示「知道了」 / 每日 2 趟最远商队 / 大地图大怪与攻城开打 / 交易市场打金维护
      dismissGamePopups(hud);
      canRunClaims(g, now);
      if (cfg.caravan.enabled && g.phase === 'day' && g.left > 18) {
        dispatchFarthestCaravan(g, false);
      }
      const effectiveQuestDir =
        effectiveMode === 'goldfarm' || effectiveMode === 'fusion'
          ? { ...questDir, wantBoss: false, wantAttack: false, wantAlly: false, wantKing: false, overrideDayCh: null }
          : questDir;
      const hasPendingSiege =
        now - runtime.lastRaidAttemptAt < 180000 ||
        now - (runtime.lastKingAttemptAt || 0) < 180000 ||
        Boolean((refs.world?.data?.marches || []).some((m) => m && m.userId === refs.world?.myId && (m.kind === 'attack' || m.kind === 'king') && m.state !== 'done'));
      if (
        hasPendingSiege ||
        effectiveQuestDir.wantAlly ||
        (g.phase === 'day' &&
          (cfg.world.bossMode !== 'off' ||
            cfg.world.raidEnabled ||
            effectiveQuestDir.wantBoss ||
            effectiveQuestDir.wantAttack ||
            effectiveQuestDir.wantKing))
      ) {
        tryWorldBossAndRaid(g, effectiveQuestDir);
      }
      tryMarketMaintenance(g, now);
      tryWorldEconomyTasks(g, now);
      if (antiBanRestGate(g, now)) return; // mod v0.0.5：错峰休息（市场维护照常，停采集）

      // 营地一站式办完再出门：切图后或刚回营时，只要还有待办（派矿工/升建筑/锻造/招满兵/上精英）且无破墙危机，原地等网络空闲全部办完再出南门！
      if (g.inCamp && campErrands.hasAny && !g.garrison && !(g.phase === 'night' && !trans.nightGatherAllowed)) {
        const campUnderDirectAttack = (g.enemies || []).some((e) => e && (e.hp == null || e.hp > 0) && Math.hypot(e.x, e.z) < F.CAMP_R + 1.2);
        if (!campUnderDirectAttack) {
          if (!runtime.campErrandWaitSince) runtime.campErrandWaitSince = now;
          const errandWaitMs = effectiveMode === 'smart' ? 5500 : 2000; // mod v0.0.5：打金/融合营地待办只等 2s，非紧急不阻断出门刷钻
          if (now - runtime.campErrandWaitSince < errandWaitMs) {
            runtime.actionText = `营地办理：${campErrands.reasons.slice(0, 2).join(' · ')}`;
            releaseAllBotKeys();
            return;
          }
          // 网络持续繁忙超过 5.5s 未进展：暂缓 20s 防死等
          runtime.campErrandReturnCdUntil = now + 20000;
          runtime.campErrandWaitSince = 0;
        }
      } else if (!campErrands.hasAny) {
        runtime.campErrandWaitSince = 0;
      }

      // 7) 传统/低等级(无箭塔 Lv.0-10) 守夜智能战斗模式：根据武器类型(近战/远程)、血量迟滞、墙血与兵力动态决定出南门清场还是隔墙防守
      if (g.phase === 'night' && !trans.nightGatherAllowed) {
        const enemies = g.enemies || [];
        const stanceInfo = P.evaluateNightCombatStance({
          hero: g.hero,
          weapon: g.weapon || {},
          shelter,
          enemies,
          squad: g.squad || [],
          maxHp: g.maxHp || 100,
          wallsUp: Boolean(g.wallsUp),
          prevHoldWall: Boolean(runtime.lastNightHoldWall)
        });
        runtime.lastNightHoldWall = Boolean(stanceInfo.holdWall);
        const nightTarget = P.selectNightTarget(g.hero, enemies, runtime.lockedEnemyId, F.CAMP_R, g.dmg || 10);
        runtime.lockedEnemyId = nightTarget ? nightTarget.id : null;

        if (stanceInfo.holdWall && !g.inCamp) {
          const nearThreat = P.selectFieldEnemy({
            hero: g.hero,
            enemies,
            squad: g.squad || [],
            lockedEnemyId: runtime.lockedEnemyId,
            phase: g.phase
          });
          const reach = Number(g.weapon?.reach) || 2.1;
          const hitOnWay = nearThreat && P.dist2D(g.hero.x, g.hero.z, nearThreat.x, nearThreat.z) <= reach + 0.5;
          runtime.actionText = `黑夜回营护墙 (${stanceInfo.stance})`;
          moveTowardsPoint(g, { x: 0, z: 2 }, { attack: Boolean(hitOnWay) });
          return;
        }

        if (!nightTarget) {
          if (!g.inCamp) {
            runtime.actionText = '黑夜清场完毕 · 回营守城';
            moveTowardsPoint(g, { x: 0, z: 2 });
          } else {
            runtime.actionText = '营地戒备守夜';
            releaseAllBotKeys();
          }
          return;
        }

        const combat = P.decideCombatAction({
          hero: { ...g.hero, maxHp: g.maxHp || 100 },
          target: { ...nightTarget, radius: g.cfg?.enemies?.[nightTarget.kind]?.radius || 0.5 },
          enemies,
          shots: g.shots || [],
          atkCdLeft: g.hero.atkT || 0,
          weapon: g.weapon || {},
          campStay: stanceInfo.holdWall,
          wallsUp: Boolean(g.wallsUp),
          inCamp: Boolean(g.inCamp),
          prevMode: runtime.lastCombatMode
        });
        runtime.lastCombatMode = combat.mode;
        const modeTxt =
          stanceInfo.sallyOut && g.inCamp
            ? '出南门迎敌'
            : combat.mode === 'kite'
            ? '走A风筝'
            : combat.mode === 'dodge'
            ? '躲弹幕'
            : '迎战';
        runtime.actionText = `守夜${modeTxt} ${nightTarget.kind}`;
        routeAndApplyCombat(g, nightTarget, combat, { holdWall: stanceInfo.holdWall });
        return;
      }

      // 8) 采集、稳赢自动清据点与野外智能战斗
      const dodgeVec = P.computeProjectileDodge(g.hero, g.shots || []);
      if (dodgeVec) {
        runtime.stallState = P.updateGatherStall(runtime.stallState, g.hero, null, dtMs, true).state;
        applyVectorToKeys(dodgeVec, false);
        return;
      }

      // 评估低血回营休养与饱食度防饿死策略（白天残血 <38% 先回营回血到 72%，避免反复倒下）
      const heroFood = g.hero?.food ?? 100;
      if (heroFood <= cfg.gather.hungerThreshold) runtime.eatingEmergency = true;
      else if (heroFood >= Math.max(40, cfg.gather.hungerThreshold + 12)) runtime.eatingEmergency = false; // mod v0.0.5：吃到 40 解除（原 50）

      if (g.phase === 'day' && heroHpPct <= 0.38 && heroFood >= 30) runtime.healingRetreat = true;
      else if (g.phase === 'day' && heroHpPct <= 0.22) runtime.healingRetreat = true;
      else if (heroHpPct >= 0.72 || g.phase !== 'day') runtime.healingRetreat = false;

      // 若正在据点止损拉脱：优先径直拉开距据点 > 42m 触发游戏原生脱战重置（绝不回头白给）
      if (runtime.disengagingOutpost) {
        if (!g.garrison) {
          runtime.disengagingOutpost = null;
          runtime.outpostProbe = null;
          addLog('已安全拉脱据点守军（零死亡重置）');
        } else {
          const dp = runtime.disengagingOutpost.post || nextPost;
          let fleeTarget = { x: 0, z: 2 };
          if (dp) {
            const campDistFromPost = Math.hypot(dp.x, dp.z);
            if (campDistFromPost < 43) {
              const ax = g.hero.x - dp.x;
              const az = g.hero.z - dp.z;
              const al = Math.hypot(ax, az) || 1;
              fleeTarget = {
                x: Math.max(-55, Math.min(55, dp.x + (ax / al) * 45)),
                z: Math.max(-55, Math.min(55, dp.z + (az / al) * 45))
              };
            }
          }
          runtime.actionText = '据点止损拉脱 >42m 重置中';
          moveTowardsPoint(g, fleeTarget, { attack: false, allowObstacleSteer: true, unclearedPosts: [] });
          return;
        }
      }

      if (runtime.healingRetreat && g.phase === 'day' && !g.garrison) {
        const healThreat = P.selectFieldEnemy({
          hero: g.hero,
          enemies: g.enemies || [],
          squad: g.squad || [],
          lockedEnemyId: runtime.lockedEnemyId,
          phase: g.phase
        });
        const reach = Number(g.weapon?.reach) || 2.1;
        const canHit = !g.inCamp && healThreat && P.dist2D(g.hero.x, g.hero.z, healThreat.x, healThreat.z) <= reach + 0.5;
        if (g.inCamp) {
          runtime.actionText = `营地回血休养中 (${Math.round(heroHpPct * 100)}% -> 72%)`;
          releaseAllBotKeys();
        } else {
          runtime.actionText = `残血 (${Math.round(heroHpPct * 100)}%) 撤回老家回血`;
          moveTowardsPoint(g, { x: 0, z: 2 }, { attack: Boolean(canHit) });
        }
        return;
      }

      // 评估是否自动拿下据点（真实 TTK 估算 + 自适应试探记忆，不再死卡虚高推荐战力）
      const curPostKey = `${g.ch || 0}:${g.cleared?.[g.ch] || 0}`;
      const postEval = P.evaluateOutpostClear({
        autoClearPosts: Boolean(cfg.gather.autoClearPosts),
        postsOpen: Boolean(g.postsOpen),
        nextPost,
        ch: g.ch || 0,
        clearedCount: g.cleared?.[g.ch] || 0,
        myPower: g.power || 0,
        heroDmg: g.dmg || 0,
        heroAtkCd: g.atkCd || g.weapon?.cd || 0.85,
        heroMaxHp: g.maxHp || 100,
        heroHpPct,
        phase: g.phase,
        left: g.left || 0,
        arena: g.arena,
        down: g.down,
        activeQuestGoal,
        weapon: g.weapon || {},
        weaponIdx: g.hero?.w || 0,
        squad: g.squad || [],
        barracksLv: g.barracks || 0,
        failRecord: runtime.outpostFailLog[curPostKey] || null,
        nowMs: now
      });

      if (g.garrison != null) {
        // 正在攻打据点守军：记录试探基准 + 实时止损监控（血 <32% 或伤亡过重立刻拉脱 >42m 重置）
        const gKey = `${g.ch || 0}:${g.garrison.k}`;
        const curCombatAllies = (g.squad || []).filter((u) => u && (u.hp == null || u.hp > 0) && u.t !== 'worker').length;
        const gIds = g.garrison.ids;
        const remGarrisonEnemies = (g.enemies || []).filter((e) => e && (e.hp == null || e.hp > 0) && (!gIds || gIds.has(e.id))).length;
        if (!runtime.outpostProbe || runtime.outpostProbe.key !== gKey) {
          runtime.outpostProbe = {
            key: gKey,
            startAllies: curCombatAllies,
            initialEnemies: Math.max(1, remGarrisonEnemies),
            post: nextPost
          };
        }
        const stopCheck = P.shouldDisengageOutpost({
          heroHpPct,
          startCombatAllies: runtime.outpostProbe.startAllies,
          currentCombatAllies: curCombatAllies,
          remainingEnemies: remGarrisonEnemies,
          initialEnemies: runtime.outpostProbe.initialEnemies,
          phase: g.phase,
          left: g.left || 0,
          allowNightGather
        });
        if (stopCheck.disengage) {
          runtime.outpostFailLog[gKey] = {
            power: g.power || 0,
            weaponIdx: g.hero?.w || 0,
            barracksLv: g.barracks || 0,
            at: now,
            reason: stopCheck.reason
          };
          runtime.disengagingOutpost = { key: gKey, post: runtime.outpostProbe.post || nextPost };
          addLog(`据点 #${(g.garrison.k || 0) + 1} 触发止损撤退 (${stopCheck.reason})，升武器/兵营或提战后自动再战`);
          return;
        }

        const gEnemy = P.selectFieldEnemy({
          hero: g.hero,
          enemies: g.enemies || [],
          squad: g.squad || [],
          lockedEnemyId: runtime.lockedEnemyId,
          phase: 'night' // 允许积极锁近身据点守军
        });
        runtime.lockedEnemyId = gEnemy ? gEnemy.id : null;
        if (gEnemy) {
          const combat = P.decideCombatAction({
            hero: { ...g.hero, maxHp: g.maxHp || 100 },
            target: { ...gEnemy, radius: g.cfg?.enemies?.[gEnemy.kind]?.radius || 0.5 },
            enemies: g.enemies || [],
            shots: g.shots || [],
            atkCdLeft: g.hero.atkT || 0,
            weapon: g.weapon || {},
            wallsUp: Boolean(g.wallsUp),
            inCamp: Boolean(g.inCamp),
            prevMode: runtime.lastCombatMode
          });
          runtime.lastCombatMode = combat.mode;
          runtime.actionText = `清剿据点守军 (剩${remGarrisonEnemies}只 · ${combat.mode})`;
          routeAndApplyCombat(g, gEnemy, combat, { holdWall: false });
          return;
        }
      } else {
        runtime.outpostProbe = null;
      }

      if (postEval.engage && nextPost && effectiveMode === 'smart') { // mod v0.0.5：打金/融合不打据点（打断串钻）
        const ttkTxt = postEval.metrics ? `~${Math.round(postEval.metrics.estTtkSec)}s` : '';
        runtime.actionText = `推进据点 #${(g.cleared?.[g.ch] || 0) + 1} (预估清场 ${ttkTxt})`;
        moveTowardsPoint(g, nextPost, { attack: true, allowObstacleSteer: true, unclearedPosts: [] });
        return;
      }

      // mod v0.0.2：仅绑定钻模式同样需要材料缺口权重（攒木石金等绑定钻够付时升级），但钻预算封顶绑定钻且不为升级追钻矿
      const boundOnlyWeights = cfg.autoUpgrade !== true && cfg.autoUpgradeBoundOnly !== false;
      const upgWeightsOn = cfg.autoUpgrade === true || boundOnlyWeights;
      const needWeights = P.computeUpgradeNeedWeights(
        {
          inv: boundOnlyWeights
            ? { ...g.inv, gem: P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0).bound }
            : g.inv,
          shelterLv: shelter.lv,
          barracksLv: g.barracks,
          weaponIdx: g.hero?.w || 0,
          storeLv: g.store,
          mineLv: g.mine
        },
        {
          shelter: upgWeightsOn && cfg.camp.upgradeShelter,
          barracks: upgWeightsOn && cfg.camp.upgradeBarracks,
          weapon: upgWeightsOn && cfg.camp.upgradeWeapon,
          store: upgWeightsOn && cfg.camp.upgradeStore,
          mine: upgWeightsOn && cfg.camp.upgradeMine
        },
        { activeQuestGoal }
      );
      if (boundOnlyWeights) needWeights.gem = 0; // 绑定钻靠任务/签到攒，采可交易钻补不上，不为升级追钻矿

      const nightBreached = (g.enemies || []).some((e) => e && Math.hypot(e.x, e.z) < F.CAMP_R);
      const nightSafeForSweep =
        stageInfo.hasArrowTowers &&
        !nightBreached &&
        (shelter.max <= 0 || shelter.hp >= shelter.max * 0.45); // mod v0.0.5：夜扫墙血门 55%->45%

      const unclearedPosts = P.getUnclearedPosts(g.posts || [], g.cleared?.[g.ch] || 0);

      // 野外主动回营办理紧急事务（FSM 承诺锁：一旦决定回营办理，直达营内 (0,4.5) 办完为止，绝不半路掉头！）
      // 若手头刚走到距矿点 <=8m 准备收尾，且并非缺矿工/空兵(<2)，先顺手采完脚边这棵再回营，拒绝半路折返！
      const nearGarrisonFight =
        g.garrison != null &&
        (g.enemies || []).some((e) => e && (e.hp == null || e.hp > 0) && P.dist2D(g.hero.x, g.hero.z, e.x, e.z) < 12.5);
      const curLockedObj = runtime.lockedNodeId != null ? (g.nodes || []).find((n) => n && n.alive && n.id === runtime.lockedNodeId) : null;
      const finishingUnderfootNode =
        curLockedObj && P.dist2D(g.hero.x, g.hero.z, curLockedObj.x, curLockedObj.z) <= 8.5;
      const combatCntNow = (g.squad || []).filter((u) => u && u.t !== 'worker').length;
      const mustReturnImmediately =
        runtime.mission.id === 'CAMP_ERRANDS' || campErrands.needMiners || combatCntNow < 2;

      if (
        !g.inCamp &&
        !nearGarrisonFight &&
        campErrands.shouldReturnFromField &&
        (effectiveMode === 'smart' || mustReturnImmediately) && // mod v0.0.5：打金/融合非紧急待办不野外拽人，切图回营时顺办
        !runtime.eatingEmergency &&
        now >= (runtime.campErrandReturnCdUntil || 0) &&
        (mustReturnImmediately || !finishingUnderfootNode) &&
        (g.phase === 'night' || (g.left || 0) > 12)
      ) {
        runtime.mission = { id: 'CAMP_ERRANDS', until: now + 6000 };
        runtime.lockedNodeId = null;
        runtime.choppingNodeId = null;
        const retThreat = P.selectFieldEnemy({
          hero: g.hero,
          enemies: g.enemies || [],
          squad: g.squad || [],
          lockedEnemyId: runtime.lockedEnemyId,
          phase: g.phase
        });
        const reach = Number(g.weapon?.reach) || 2.1;
        const slashWay = retThreat && P.dist2D(g.hero.x, g.hero.z, retThreat.x, retThreat.z) <= reach + 0.5;
        runtime.actionText = `回营办理：${campErrands.reasons.slice(0, 2).join(' · ')}`;
        moveTowardsPoint(g, { x: 0, z: 4.5 }, { attack: Boolean(slashWay), allowObstacleSteer: true, unclearedPosts });
        return;
      }
      if (g.inCamp && runtime.mission.id === 'CAMP_ERRANDS' && !campErrands.hasAny) {
        runtime.mission = { id: 'IDLE', until: 0 };
      }

      // 双图高频刷钻/刷金宝箱重置循环 + 孤钻边际收益剪枝：
      // 打金模式：精确 TSP 串烧全部钻矿；若只剩 1~2 颗远角孤钻边际效率低于直接切图重刷 7 颗新钻，直接回营秒切！
      const isGoldFarmCycle = effectiveMode === 'goldfarm' || effectiveMode === 'fusion'; // mod v0.0.5：融合跑打金串钻引擎
      // mod v0.0.5 融合材料缺口判定：木/石/金任一权重 >0 且绑定钻够付升级钻耗（升级只差材料）时临时切高图采材料
      if (effectiveMode === 'fusion') {
        const matGap = Math.max(Number(needWeights?.wood) || 0, Number(needWeights?.stone) || 0, Number(needWeights?.gold) || 0);
        const wasMat = Boolean(runtime.fusionMatMode);
        runtime.fusionMatMode = matGap > 0.5;
        if (runtime.fusionMatMode !== wasMat) {
          addLog(runtime.fusionMatMode ? '⚡ 融合：升级材料缺口大，临时切高图采材料' : '⚡ 融合：材料补满，回低图刷钻');
        }
      } else {
        runtime.fusionMatMode = false;
      }
      // mod：smart 模式材料不缺（或升级正缺钻）时切钻优先——TSP 串钻矿 + 切图重置，
      // 材料缺口期保持原冲级采集逻辑，绝不拖慢升级
      const smartGemFirst = Boolean(
        (effectiveMode === 'fusion' && !runtime.fusionMatMode) ||
        (effectiveMode === 'smart' &&
          needWeights &&
          (((Number(needWeights.wood) || 0) <= 0 &&
            (Number(needWeights.stone) || 0) <= 0 &&
            (Number(needWeights.gold) || 0) <= 0) ||
            (Number(needWeights.gem) || 0) > 0))
      );
      const minHvHarvested = isGoldFarmCycle ? 2 : 2;
      const cycleCooldownMs = isGoldFarmCycle ? 9000 : 12000; // mod：smart 切图冷却 55s -> 12s
      const workerNodes = new Set();
      for (const u of g.squad || []) {
        if (u && u.t === 'worker' && u.node && u.node.id != null) {
          workerNodes.add(u.node.id);
        }
      }
      const bootsLv = Number(g.relics?.boots) || 0;
      const magnetLv = Number(g.relics?.magnet) || 0;
      const featherLv = Number(g.relics?.feather) || 0;
      const needCoreRelics = bootsLv < 5 || magnetLv < 5 || featherLv < 5;
      const liveHeroSpeed = F.HERO_BASE_SPEED * (1 + 0.08 * bootsLv) * (g.hero?.hasteT > 0 ? 1.4 : 1);
      const liveGatherPer = Math.max(1, Number(g.gatherPer) || (1 + Math.floor((g.hero?.w || 0) / 5) + magnetLv));
      const liveAtkCd = Math.max(0.18, Number(g.atkCd) || Number(g.weapon?.cd) || 0.45);
      const gemNodeHp = 10 * (1 + (g.ch || 0) * 0.5);
      const mineSecPerGem = Math.ceil(gemNodeHp / liveGatherPer) * liveAtkCd;
      const altCycleCh = g.ch === chPlan.dayCh ? chPlan.nightCh : chPlan.dayCh;
      const canCycleNow = Boolean(
        (isGoldFarmCycle || smartGemFirst) &&
          cfg.chapterSwitch.harvestCycle &&
          cfg.chapterSwitch.seamlessMode &&
          chPlan.unlockedCount >= 2 &&
          g.phase === 'day' &&
          (g.left || 0) >= 10 &&
          altCycleCh !== g.ch &&
          g.canTravel?.(altCycleCh) &&
          now - (runtime.lastHarvestCycleAt || 0) >= cycleCooldownMs - 4500
      );

      if (
        (isGoldFarmCycle || smartGemFirst) && // mod v0.0.5：修 cyclePlan 不受门控退化，材料缺口期不强制切图
        cfg.chapterSwitch.harvestCycle &&
        cfg.chapterSwitch.seamlessMode &&
        !g.garrison &&
        !runtime.eatingEmergency &&
        (runtime.mapHighValueHarvested || 0) >= minHvHarvested
      ) {
        const cyclePlan = P.planHarvestResetCycle({
          enabled: true,
          unlockedCount: chPlan.unlockedCount,
          phase: g.phase,
          left: g.left || 0,
          ch: g.ch || 0,
          dayCh: chPlan.dayCh,
          nightCh: chPlan.nightCh,
          inCamp: Boolean(g.inCamp),
          nodes: g.nodes || [],
          unclearedPosts,
          safePostRadius: cfg.gather.safePostRadius,
          blacklist: runtime.nodeBlacklist,
          nowMs: now,
          lastCycleAtMs: runtime.lastHarvestCycleAt || 0,
          cooldownMs: cycleCooldownMs,
          // mod：smart 钻优先且核心圣物已满时只等钻矿清光即切图（远角宝箱不再拖住循环，宝箱切图后重生）
          gemsOnly: isGoldFarmCycle || (smartGemFirst && !needCoreRelics),
          minLeftSec: isGoldFarmCycle ? 10 : 20,
          canTravelFn: (idx) => g.canTravel?.(idx)
        });
        let forcePruneCycle = false;
        if (!cyclePlan.shouldCycle && canCycleNow && cyclePlan.remainingHighValue > 0 && cyclePlan.remainingHighValue <= 3) { // mod v0.0.5：剪枝扩展到 <=3 颗
          const safeAliveGems = (g.nodes || []).filter(
            (n) =>
              n &&
              n.alive &&
              n.kind === 'gem' &&
              !(runtime.nodeBlacklist[n.id] && runtime.nodeBlacklist[n.id] > now) &&
              (!unclearedPosts.length || !P.isNearUnclearedPost(n.x, n.z, unclearedPosts, cfg.gather.safePostRadius))
          );
          const tourCheck = P.planOptimalGemTour({
            hero: g.hero,
            gemNodes: safeAliveGems,
            workerNodes,
            heroSpeed: liveHeroSpeed,
            mineSecPerGem,
            canCycleNow: true,
            // mod v0.0.5：切图真实开销=剩余冷却+回营 travel 门控 5s+营地等待约 2s，不再写死 4s
            cycleOverheadSec: Math.max(4, (cycleCooldownMs - (now - (runtime.lastHarvestCycleAt || 0))) / 1000) + 7
          });
          if (tourCheck.shouldAbortToCycle) {
            forcePruneCycle = true;
          }
        }
        const effectiveCycle = forcePruneCycle
          ? {
              shouldCycle: true,
              needReturnCamp: !g.inCamp,
              travelTo: g.inCamp && now - (runtime.lastHarvestCycleAt || 0) >= cycleCooldownMs ? altCycleCh : null,
              targetCh: altCycleCh
            }
          : cyclePlan;
        if (effectiveCycle.shouldCycle) {
          if (effectiveCycle.travelTo != null && g.travelOk?.(effectiveCycle.travelTo)) {
            if (canNetworkAction() && now - (runtime.lastTravelAt || 0) >= 5000 && hud.onTravel?.(effectiveCycle.travelTo)) {
              runtime.lastTravelAt = now;
              runtime.lastHarvestCycleAt = now;
              runtime.harvestCycleCh = effectiveCycle.travelTo;
              runtime.lockedNodeId = null;
              runtime.choppingNodeId = null;
              clearNavCache();
              addLog(
                `${forcePruneCycle ? '放弃远角孤钻 · 提前' : '钻箱已清光 · '}切图秒刷全图资源 -> 【${F.CHAPTERS[effectiveCycle.travelTo]?.zh || effectiveCycle.travelTo}】`
              );
              return;
            }
            // 同理：营内等待切图重刷时绝不穿透走出南门导致 8.3m 边界发抖
            runtime.actionText = `营内等待切图秒刷 -> 【${F.CHAPTERS[effectiveCycle.travelTo]?.zh || effectiveCycle.travelTo}】`;
            if (Math.hypot(g.hero.x, g.hero.z) > 6.5) {
              moveTowardsPoint(g, { x: 0, z: 5.2 }, { attack: false, allowObstacleSteer: false });
            } else {
              releaseAllBotKeys();
            }
            return;
          }
          if (effectiveCycle.needReturnCamp) {
            runtime.actionText = `${forcePruneCycle ? '跳过远角孤钻' : '本图钻箱已清'} · 回营切图重刷【${F.CHAPTERS[effectiveCycle.targetCh]?.zh || effectiveCycle.targetCh}】`;
            moveTowardsPoint(g, { x: 0, z: 2 }, { attack: false, allowObstacleSteer: true, unclearedPosts });
            return;
          }
        }
      }

      const gatherNode = P.selectGatherTarget({
        hero: g.hero,
        nodes: g.nodes || [],
        lockedNodeId: runtime.lockedNodeId,
        enabledKinds: cfg.gather,
        food: runtime.eatingEmergency ? Math.min(heroFood, cfg.gather.hungerThreshold) : heroFood,
        hungerThreshold: cfg.gather.hungerThreshold,
        unclearedPosts,
        safePostRadius: cfg.gather.safePostRadius,
        blacklist: runtime.nodeBlacklist,
        nowMs: now,
        phase: g.phase,
        nightCollectRadius: g.phase === 'night' ? cfg.chapterSwitch.nightCollectRadius + (runtime.nightRadiusBoost || 0) : null, // mod v0.0.5：夜里半径清光逐级扩
        nightSweepHighValue: Boolean(cfg.chapterSwitch.nightSweepHighValue),
        nightSafeForSweep,
        needWeights,
        preferUpgradeMats: effectiveMode === 'smart',
        preferTradableGems: effectiveMode === 'goldfarm' || effectiveMode === 'fusion' || smartGemFirst, // mod v0.0.5：融合钻优先 TSP
        workerNodes,
        heroSpeed: liveHeroSpeed,
        heroHaste: (g.hero?.hasteT || 0) > 0,
        mineSecPerGem,
        canCycleNow,
        needCoreRelics,
        weaponGather: Number(g.weapon?.gather) || 1,
        weaponCd: Number(g.weapon?.cd) || 0.45
      });
      runtime.lockedNodeId = gatherNode ? gatherNode.id : null;

      // 饿急兜底：若当前饱食 <= 22 且全图暂无可采椰枣/木箱，优先回营休整（若已解锁 >= 2 张图则白天回营秒切图重刷满图椰枣）
      const isFoodGather = gatherNode && (gatherNode.kind === 'palm' || gatherNode.kind === 'crate');
      if (heroFood <= 22 && !isFoodGather) {
        runtime.lockedNodeId = null;
        const altFoodCh = chPlan.unlockedCount >= 2 ? (g.ch === chPlan.dayCh ? chPlan.nightCh : chPlan.dayCh) : null;
        if (altFoodCh != null && g.phase === 'day' && g.inCamp && g.travelOk(altFoodCh) && canNetworkAction() && hud.onTravel(altFoodCh)) {
          addLog(`严重缺粮 (${Math.round(heroFood)}) 切图重刷椰枣与宝箱 -> 【${F.CHAPTERS[altFoodCh]?.zh || altFoodCh}】`);
          return;
        }
        if (!g.inCamp) {
          runtime.actionText = `严重缺粮 (${Math.round(heroFood)}) 退回营地等待椰枣刷新`;
          moveTowardsPoint(g, { x: 0, z: 2 });
        } else {
          runtime.actionText = `营地节能休整 (${Math.round(heroFood)}) 等待椰枣刷新`;
          releaseAllBotKeys();
        }
        return;
      }

      let intendedDir = null;
      if (gatherNode) {
        const gx = gatherNode.x - g.hero.x;
        const gz = gatherNode.z - g.hero.z;
        const gd = Math.hypot(gx, gz) || 1;
        intendedDir = { x: gx / gd, z: gz / gd };
      }

      const fieldEnemy = P.selectFieldEnemy({
        hero: g.hero,
        enemies: g.enemies || [],
        squad: g.squad || [],
        lockedEnemyId: runtime.lockedEnemyId,
        moveDir: intendedDir,
        phase: g.phase
      });
      runtime.lockedEnemyId = fieldEnemy ? fieldEnemy.id : null;

      if (fieldEnemy) {
        const combat = P.decideCombatAction({
          hero: { ...g.hero, maxHp: g.maxHp || 100 },
          target: { ...fieldEnemy, radius: g.cfg?.enemies?.[fieldEnemy.kind]?.radius || 0.5 },
          enemies: g.enemies || [],
          shots: g.shots || [],
          atkCdLeft: g.hero.atkT || 0,
          weapon: g.weapon || {},
          wallsUp: Boolean(g.wallsUp),
          inCamp: Boolean(g.inCamp),
          prevMode: runtime.lastCombatMode
        });
        runtime.lastCombatMode = combat.mode;
        runtime.stallState = P.updateGatherStall(runtime.stallState, g.hero, gatherNode, dtMs, true).state;
        routeAndApplyCombat(g, fieldEnemy, combat, { holdWall: false });
        return;
      }

      if (!gatherNode) {
        // mod v0.0.5：夜里近圈清光先扩半径再回营，不站等；白天重置
        if (g.phase === 'night' && (runtime.nightRadiusBoost || 0) < 24) {
          runtime.nightRadiusBoost = (runtime.nightRadiusBoost || 0) + 8;
          return;
        }
        if (!g.inCamp) {
          moveTowardsPoint(g, { x: 0, z: 2 });
        } else {
          releaseAllBotKeys();
        }
        return;
      }
      if (g.phase === 'day') runtime.nightRadiusBoost = 0;

      const dNode = P.dist2D(g.hero.x, g.hero.z, gatherNode.x, gatherNode.z) - (gatherNode.r || 0.8);
      const reach = Number(g.weapon?.reach) || 2.1;
      // 精准对齐游戏 Game.target() 有效命中圈 (d < reach)，按武器真实射程第一时间挥砍，绝不画蛇添足贴脸多走 1.2m
      const enterDist = Math.max(1.25, reach * 0.91);
      const exitDist = Math.max(1.45, reach * 0.96);
      const wasChopping = runtime.choppingNodeId === gatherNode.id;
      const inChopRange = wasChopping ? dNode <= exitDist : dNode <= enterDist;
      runtime.choppingNodeId = inChopRange ? gatherNode.id : null;

      // 已进入挥砍距离时，禁止卡死计时器误拉黑正在砍的高血矿/宝箱！
      const stallRes = P.updateGatherStall(runtime.stallState, g.hero, gatherNode, dtMs, inChopRange);
      runtime.stallState = stallRes.state;
      if (stallRes.stalled) {
        runtime.nodeBlacklist[gatherNode.id] = now + 15000;
        runtime.lockedNodeId = null;
        runtime.choppingNodeId = null;
        addLog(`目标 #${gatherNode.id} 连续 6.5s 无净推进，暂时换点`);
        return;
      }

      if (inChopRange) {
        runtime.actionText = `采集中 ${gatherNode.kind} #${gatherNode.id} (${dNode.toFixed(1)}m)`;
        applyVectorToKeys(null, true);
      } else {
        // 赶路顺手秒收：武器冷却就绪且脚边挥砍圈内正好路过脆皮 crate / 椰枣时，边走边挥一刀零绕路白嫖
        const driveBy =
          (g.hero?.atkT || 0) <= 0.02
            ? P.findDriveByNode({
                hero: g.hero,
                nodes: g.nodes || [],
                targetNodeId: gatherNode.id,
                reach,
                food: heroFood,
                blacklist: runtime.nodeBlacklist,
                nowMs: now
              })
            : null;
        const swingOnApproach = dNode < reach * 0.95 && (g.hero?.atkT || 0) <= 0.02;
        const mv = moveTowardsPoint(g, gatherNode, {
          attack: Boolean(driveBy || swingOnApproach),
          allowObstacleSteer: true,
          unclearedPosts,
          ignoreNodeId: gatherNode.id
        });
        // A* 判定目标完全不可达（被树石+据点彻底围死）：立即拉黑 25s 秒换下一个可达点，绝不撞墙 6.5 秒！
        if (mv && mv.reachable === false) {
          runtime.nodeBlacklist[gatherNode.id] = now + 25000;
          runtime.lockedNodeId = null;
          runtime.choppingNodeId = null;
          clearNavCache();
          addLog(`A* 跳过不可达目标 ${gatherNode.kind} #${gatherNode.id}`);
          return;
        }
        runtime.actionText = driveBy
          ? `顺手收 ${driveBy.kind} -> 前往 ${gatherNode.kind} (${dNode.toFixed(0)}m)`
          : `前往 ${gatherNode.kind} #${gatherNode.id} (${dNode.toFixed(1)}m)`;
        // 挡路的是小木箱/椰枣/树/石且正对贴脸时（>= 0.45s 零推进或挡路脆皮 crate/palm），直接顺手敲碎清障
        if (mv?.blockingNode) {
          const bDist = P.dist2D(g.hero.x, g.hero.z, mv.blockingNode.x, mv.blockingNode.z) - (mv.blockingNode.r || 0.8);
          const fragileBlocker = mv.blockingNode.kind === 'crate' || mv.blockingNode.kind === 'palm';
          if (bDist < reach * 0.88 && (fragileBlocker || (runtime.stallState?.zeroProgressMs || 0) >= 450)) {
            runtime.actionText = `顺手清除挡路 ${mv.blockingNode.kind} #${mv.blockingNode.id}`;
            applyVectorToKeys(null, true);
          }
        }
      }
    }

    // ---------------- 6. 零换行·可拖拽·暗金仪表盘 (Shadow DOM) ----------------
    document.getElementById('sc-autopilot-root')?.remove();
    const host = document.createElement('div');
    host.id = 'sc-autopilot-root';
    host.style.cssText = 'position:fixed;right:12px;top:64px;z-index:2147483645;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });

    function applyHostPosition() {
      const vw = Math.max(360, window.innerWidth || 1280);
      const vh = Math.max(360, window.innerHeight || 720);
      const r = Math.max(6, Math.min(vw - 80, Number(runtime.config.ui?.posRight ?? 12)));
      const t = Math.max(6, Math.min(vh - 60, Number(runtime.config.ui?.posTop ?? 64)));
      host.style.right = `${r}px`;
      host.style.top = `${t}px`;
    }
    applyHostPosition();

    function ensureMounted() {
      if (host.isConnected) return true;
      const rootEl = document.body || document.documentElement;
      if (rootEl) {
        rootEl.appendChild(host);
        return true;
      }
      return false;
    }

    if (!ensureMounted()) {
      document.addEventListener('DOMContentLoaded', () => ensureMounted(), { once: true });
    }

    const style = document.createElement('style');
    style.textContent = `
      *{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif}
      .wrap{pointer-events:auto;color:#f8fafc;font-size:13px;line-height:1.45;user-select:none;-webkit-font-smoothing:antialiased}
      .mono{font-family:ui-monospace,"SF Mono",Menlo,monospace;font-variant-numeric:tabular-nums}
      .pill-btn{display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:rgba(13,16,24,.92);backdrop-filter:blur(16px);border:1px solid rgba(245,196,81,.6);color:#fef08a;font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:0 10px 28px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.12);white-space:nowrap;transition:transform .12s,border-color .15s}
      .pill-btn:hover{border-color:#ffd978;transform:translateY(-1px)}
      .panel{width:380px;max-height:88vh;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(16,20,30,.95),rgba(11,14,22,.97));backdrop-filter:blur(22px) saturate(140%);border:1px solid rgba(255,255,255,.13);border-radius:18px;box-shadow:0 24px 56px rgba(0,0,0,.72),0 0 0 1px rgba(245,196,81,.15),inset 0 1px 0 rgba(255,255,255,.13);overflow:hidden}
      .hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:10px 12px;background:linear-gradient(135deg,rgba(245,196,81,.16),rgba(16,20,30,.5) 65%);border-bottom:1px solid rgba(255,255,255,.08);cursor:grab}
      .hdr:active{cursor:grabbing}
      .hdr-t{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;white-space:nowrap;font-weight:800;color:#fef3c7;font-size:13.5px}
      .crown{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,#f5c451,#d97706);color:#0f172a;font-size:12px;box-shadow:0 2px 10px rgba(245,196,81,.38);flex-shrink:0}
      .ver-pill{font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:99px;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.14);color:#cbd5e1;white-space:nowrap;flex-shrink:0}
      .upd-bar{display:none;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;background:linear-gradient(90deg,rgba(52,211,153,.18),rgba(245,196,81,.16));border-bottom:1px solid rgba(52,211,153,.3);font-size:12.5px;color:#a7f3d0}
      .upd-bar.show{display:flex}
      .upd-txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font-weight:600}
      .upd-txt:hover{text-decoration:underline;color:#fff}
      .st-tag{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,.09);color:#e2e8f0;white-space:nowrap;flex-shrink:0}
      .st-tag::before{content:"";width:7px;height:7px;border-radius:50%;background:#94a3b8;flex-shrink:0}
      .st-tag.on{background:rgba(52,211,153,.16);color:#6ee7b7;border:1px solid rgba(52,211,153,.36)}
      .st-tag.on::before{background:#34d399;box-shadow:0 0 8px #34d399}
      .st-tag.warn{background:rgba(251,113,133,.16);color:#fda4af;border:1px solid rgba(251,113,133,.38)}
      .st-tag.warn::before{background:#fb7185}
      .btns{display:flex;align-items:center;gap:6px;flex-shrink:0}
      .b{display:inline-flex;align-items:center;justify-content:center;gap:4px;background:rgba(245,196,81,.18);border:1px solid rgba(245,196,81,.45);color:#fef08a;border-radius:9px;padding:6px 11px;font-size:12.5px;cursor:pointer;font-weight:700;white-space:nowrap;flex-shrink:0;transition:all .15s}
      .b:hover{background:rgba(245,196,81,.3);border-color:#ffd978;color:#fff}
      .b:active{transform:scale(.97)}
      .b.primary{background:linear-gradient(135deg,#34d399,#059669);border-color:rgba(110,231,183,.55);color:#022c22;font-weight:800;box-shadow:0 3px 12px rgba(52,211,153,.28)}
      .b.primary:hover{filter:brightness(1.08);color:#022c22}
      .b.running{background:rgba(251,113,133,.16);border-color:rgba(251,113,133,.4);color:#fda4af}
      .b.running:hover{background:rgba(251,113,133,.28);border-color:#fb7185;color:#fff}
      .b.sec{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.14);color:#e2e8f0}
      .b.sec:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.26);color:#fff}
      .b.active{background:linear-gradient(135deg,rgba(245,196,81,.34),rgba(217,119,6,.28));border-color:rgba(253,224,71,.7);color:#fef3c7}
      .b.icon{padding:6px 9px;min-width:30px}
      .body{padding:12px;overflow-y:auto;max-height:calc(88vh - 54px);display:flex;flex-direction:column;gap:10px}
      .body::-webkit-scrollbar,.adv-scroll::-webkit-scrollbar,.logs::-webkit-scrollbar{width:5px}
      .body::-webkit-scrollbar-thumb,.adv-scroll::-webkit-scrollbar-thumb,.logs::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:99px}
      .card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:11px 12px}
      /* Segmented 2-mode hero switcher */
      .mode-card{padding:9px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09);border-radius:14px}
      .presets{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:4px;background:rgba(0,0,0,.42);border-radius:11px;border:1px solid rgba(255,255,255,.07)}
      .mode-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:9px 8px;border-radius:9px;border:1px solid transparent;background:transparent;color:#94a3b8;cursor:pointer;transition:all .18s}
      .mode-btn:hover{color:#f1f5f9;background:rgba(255,255,255,.05)}
      .mode-btn .m-t{font-size:14.5px;font-weight:800;letter-spacing:.2px}
      .mode-btn .m-s{font-size:11.5px;opacity:.85;font-weight:500}
      .mode-btn.on-smart{background:linear-gradient(135deg,rgba(245,196,81,.3),rgba(234,88,12,.22));border-color:rgba(251,191,36,.65);color:#fef3c7;box-shadow:0 4px 16px rgba(245,158,11,.22),inset 0 1px 0 rgba(255,255,255,.16)}
      .mode-btn.on-gold{background:linear-gradient(135deg,rgba(52,211,153,.28),rgba(14,165,233,.2));border-color:rgba(52,211,153,.65);color:#d1fae5;box-shadow:0 4px 16px rgba(52,211,153,.2),inset 0 1px 0 rgba(255,255,255,.16)}
      .rec-box{margin-top:8px;padding:7px 10px;border-radius:9px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);font-size:12.5px;line-height:1.45}
      .rec-reason{color:#cbd5e1;font-size:12px;margin-top:3px}
      /* Hero telemetry */
      .row-sb{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .hero-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:9px;border-bottom:1px solid rgba(255,255,255,.08)}
      .hero-lv{font-size:16px;font-weight:800;color:#fef3c7;letter-spacing:-.2px}
      .map-chip{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;color:#fde68a;background:rgba(245,196,81,.15);border:1px solid rgba(245,196,81,.32);padding:2px 8px;border-radius:7px;white-space:nowrap}
      .stage-badge{font-size:11.5px;padding:2px 8px;border-radius:99px;white-space:nowrap;flex-shrink:0;font-weight:700}
      .stage-badge.ok{background:rgba(52,211,153,.16);color:#6ee7b7;border:1px solid rgba(52,211,153,.36)}
      .stage-badge.warn{background:rgba(251,191,36,.16);color:#fcd34d;border:1px solid rgba(251,191,36,.36)}
      .pwr-tag{color:#fde68a;font-weight:800;font-size:13px;white-space:nowrap;flex-shrink:0}
      .bars-2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:9px}
      .bar-lbl{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#cbd5e1;margin-bottom:4px}
      .bar-lbl b{color:#fff;font-weight:700}
      .bar{height:7px;background:rgba(255,255,255,.1);border-radius:99px;overflow:hidden}
      .bar>i{display:block;height:100%;border-radius:99px;transition:width .25s ease}
      .hp-i{background:linear-gradient(90deg,#10b981,#34d399)}
      .hp-i.low{background:linear-gradient(90deg,#e11d48,#fb7185)}
      .wall-i{background:linear-gradient(90deg,#d97706,#fbbf24)}
      .wall-i.low{background:linear-gradient(90deg,#ea580c,#fb7185)}
      .chips{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:10px}
      .chip{display:flex;align-items:center;justify-content:space-between;gap:5px;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:7px 10px;font-size:12.5px;color:#cbd5e1;white-space:nowrap;transition:all .15s}
      .chip.click{cursor:pointer;border-color:rgba(245,196,81,.28)}
      .chip.click:hover{background:rgba(245,196,81,.15);border-color:rgba(245,196,81,.55);color:#fef3c7}
      .chip b{color:#fff;font-weight:700;font-size:12.5px}
      .chip b.ok{color:#6ee7b7}
      .chip b.warn{color:#fda4af}
      .act-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding:8px 10px;background:rgba(0,0,0,.38);border:1px solid rgba(255,255,255,.09);border-radius:10px;font-size:12.5px;color:#f1f5f9}
      .act-txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
      .kbd{display:inline-block;padding:1.5px 6px;border-radius:5px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);color:#fef08a;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;white-space:nowrap;flex-shrink:0}
      .sub-line{font-size:12px;color:#cbd5e1;margin-top:8px;display:flex;justify-content:space-between;gap:6px;align-items:center}
      .sub-line .ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .route-hint{font-size:12px;color:#cbd5e1;margin-top:5px;line-height:1.4}
      .route-hint.warn{color:#fda4af}
      /* Utility bar */
      .util-bar{display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px}
      .util-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:7px 9px;border-radius:10px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.1);color:#e2e8f0;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .15s}
      .util-btn:hover{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.24);color:#fff}
      .util-btn.on{background:rgba(245,196,81,.18);border-color:rgba(245,196,81,.5);color:#fef08a}
      /* Advanced drawer (2 clean tabs) */
      .chd{display:flex;justify-content:space-between;align-items:center;font-weight:700;color:#f1f5f9;margin-bottom:8px;font-size:13px;white-space:nowrap}
      .tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;background:rgba(0,0,0,.38);border-radius:10px;margin-bottom:10px;border:1px solid rgba(255,255,255,.07)}
      .tab{background:transparent;border:none;color:#94a3b8;border-radius:7px;padding:6px 4px;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap;transition:all .15s}
      .tab:hover{color:#f1f5f9}
      .tab.on{background:rgba(245,196,81,.24);color:#fef3c7;box-shadow:0 1px 6px rgba(0,0,0,.38)}
      .adv-scroll{max-height:300px;overflow-y:auto;padding-right:2px}
      .mk-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:9px}
      .mk-kpi{background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:7px 9px}
      .mk-kpi .k-l{font-size:11.5px;color:#94a3b8}
      .mk-kpi .k-v{font-size:13.5px;font-weight:800;color:#fff;margin-top:2px}
      .mk-btns{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:9px}
      .mk-btns .b{padding:6px 4px;font-size:12px}
      .mk-cards{margin-top:8px;border-top:1px dashed rgba(255,255,255,.12);padding-top:7px;display:flex;flex-direction:column;gap:5px}
      .mk-crow{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;background:rgba(255,255,255,.04);padding:5px 8px;border-radius:7px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}
      /* iOS-style switch for checkboxes */
      .chk{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:#e2e8f0;padding:5px 0;cursor:pointer}
      .chk:hover{color:#fff}
      .chk input[type="checkbox"]{appearance:none;-webkit-appearance:none;width:34px;height:20px;border-radius:99px;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.16);position:relative;cursor:pointer;flex-shrink:0;transition:all .18s;margin:0}
      .chk input[type="checkbox"]::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#e2e8f0;transition:transform .18s;box-shadow:0 1px 3px rgba(0,0,0,.4)}
      .chk input[type="checkbox"]:checked{background:linear-gradient(135deg,#f5c451,#d97706);border-color:rgba(253,224,71,.65)}
      .chk input[type="checkbox"]:checked::after{transform:translateX(14px);background:#fff}
      .fld{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;color:#cbd5e1;margin-top:7px;gap:8px}
      .fld input,.fld select{width:148px;background:rgba(0,0,0,.48);border:1px solid rgba(255,255,255,.16);border-radius:7px;color:#fff;padding:5px 8px;font-size:12.5px;outline:none;transition:border-color .15s}
      .fld input:focus,.fld select:focus{border-color:#f5c451}
      details.sub-fold{margin-top:9px;border-top:1px solid rgba(255,255,255,.09);padding-top:8px}
      details.sub-fold summary{cursor:pointer;font-size:12.5px;font-weight:700;color:#cbd5e1;list-style:none;display:flex;align-items:center;justify-content:space-between}
      details.sub-fold summary:hover{color:#fde68a}
      details.sub-fold summary::after{content:"▾";font-size:13px;transition:transform .15s}
      details.sub-fold[open] summary::after{transform:rotate(180deg)}
      .logs{max-height:112px;overflow-y:auto;font-family:ui-monospace,"SF Mono",monospace;font-size:11.5px;color:#cbd5e1;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:7px 9px;line-height:1.52}
      .log-ok{color:#6ee7b7}
      .log-gold{color:#fde68a}
      .log-warn{color:#fda4af}
      .muted{color:#94a3b8;font-size:12px}
    `;
    shadow.appendChild(style);
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    shadow.appendChild(wrap);

    // 仅在输入控件内打字时阻止按键传给游戏，绝不吞掉用户的正常 WASD / Space！
    for (const evName of ['keydown', 'keyup', 'keypress']) {
      wrap.addEventListener(evName, (e) => {
        const path0 = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
        if (path0 && ['INPUT', 'SELECT', 'TEXTAREA'].includes(path0.tagName)) {
          e.stopPropagation();
        }
      });
    }

    function attachDrag(hdrEl) {
      if (!hdrEl) return;
      hdrEl.addEventListener('pointerdown', (e) => {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        const startRight = parseFloat(host.style.right) || 12;
        const startTop = parseFloat(host.style.top) || 64;

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const vw = Math.max(360, window.innerWidth || 1280);
          const vh = Math.max(360, window.innerHeight || 720);
          const nextRight = Math.max(6, Math.min(vw - 80, startRight - dx));
          const nextTop = Math.max(6, Math.min(vh - 60, startTop + dy));
          host.style.right = `${Math.round(nextRight)}px`;
          host.style.top = `${Math.round(nextTop)}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          runtime.config.ui.posRight = parseFloat(host.style.right) || 12;
          runtime.config.ui.posTop = parseFloat(host.style.top) || 64;
          persistConfig();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    function renderShell() {
      ensureMounted();
      applyHostPosition();
      wrap.innerHTML = '';
      if (runtime.config.ui.collapsed) {
        const p = document.createElement('div');
        p.className = 'pill-btn';
        p.innerHTML = `<span>♛ 烈日王城</span><span class="ver-pill">v${EXT_VERSION}</span><span class="st-tag ${runtime.config.enabled ? 'on' : ''}">${runtime.config.enabled ? '运行中' : '已暂停'}</span>`;
        p.onclick = () => {
          runtime.config.ui.collapsed = false;
          persistConfig();
          renderShell();
        };
        wrap.appendChild(p);
        return;
      }

      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.innerHTML = `
        <div class="hdr" id="sc-drag-hdr" title="按住顶栏可拖动面板位置">
          <div class="hdr-t">
            <span class="crown">♛</span>
            <span>烈日王城</span>
            <span class="ver-pill mono">v${EXT_VERSION}</span>
            <span class="st-tag" id="sc-st">就绪</span>
          </div>
          <div class="btns">
            <button class="b ${runtime.config.enabled ? 'running' : 'primary'}" id="sc-toggle" title="快捷键 F8 / Alt+P">${runtime.config.enabled ? '⏸ 暂停' : '▶ 启动'}</button>
            <button class="b sec icon" id="sc-home" title="一键回营">🏠</button>
            <button class="b sec icon" id="sc-min" title="收起面板">—</button>
          </div>
        </div>
        <div class="upd-bar" id="sc-upd-bar"></div>
        <div class="body" id="sc-body"></div>
      `;
      wrap.appendChild(panel);
      attachDrag(panel.querySelector('#sc-drag-hdr'));

      panel.querySelector('#sc-toggle').onclick = (e) => {
        e.currentTarget.blur();
        toggleEnabled('面板');
      };
      panel.querySelector('#sc-home').onclick = (e) => {
        e.currentTarget.blur();
        runtime.forceReturnCamp = true;
        runtime.config.enabled = true;
        persistConfig();
        addLog('触发一键回营');
        renderPanel();
      };
      panel.querySelector('#sc-min').onclick = (e) => {
        e.currentTarget.blur();
        runtime.config.ui.collapsed = true;
        persistConfig();
        renderShell();
      };

      buildControlsOnce(panel.querySelector('#sc-body'));
      renderUpdateBanner();
      renderTelemetry();
    }

    function renderUpdateBanner() {
      const bar = shadow.querySelector('#sc-upd-bar');
      if (!bar) return;
      const u = runtime.updateInfo;
      if (!u || !u.hasUpdate || runtime.updateDismissedVer === u.remoteVersion) {
        bar.className = 'upd-bar';
        bar.innerHTML = '';
        return;
      }
      const notesEsc = String(u.notes || '点击后自动下载新版并刷新页面生效').replace(/"/g, '&quot;');
      bar.className = 'upd-bar show';
      bar.innerHTML = `
        <span class="upd-txt" id="sc-upd-go" title="${notesEsc}">🆕 发现新版 v${String(u.remoteVersion).replace(/</g, '&lt;')} · 点此更新</span>
        <button class="b sec icon" id="sc-upd-x" title="暂不提示">×</button>
      `;
      bar.querySelector('#sc-upd-go').onclick = (e) => {
        e.currentTarget.blur();
        addLog('正在下载新版并更新…');
        try {
          window.postMessage({ source: BRIDGE_RES, type: 'CHECK_UPDATE', manual: true }, window.location.origin);
        } catch {}
      };
      bar.querySelector('#sc-upd-x').onclick = (e) => {
        e.currentTarget.blur();
        runtime.updateDismissedVer = u.remoteVersion;
        renderUpdateBanner();
      };
    }

    function chOptionsHtml(selected) {
      return F.CHAPTERS.map((c) => `<option value="${c.idx}" ${Number(selected) === c.idx ? 'selected' : ''}>${c.zh} (Lv.${c.unlock})</option>`).join('');
    }

    function renderAdvTabBody(tab, c) {
      if (tab !== 'market') {
        return `
          <div class="grid">
            <label class="chk"><span>自动清据点</span><input type="checkbox" data-p="gather.autoClearPosts" ${c.gather.autoClearPosts ? 'checked' : ''}></label>
            <label class="chk"><span>自动升级（仅绑定钻）</span><input type="checkbox" data-p="autoUpgradeBoundOnly" ${c.autoUpgradeBoundOnly !== false ? 'checked' : ''}></label>
            <label class="chk"><span>自动升级（全量）</span><input type="checkbox" data-p="autoUpgrade" ${c.autoUpgrade === true ? 'checked' : ''}></label>
            <label class="chk"><span>双图无缝切</span><input type="checkbox" data-p="chapterSwitch.seamlessMode" ${c.chapterSwitch.seamlessMode ? 'checked' : ''}></label>
            <label class="chk"><span>自动修墙</span><input type="checkbox" data-p="wall.autoRepair" ${c.wall.autoRepair ? 'checked' : ''}></label>
            <label class="chk"><span>每日跑商队</span><input type="checkbox" data-p="caravan.enabled" ${c.caravan.enabled ? 'checked' : ''}></label>
            <label class="chk"><span>占极品绿洲</span><input type="checkbox" data-p="world.autoGemOasis" ${c.world.autoGemOasis !== false ? 'checked' : ''}></label>
            <label class="chk"><span>打世界首领</span><input type="checkbox" data-p="world.autoWorldBoss" ${c.world.autoWorldBoss === true ? 'checked' : ''}></label>
            <label class="chk"><span>打金补大怪</span><input type="checkbox" data-p="world.bossHuntInGoldfarm" ${c.world.bossHuntInGoldfarm !== false ? 'checked' : ''}></label>
            <label class="chk"><span>防封抖动</span><input type="checkbox" data-p="antiBan.enabled" ${c.antiBan?.enabled !== false ? 'checked' : ''}></label>
            <label class="chk"><span>错峰休息</span><input type="checkbox" data-p="antiBan.restEnabled" ${c.antiBan?.restEnabled !== false ? 'checked' : ''}></label>
            <label class="chk"><span>参数差异化</span><input type="checkbox" data-p="antiBan.paramJitter" ${c.antiBan?.paramJitter !== false ? 'checked' : ''}></label>
          </div>
          <label class="fld"><span>休息间隔(分)</span><input type="number" min="30" max="720" data-p="antiBan.restEveryMin" value="${c.antiBan?.restEveryMin ?? 180}"></label>
          <label class="fld"><span>休息时长(分)</span><input type="number" min="1" max="60" data-p="antiBan.restMin" value="${c.antiBan?.restMin ?? 8}"></label>
          <label class="fld"><span>保留战斗兵</span><input type="number" min="4" max="10" data-p="world.bossHuntCombatReserve" value="${c.world.bossHuntCombatReserve ?? 6}"></label>
          <label class="fld"><span>大地图大怪</span>
            <select data-p="world.bossMode">
              <option value="off" ${c.world.bossMode === 'off' ? 'selected' : ''}>关闭</option>
              <option value="quest" ${c.world.bossMode === 'quest' ? 'selected' : ''}>仅卡主线时</option>
              <option value="always" ${c.world.bossMode === 'always' ? 'selected' : ''}>常驻挑战</option>
              <option value="hunt" ${c.world.bossMode === 'hunt' ? 'selected' : ''}>全图抢高阶大怪 (刷钻流)</option>
            </select>
          </label>
          <details class="sub-fold">
            <summary>📊 集群监控看板上报</summary>
            <label class="fld"><span>上报地址</span><input type="text" style="width:175px;" placeholder="http://192.168.x.x:18888/api/report" data-p="ui.monitorUrl" value="${(c.ui?.monitorUrl || '').replace(/"/g, '&quot;')}"></label>
            <label class="fld"><span>看板昵称</span><input type="text" style="width:110px;" placeholder="Pe" data-p="ui.monitorLabel" value="${(c.ui?.monitorLabel || '').replace(/"/g, '&quot;')}"></label>
          </details>
        `;
      }
      if (tab === 'market') {
        const m = c.market || DEFAULT_CONFIG.market;
        const g = refs.game;
        const gems = P.computeTradableGems(g?.inv?.gem || 0, g?.gemBound || 0);
        const snap = runtime.marketSnapshot;
        const ob = snap?.orderBook;
        const tok = m.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4：面板显示币种跟随 sellToken
        const lowestUnitTxt = ob?.gemLowestUnit ? `${P.formatUnitPrice(ob.gemLowestUnit)} ${tok}/钻` : '未读取(点刷新)';
        const balBem = snap ? P.formatMarketPrice('BEM', snap.balance?.BEM || 0) : '--';
        const balUsdt = snap ? P.formatMarketPrice('USDT', snap.balance?.USDT || 0) : '--';
        const listCnt = snap ? `${snap.listings.length}/${m.maxListings}` : '--';
        const overflowRelics = F.RELICS.filter((r) => (g?.relics?.[r.key] || 0) >= 5).length;
        const sellCards = g
          ? P.evaluateSellableCards({
              cards: g.cards || [],
              squad: g.squad || [],
              awayCardIds: snap?.awayCardIds || [],
              marketRef: ob,
              token: tok
            })
          : [];
        const washHint =
          gems.bound >= 850
            ? `<div class="route-hint" style="color:#7cf2a6;">💡 绑定钻已满 ${gems.bound}（≥850）：可去军营 20 连抽洗成可卖极品卡！</div>`
            : '';
        const lvNow = g?.shelter?.lv || 0;
        const sellLvWarn =
          g && lvNow < F.MARKET_CFG.MIN_SELL_HOME_LV
            ? `<div class="route-hint warn">🔒 交易市场需老家 Lv.${F.MARKET_CFG.MIN_SELL_HOME_LV} 才能挂卖单（当前 Lv.${lvNow}，还差 ${F.MARKET_CFG.MIN_SELL_HOME_LV - lvNow} 级，先用「🚀 智能冲级」升满 18 级！）</div>`
            : '';
        const refWarn = !refs.market
          ? `<div class="route-hint warn">⚠ 当前为免刷新热更新态，自动挂单需刷新 1 次游戏页激活市场模块</div>`
          : '';
        const overFloorWarn =
          ob?.gemLowestUnit && Number(m.floorUnitPrice) > ob.gemLowestUnit * 1.15
            ? `<div class="route-hint warn">⚠ 保底价(${m.floorUnitPrice})高于全服市价(${P.formatUnitPrice(ob.gemLowestUnit)})，难成交！点下方「按市价填参」一键校准</div>`
            : '';
        const cardsHtml = sellCards.length
          ? `<div class="mk-cards"><div class="muted">闲置可卖极品卡 (${sellCards.length} 张 · 排除主力与VIP卡)：</div>${sellCards
              .slice(0, 4)
              .map(
                (card) => `
              <div class="mk-crow">
                <span>${card.zh} ${'★'.repeat(card.star)}</span>
                <span class="mono muted">${card.marketRefDec ? `市价 ${card.marketRefDec.toFixed(2)} ${tok}` : '无参考单'}</span>
                <button class="b sec" data-sell-card="${card.id}" ${card.marketRefDec ? '' : 'disabled'}>市价挂</button>
              </div>`
              )
              .join('')}</div>`
          : '';

        const psNow = runtime.profitStats || { startAt: Date.now(), farmedTradable: 0 };
        const elapsedHr = Math.max(1 / 60, (Date.now() - (psNow.startAt || Date.now())) / 3600000);
        const gemsPerHr = Math.round((psNow.farmedTradable || 0) / elapsedHr);
        const soldBemDec = snap ? P.rawToDecimalPrice('BEM', snap.soldBemRaw || 0) : 0;
        const soldUsdtDec = snap ? P.rawToDecimalPrice('USDT', snap.soldUsdtRaw || 0) : 0;
        const soldUsdEst = soldUsdtDec + soldBemDec * (ob?.bemUsd || 7);
        const soldSummary = snap
          ? `${soldBemDec.toFixed(2)} BEM + ${soldUsdtDec.toFixed(2)} USDT (≈$${soldUsdEst.toFixed(2)})`
          : '刷新行情查看';

        return `
          <div class="mk-grid mono" id="sc-mk-stat">
            <div class="mk-kpi">
              <div class="k-l">💎 可交易 / 绑定</div>
              <div class="k-v" id="sc-mk-gems"><span style="color:#6ee7b7">${gems.tradable}</span> <span class="muted">/ 绑${gems.bound}</span></div>
            </div>
            <div class="mk-kpi">
              <div class="k-l">📈 本局实刷 / 钻速</div>
              <div class="k-v" id="sc-mk-farmed" style="color:#fde68a">+${psNow.farmedTradable || 0} <span class="muted">(${gemsPerHr}/时)</span></div>
            </div>
            <div class="mk-kpi">
              <div class="k-l">📊 全服最低 · 在售 ${listCnt}</div>
              <div class="k-v" style="color:#38bdf8">${ob?.gemLowestUnit ? P.formatUnitPrice(ob.gemLowestUnit) : '待刷新'} <span class="muted">${tok}</span></div>
            </div>
            <div class="mk-kpi">
              <div class="k-l">👛 余额 · <span id="sc-mk-relics">满圣物 ${overflowRelics}</span></div>
              <div class="k-v">${balUsdt} <span class="muted">U · 成交$${soldUsdEst.toFixed(2)}</span></div>
            </div>
          </div>
          ${sellLvWarn}${washHint}${overFloorWarn}${refWarn}
          <div class="mk-btns">
            <button class="b sec" id="sc-mk-refresh">🔄 刷新</button>
            <button class="b active" id="sc-mk-autofill" title="按当前全服最低市价自动填入保底价与每单钻数">✨ 市价</button>
            <input type="number" id="sc-mk-manual-qty" value="2000" min="1" step="1" title="手动挂钻数量（颗）" style="width:78px;">
            <button class="b" id="sc-mk-manual-gem" title="按挂单币种的深度参考价手动挂钻（低于参考价80%会确认），数量自填">💎 手动挂钻</button>
            <button class="b sec" id="sc-mk-sell-relic">🏺 圣物</button>
          </div>
          <div class="grid">
            <label class="chk"><span>全动态调参</span><input type="checkbox" data-p="market.dynamicAuto" ${m.dynamicAuto ? 'checked' : ''}></label>
            <label class="chk"><span>自动卖钻</span><input type="checkbox" data-p="market.autoSellGem" ${m.autoSellGem ? 'checked' : ''}></label>
            <label class="chk"><span>保护可交易钻</span><input type="checkbox" data-p="market.protectTradableGems" ${m.protectTradableGems ? 'checked' : ''}></label>
            <label class="chk"><span>自动卖圣物</span><input type="checkbox" data-p="market.autoSellRelic" ${m.autoSellRelic ? 'checked' : ''}></label>
            <label class="chk"><span>自动清理过期圣物单</span><input type="checkbox" data-p="market.autoCleanRelicListings" ${m.autoCleanRelicListings !== false ? 'checked' : ''}></label>
            <label class="chk"><span>卖给求购单(实验)</span><input type="checkbox" data-p="market.autoSellToBids" ${m.autoSellToBids === true ? 'checked' : ''}></label>
          </div>
          <label class="fld"><span>挂单币种（钻/圣物/卡）</span>
            <select data-p="market.sellToken" title="自动挂单、手动挂钻与改价的结算币种；切换后新单按该币种盘口贴地板定价，旧币种挂单不改价">
              <option value="USDT" ${tok === 'USDT' ? 'selected' : ''}>USDT（默认）</option>
              <option value="BEM" ${tok === 'BEM' ? 'selected' : ''}>BEM</option>
            </select>
          </label>
          ${cardsHtml}
          <details class="sub-fold">
            <summary>⚙ 价格与数量微调</summary>
            <label class="fld"><span>每钻保底价 (${tok})</span><input type="number" step="0.0001" min="0.00001" data-p="market.floorUnitPrice" value="${m.floorUnitPrice}"></label>
            <label class="fld"><span>压低(%) · 0=平价</span><input type="number" step="0.5" min="0" max="20" data-p="market.undercutPct" value="${m.undercutPct}"></label>
            <label class="fld"><span>每单挂卖钻数 (1500~2000)</span><input type="number" min="1500" max="2000" data-p="market.batchQty" value="${m.batchQty}"></label>
            <label class="fld"><span>留底不卖钻数</span><input type="number" min="0" max="100000" data-p="market.reserveGems" value="${m.reserveGems}"></label>
          </details>
        `;
      }
      return '';
    }

    function buildControlsOnce(body) {
      const c = runtime.config;
      const adv = Boolean(c.ui.showAdvanced);
      const tab = c.ui.advTab === 'market' ? 'market' : 'common';
      const logsCollapsed = Boolean(c.ui.logsCollapsed);

      const lp = c.ui.lowPower || 'off';
      const lpLabel = lp === 'zero' ? '🌑 0fps' : lp === 'ultra' ? '⚡ 3fps' : lp === 'eco' ? '⚡ 12fps' : '🖼 原画';

      body.innerHTML = `
        <div class="mode-card">
          <div class="presets">
            <button class="mode-btn ${c.presetMode === 'fusion' ? 'on-gold' : ''}" data-preset="fusion" title="融合模式（推荐）：低图双图刷钻+绑定钻升级并行+大怪 hunt，材料缺口临时切高图">
              <span class="m-t">⚡ 融合刷钻</span>
              <span class="m-s">刷钻 · 边升边卖</span>
            </button>
            <button class="mode-btn ${c.presetMode === 'smart' ? 'on-smart' : ''}" data-preset="smart" title="全力冲级：不锁老家和武器，全速推主线开高阶新图，动态留底后溢余钻可自动卖 USDT（可在市场页随时关闭）">
              <span class="m-t">🚀 全力升级</span>
              <span class="m-s">冲级 · 推主线开图</span>
            </button>
            <button class="mode-btn ${c.presetMode === 'goldfarm' ? 'on-gold' : ''}" data-preset="goldfarm" title="全自动打金：Lv.0-17 护钻速冲，达 Lv.18 自动锁级刷钻并挂单变现 USDT">
              <span class="m-t">💰 自动打金</span>
              <span class="m-s">Lv.18 · 卖 USDT</span>
            </button>
          </div>
          <div class="rec-box" id="sc-rec-box">正在同步当前模式策略…</div>
        </div>

        <div class="card" id="sc-telem"></div>

        <div class="util-bar">
          <button class="util-btn ${lp !== 'off' ? 'on' : ''}" id="sc-lowpower-btn" title="切换渲染省电档位（不影响挂机逻辑）">${lpLabel}</button>
          <button class="util-btn ${adv ? 'on' : ''}" id="sc-adv-btn">${adv ? '⚙ 设置 ▲' : '⚙ 设置 ▼'}</button>
          <button class="util-btn ${!logsCollapsed ? 'on' : ''}" id="sc-log-toggle">${logsCollapsed ? '📜 日志' : '📜 收起'}</button>
          <button class="util-btn" id="sc-check-upd" title="在线检查 GitHub 最新版本">🔄</button>
        </div>

        <div class="card" id="sc-adv-box" style="display:${adv ? 'block' : 'none'};">
          <div class="tabs">
            <button class="tab ${tab !== 'market' ? 'on' : ''}" data-tab="common">⚙ 常用</button>
            <button class="tab ${tab === 'market' ? 'on' : ''}" data-tab="market">💰 市场</button>
          </div>
          <div class="adv-scroll" id="sc-adv-content">${renderAdvTabBody(tab, c)}</div>
        </div>

        <div class="card" id="sc-log-card" style="display:${logsCollapsed ? 'none' : 'block'};">
          <div class="chd">
            <span>📜 实时操作日志</span>
            <button class="b sec" id="sc-log-clear" style="padding:3px 9px;font-size:11.5px;">清空</button>
          </div>
          <div class="logs" id="sc-logs">等待进入游戏世界…</div>
        </div>
      `;

      body.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.onclick = (e) => {
          e.currentTarget.blur();
          applyPresetToConfig(runtime.config, btn.dataset.preset);
          persistConfig();
          addLog(`切换模式：${btn.textContent.trim()}`);
          renderShell();
        };
      });

      const recBoxEl = body.querySelector('#sc-rec-box');
      if (recBoxEl) {
        recBoxEl.onclick = (e) => {
          const applyBtn = e.target?.closest?.('[data-apply-rec]');
          if (applyBtn) {
            applyBtn.blur?.();
            const targetPreset = applyBtn.dataset.applyRec;
            if (targetPreset) {
              applyPresetToConfig(runtime.config, targetPreset);
              persistConfig();
              addLog(`一键采纳推荐模式：${targetPreset === 'goldfarm' ? '💰 赚钱打金' : '🚀 智能冲级'}`);
              renderShell();
            }
            return;
          }
          const mkBtn = e.target?.closest?.('[data-open-market]');
          if (mkBtn) {
            mkBtn.blur?.();
            runtime.config.ui.showAdvanced = true;
            runtime.config.ui.advTab = 'market';
            persistConfig();
            renderShell();
            refreshMarketSnapshot(false).then(() => renderShell());
          }
        };
      }

      body.querySelector('#sc-lowpower-btn').onclick = (e) => {
        e.currentTarget.blur();
        const cur = runtime.config.ui.lowPower || 'off';
        // 手动点击仅在「原画 → 12fps 省电 → 3fps 极省 → 原画」间循环，不进入后台单池专用的 0fps 无绘黑屏模式
        const next = cur === 'off' ? 'eco' : cur === 'eco' ? 'ultra' : 'off';
        runtime.config.ui.lowPower = next;
        persistConfig();
        applyLowPowerMode();
        const txt =
          next === 'ultra'
            ? '极省挂机 (3fps·0.45x·关阴影泛光)'
            : next === 'eco'
            ? '省电模式 (12fps·0.6x·关阴影泛光)'
            : '恢复原画质';
        addLog(`渲染模式切换：${txt}`);
        renderShell();
      };

      body.querySelector('#sc-check-upd').onclick = (e) => {
        e.currentTarget.blur();
        addLog('正在检查更新（有新版将自动下载并刷新生效）…');
        try {
          window.postMessage({ source: BRIDGE_RES, type: 'CHECK_UPDATE', manual: true }, window.location.origin);
        } catch {}
      };

      body.querySelector('#sc-adv-btn').onclick = (e) => {
        e.currentTarget.blur();
        runtime.config.ui.showAdvanced = !runtime.config.ui.showAdvanced;
        persistConfig();
        renderShell();
      };

      body.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.onclick = (e) => {
          e.currentTarget.blur();
          runtime.config.ui.advTab = btn.dataset.tab;
          persistConfig();
          renderShell();
          if (btn.dataset.tab === 'market') {
            refreshMarketSnapshot(false).then(() => renderShell());
          }
        };
      });

      const mkRefBtn = body.querySelector('#sc-mk-refresh');
      if (mkRefBtn) {
        mkRefBtn.onclick = (e) => {
          e.currentTarget.blur();
          addLog('正在拉取全服交易市场实时行情…');
          refreshMarketSnapshot(true).then(() => {
            addLog('已刷新全服交易市场行情与我的挂单');
            renderShell();
          });
        };
      }
      const mkAutoBtn = body.querySelector('#sc-mk-autofill');
      if (mkAutoBtn) {
        mkAutoBtn.onclick = (e) => {
          e.currentTarget.blur();
          refreshMarketSnapshot(!runtime.marketSnapshot).then((snap) => {
            const tok = runtime.config.market?.sellToken === 'BEM' ? 'BEM' : 'USDT'; // mod v0.0.4
            const smart = P.computeSmartMarketDefaults(snap?.orderBook, tok);
            runtime.config.market = {
              ...runtime.config.market,
              priceMode: smart.priceMode,
              undercutPct: smart.undercutPct,
              floorUnitPrice: smart.floorUnitPrice,
              fixedUnitPrice: smart.fixedUnitPrice,
              batchQty: smart.batchQty,
              floorRelicPrice: smart.floorRelicPrice
            };
            persistConfig();
            addLog(`✨ 已按实时市价校准：保底 ${smart.floorUnitPrice} / 备用 ${smart.fixedUnitPrice} ${tok} · 每单 ${smart.batchQty} 钻`);
            renderShell();
          });
        };
      }
      const mkManualGemBtn = body.querySelector('#sc-mk-manual-gem');
      if (mkManualGemBtn) {
        mkManualGemBtn.onclick = (e) => {
          e.currentTarget.blur();
          const qtyEl = body.querySelector('#sc-mk-manual-qty');
          if (refs.game) triggerManualGemListing(refs.game, qtyEl ? qtyEl.value : '');
        };
      }
      const mkRelicBtn = body.querySelector('#sc-mk-sell-relic');
      if (mkRelicBtn) {
        mkRelicBtn.onclick = (e) => {
          e.currentTarget.blur();
          if (refs.game) triggerRelicListing(refs.game, true);
        };
      }
      body.querySelectorAll('[data-sell-card]').forEach((btn) => {
        btn.onclick = (e) => {
          e.currentTarget.blur();
          if (refs.game && btn.dataset.sellCard) triggerCardListing(refs.game, btn.dataset.sellCard);
        };
      });

      body.querySelector('#sc-log-clear').onclick = (e) => {
        e.currentTarget.blur();
        runtime.logs = [];
        renderTelemetry();
      };

      body.querySelector('#sc-log-toggle').onclick = (e) => {
        e.currentTarget.blur();
        runtime.config.ui.logsCollapsed = !runtime.config.ui.logsCollapsed;
        persistConfig();
        renderShell();
      };

      // 遥测卡片内的快捷交互芯片（事件委托，防止 500ms 刷新丢失点击绑定）
      const telEl = body.querySelector('#sc-telem');
      telEl.onclick = (e) => {
        const chip = e.target?.closest?.('[data-chip]');
        if (!chip || !refs.game) return;
        const kind = chip.dataset.chip;
        if (kind === 'miners' && refs.hud?.onMiners) {
          refs.hud.onMiners();
          addLog(refs.game.minersOut ? `手动派遣 ${refs.game.workers} 名矿工` : '手动召回矿工');
          renderTelemetry();
        } else if (kind === 'caravan') {
          dispatchFarthestCaravan(refs.game, true);
        }
      };

      body.querySelectorAll('[data-p]').forEach((el) => {
        el.addEventListener('change', () => {
          const path = el.dataset.p.split('.');
          let obj = runtime.config;
          for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
          const last = path[path.length - 1];
          if (el.type === 'checkbox') {
            obj[last] = el.checked;
            if (el.dataset.p === 'claims.autoPass') {
              runtime.config.claims.autoVip = el.checked;
              runtime.config.claims.autoWeekly = el.checked;
            }
          } else if (el.type === 'number') {
            obj[last] = Number(el.value);
          } else {
            const strKeys = new Set(['unit', 'bossMode', 'alliancePolicy', 'token', 'sellToken', 'priceMode', 'relicPolicy', 'monitorUrl', 'monitorLabel']);
            obj[last] = el.value === '' || Number.isNaN(Number(el.value)) || strKeys.has(last) ? el.value : Number(el.value);
          }
          if (path[0] === 'market' && last === 'sellToken') {
            // mod v0.0.4：切换挂单币种——同步镜像字段，立即按新币种拉盘口
            runtime.config.market.sellToken = obj[last] === 'BEM' ? 'BEM' : 'USDT';
            runtime.config.market.token = runtime.config.market.sellToken;
            addLog(`💱 挂单币种切换为 ${runtime.config.market.sellToken}：新钻单/圣物/卡单按 ${runtime.config.market.sellToken} 盘口贴地板定价，旧币种挂单保持原价不改价`);
          }
          persistConfig();
          if (path[0] === 'market' && (last === 'token' || last === 'sellToken')) {
            refreshMarketSnapshot(true).then(() => renderShell());
          } else {
            if (path[0] === 'ui' && (last === 'monitorUrl' || last === 'monitorLabel')) {
              pushMonitorReport();
            }
            renderTelemetry();
          }
        });
      });
    }

    function renderPanel() {
      const btn = shadow.querySelector('#sc-toggle');
      if (btn) {
        btn.textContent = runtime.config.enabled ? '⏸ 暂停' : '▶ 启动';
        btn.className = `b ${runtime.config.enabled ? 'running' : 'primary'}`;
      }
      renderTelemetry();
    }

    function computeHarvestRate(g, now) {
      const curG = Number(g.gathered) || 0;
      runtime.rateSamples.push({ t: now, g: curG });
      while (runtime.rateSamples.length > 2 && now - runtime.rateSamples[0].t > 60000) {
        runtime.rateSamples.shift();
      }
      if (runtime.rateSamples.length < 2) return null;
      const first = runtime.rateSamples[0];
      const dtMin = (now - first.t) / 60000;
      if (dtMin < 0.08) return null;
      return Math.max(0, Math.round((curG - first.g) / dtMin));
    }

    function formatLogLine(line) {
      const esc = String(line).replace(/</g, '&lt;');
      let cls = '';
      if (/热更新|升级|锻造|精英|切图|秒刷/.test(line)) cls = 'log-gold';
      else if (/领取|派遣|商队|矿机/.test(line)) cls = 'log-ok';
      else if (/破墙|退避|失败|无净推进|避险/.test(line)) cls = 'log-warn';
      return `<div class="${cls}">${esc}</div>`;
    }

    function renderTelemetry() {
      if (runtime.config.ui.collapsed || runtime.config.ui.lowPower === 'zero') return;
      const stEl = shadow.querySelector('#sc-st');
      const stageEl = shadow.querySelector('#sc-stage');
      const telEl = shadow.querySelector('#sc-telem');
      const recEl = shadow.querySelector('#sc-rec-box');
      const logsEl = shadow.querySelector('#sc-logs');
      const g = refs.game;
      const now = Date.now();

      if (stEl) {
        let text = g ? '已暂停' : '等待游戏';
        let cls = 'st-tag';
        if (now < runtime.globalBackoffUntil) {
          text = `退避 ${Math.ceil((runtime.globalBackoffUntil - now) / 1000)}s`;
          cls = 'st-tag warn';
        } else if (runtime.config.enabled) {
          if (!g) {
            text = '待接入';
            cls = 'st-tag warn';
          } else if (now < runtime.manualYieldUntil) {
            text = '让权中';
            cls = 'st-tag warn';
          } else if (runtime.config.gather.pauseOnPostCombat && !runtime.config.gather.autoClearPosts && g.garrison != null) {
            text = '据点手动';
            cls = 'st-tag warn';
          } else {
            text = '运行中';
            cls = 'st-tag on';
          }
        }
        stEl.textContent = text;
        stEl.className = cls;
      }

      if (stageEl) {
        if (!g) {
          stageEl.innerHTML = `
            <div class="row-sb"><span class="stage-title">等待进入游戏老家…</span><span class="stage-badge warn">未连接</span></div>
            <div class="stage-goal"><span class="stage-goal-txt">登录后自动识别老家等级、主线与最优效率策略</span></div>
          `;
        } else {
          const stInfo = P.resolveStageStrategy({
            shelterLv: g.shelter?.lv || 0,
            questMain: g.questMain || 0,
            currentCh: g.ch || 0,
            barracksLv: g.barracks || 0,
            squad: g.squad || [],
            squadCap: g.cap || 0
          });
          const activeQ = F.getActiveMainQuest(g.questMain || 0);
          const nextP = typeof g.nextPost === 'object' ? g.nextPost : null;
          const qDir = P.resolveQuestDirective({
            activeMainQuest: activeQ,
            shelterLv: g.shelter?.lv || 0,
            ch: g.ch || 0,
            phase: g.phase,
            left: g.left || 0,
            power: g.power || 0,
            heroDmg: g.dmg || 0,
            heroAtkCd: g.atkCd || g.weapon?.cd || 0.85,
            heroMaxHp: g.maxHp || 100,
            heroHpPct: (g.hero?.hp ?? 100) / Math.max(1, g.maxHp || 100),
            weapon: g.weapon || {},
            weaponIdx: g.hero?.w || 0,
            barracksLv: g.barracks || 0,
            squad: g.squad || [],
            cleared: g.cleared || [],
            leftVillage: Boolean(g.leftVillage),
            canTravelFn: (idx) => g.canTravel?.(idx),
            nextPost: nextP,
            outpostFailLog: runtime.outpostFailLog,
            nowMs: now
          });
          const shortStage = {
            village: '阶段一 · 新手速升',
            transition: '阶段二 · 冲Lv.11箭塔',
            merchant: '阶段三 · 双图商队期',
            endgame: '阶段四 · 全自动霸业'
          }[stInfo.stage.id] || stInfo.stage.title;
          const towerBadge = stInfo.hasArrowTowers
            ? `<span class="stage-badge ok">🏹 ${stInfo.towers}塔·通宵</span>`
            : `<span class="stage-badge warn">🛡 无塔守夜</span>`;
          const powerStr = Math.round(g.power || 0).toLocaleString();
          stageEl.innerHTML = `
            <div class="row-sb">
              <span class="stage-title">Lv.${g.shelter?.lv || 0} · ${shortStage}</span>
              ${towerBadge}
            </div>
            <div class="stage-goal">
              <span class="stage-goal-txt">${activeQ ? `#${(g.questMain || 0) + 1} ` : ''}${qDir.reason}</span>
              <span class="pwr-tag mono">⚔ ${powerStr}</span>
            </div>
          `;
        }
      }

      if (telEl) {
        if (!g) {
          telEl.innerHTML = `<div class="muted">遥测待命：支持后续零刷新热更新，不掉线不丢战局</div>`;
        } else {
          const hp = Math.round(g.hero?.hp || 0);
          const maxHp = Math.round(g.maxHp || 100);
          const hpPct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
          const food = Math.round(g.hero?.food || 0);
          const wallHp = Math.round(g.shelter?.hp || 0);
          const wallMax = Math.round(g.shelter?.max || 0);
          const wallPct = wallMax > 0 ? Math.max(0, Math.min(100, (wallHp / wallMax) * 100)) : 0;
          const repairPctNum = Math.round(runtime.config.wall.repairThresholdPct * 100);
          const activeRepairLine = runtime.config.wall.usePctThreshold && wallMax > 0
            ? `${Math.round(wallMax * runtime.config.wall.repairThresholdPct)} (${repairPctNum}%)`
            : `${runtime.config.wall.repairThreshold}`;

          const isNight = g.phase === 'night';
          const leftSec = Math.max(0, Math.ceil(g.left || 0));
          const chDef = F.CHAPTERS[g.ch] || { zh: String(g.ch), mul: 1 };
          const chPlan = resolveChapterTargets(g);
          const dayName = F.CHAPTERS[chPlan.dayCh]?.zh || chPlan.dayCh;
          const nightName = F.CHAPTERS[chPlan.nightCh]?.zh || chPlan.nightCh;

          // 实时统计当前图剩余可采高价值节点 (金宝箱 + 钻石矿) 与采集速率
          const unclearedPosts = P.getUnclearedPosts(g.posts || [], g.cleared?.[g.ch] || 0);
          let chestAlive = 0;
          let gemAlive = 0;
          for (const n of g.nodes || []) {
            if (!n || !n.alive) continue;
            if (n.kind !== 'chest' && n.kind !== 'gem') continue;
            if (unclearedPosts.length && P.isNearUnclearedPost(n.x, n.z, unclearedPosts, runtime.config.gather.safePostRadius)) continue;
            if (n.kind === 'chest') chestAlive++;
            else gemAlive++;
          }
          const ratePerMin = computeHarvestRate(g, now);
          const rateTxt = ratePerMin != null ? `${ratePerMin}/分` : '统计中';

          // 矿工、商队、军团/精英芯片
          const workers = Number(g.workers) || 0;
          const minerCls = g.minersOut ? 'ok' : workers > 0 && (g.shelter?.lv || 0) >= 6 ? 'warn' : '';
          const minerTxt = (g.shelter?.lv || 0) < 6 ? `Lv.6开放` : g.minersOut ? `${workers} 出勤` : `${workers} 待派`;

          const wd = refs.world?.data;
          const caravanCount = wd?.day ? `${wd.day.caravan || 0}/${wd.day.caravanMax || 2}` : '--/2';
          const activeCaravan = wd?.marches?.find((m) => m.kind === 'caravan' && m.userId === refs.world?.myId && m.state !== 'done');
          const caravanSub = activeCaravan?.arriveAt
            ? `${Math.max(0, Math.ceil((activeCaravan.arriveAt - now) / 1000))}s`
            : (g.shelter?.lv || 0) < 12
            ? 'Lv.12'
            : caravanCount;

          const squadLen = g.squad?.length || 0;
          const squadCap = g.cap || 0;
          const eliteDeployed = (g.squad || []).filter((u) => u && F.UNITS[u.t]?.elite).length;
          const eliteMax = F.eliteCap(g.barracks || 0, g.vip || 0);

          // 精确解锁路线提示（彻底消除 Lv.10 仍提示 Lv.6 解锁草地的乌龙）
          let routeHintHtml = '';
          if (chPlan.unlockedCount < 2) {
            const nextUnlock = F.getNextChapterUnlockInfo({
              shelterLv: g.shelter?.lv || 0,
              questMain: g.questMain || 0,
              currentCh: g.ch || 0,
              cleared: g.cleared || []
            });
            routeHintHtml = nextUnlock
              ? `<div class="route-hint warn">🔒 ${nextUnlock.summary}</div>`
              : '';
          } else {
            const cycleTag = runtime.config.chapterSwitch.harvestCycle ? ' · 清钻箱秒切重刷' : '';
            routeHintHtml = `<div class="route-hint">🗺 双图：白天【${dayName}】⇄ 黑夜【${nightName}】${cycleTag}</div>`;
          }

          const stInfo = P.resolveStageStrategy({
            shelterLv: g.shelter?.lv || 0,
            questMain: g.questMain || 0,
            currentCh: g.ch || 0,
            barracksLv: g.barracks || 0,
            squad: g.squad || [],
            squadCap: g.cap || 0
          });
          const activeQ = F.getActiveMainQuest(g.questMain || 0);
          const nextP = typeof g.nextPost === 'object' ? g.nextPost : null;
          const qDir = P.resolveQuestDirective({
            activeMainQuest: activeQ,
            shelterLv: g.shelter?.lv || 0,
            ch: g.ch || 0,
            phase: g.phase,
            left: g.left || 0,
            power: g.power || 0,
            heroDmg: g.dmg || 0,
            heroAtkCd: g.atkCd || g.weapon?.cd || 0.85,
            heroMaxHp: g.maxHp || 100,
            heroHpPct: (g.hero?.hp ?? 100) / Math.max(1, g.maxHp || 100),
            weapon: g.weapon || {},
            weaponIdx: g.hero?.w || 0,
            barracksLv: g.barracks || 0,
            squad: g.squad || [],
            cleared: g.cleared || [],
            leftVillage: Boolean(g.leftVillage),
            canTravelFn: (idx) => g.canTravel?.(idx),
            nextPost: nextP,
            outpostFailLog: runtime.outpostFailLog,
            nowMs: now
          });
          const powerStr = Math.round(g.power || 0).toLocaleString();
          const towerTag = stInfo.hasArrowTowers ? `🏹${stInfo.towers}塔` : '🛡无塔';

          const keysHtml = Array.from(runtime.botHeldKeys)
            .map((k) => `<span class="kbd">${k === ' ' ? '空格' : k.toUpperCase()}</span>`)
            .join(' ') || '<span class="kbd">待命</span>';

          telEl.innerHTML = `
            <div class="hero-top">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                <span class="hero-lv mono">Lv.${g.shelter?.lv || 0}</span>
                <span class="map-chip">${chDef.zh} ×${chDef.mul}</span>
                <span class="mono" style="font-weight:700;color:${isNight ? '#93c5fd' : '#fde68a'};font-size:10.5px;">D${g.day} ${isNight ? '🌙' : '☀'}${leftSec}s</span>
              </div>
              <span class="pwr-tag mono">⚔ ${powerStr}</span>
            </div>

            <div class="bars-2">
              <div>
                <div class="bar-lbl mono"><span>❤ <b>${hp}</b>/${maxHp}</span><span>🍖${food}</span></div>
                <div class="bar"><i class="hp-i ${hpPct < 45 ? 'low' : ''}" style="width:${hpPct}%"></i></div>
              </div>
              <div>
                <div class="bar-lbl mono"><span>🧱 <b>${Math.round(wallPct)}%</b></span><span>${towerTag}·修${runtime.repairsThisNight}</span></div>
                <div class="bar"><i class="wall-i ${wallPct < 45 ? 'low' : ''}" style="width:${wallPct}%"></i></div>
              </div>
            </div>

            <div class="chips mono">
              <div class="chip click" data-chip="miners" title="点击切换矿工出勤/召回"><span>⛏ 矿工</span><b class="${minerCls}">${minerTxt}</b></div>
              <div class="chip click" data-chip="caravan" title="点击立即派遣最远商队"><span>🐪 商队</span><b>${caravanSub}</b></div>
              <div class="chip" title="本图剩余安全金宝箱/钻石矿 · 采集速率"><span>💎 ${chestAlive}箱·${gemAlive}钻</span><b class="ok">${rateTxt}</b></div>
              <div class="chip" title="兵力编制 / 精英上阵"><span>⚔ ${squadLen}/${squadCap}</span><b>精${eliteDeployed}/${eliteMax}</b></div>
            </div>

            <div class="act-bar">
              <span class="act-txt">▶ ${runtime.actionText}</span>
              <span style="display:inline-flex;gap:2px;flex-shrink:0;">${keysHtml}</span>
            </div>

            <div class="sub-line">
              <span class="ell">${activeQ ? `📌 #${(g.questMain || 0) + 1} ${qDir.reason}` : qDir.reason}</span>
            </div>
            ${routeHintHtml}
          `;
        }
      }

      if (recEl) {
        if (!g) {
          recEl.className = 'rec-box';
          recEl.innerHTML = `<span class="muted">💡 进入游戏后将实时展示当前模式策略</span>`;
        } else {
          const isGf = runtime.config.presetMode === 'goldfarm';
          const isFusion = runtime.config.presetMode === 'fusion';
          const isPrep = (isGf && runtime.autoPhaseTag === 'goldfarm_prep') || (isFusion && runtime.autoPhaseTag === 'fusion_prep');
          const title = isFusion
            ? isPrep ? '⚡ 融合模式 · 起号冲刺 Lv.18' : '⚡ 融合模式 · 低图刷钻+升级并行'
            : !isGf
            ? '🚀 升级模式 · 全力冲级'
            : isPrep
            ? '💰 打金模式 · 起号冲刺 Lv.18'
            : '💰 打金模式 · 全速刷钻卖 USDT';
          const desc = isFusion
            ? isPrep ? '未满 Lv.18 先冲级，达标后自动转融合刷钻' : '沙漠⇄草地双图串钻 + 绑定钻升级 + 大怪 hunt，材料缺口临时切高图'
            : !isGf
            ? '全图抢高阶大怪(40只/h) + 剩时间挖矿冲级 + 动态留足升级钻后溢余平价卖 USDT'
            : isPrep
            ? '未满 Lv.18 前全程保护可交易钻速冲，达标后自动锁级刷钻并挂单卖 USDT'
            : '双图秒切刷钻 + 大怪 hunt + 0% 平价防互卷自动变现 USDT';
          recEl.className = 'rec-box';
          recEl.innerHTML = `
            <div class="row-sb">
              <span style="font-weight:700;color:#ffe296;">${title}</span>
              <span class="stage-badge ok">${isFusion ? (isPrep ? '起号期' : '融合中') : isGf ? (isPrep ? '起号期' : '变现中') : '冲级中'}</span>
            </div>
            <div class="rec-reason">${desc}</div>
          `;
        }
      }

      // 若市场 Tab 当前展开，500ms 实时刷新顶部可交易钻 / 绑定钻 / 本局实刷，绝不滞后于右上角数字且不打断输入框焦点
      const mkGemsEl = shadow.getElementById('sc-mk-gems');
      if (mkGemsEl && g) {
        const liveGems = P.computeTradableGems(g.inv?.gem || 0, g.gemBound || 0);
        mkGemsEl.innerHTML = `💎 可交易 <b style="color:#7cf2a6">${liveGems.tradable}</b> · 绑定 ${liveGems.bound}`;
        const mkFarmedEl = shadow.getElementById('sc-mk-farmed');
        if (mkFarmedEl) {
          const psNow = runtime.profitStats || { startAt: Date.now(), farmedTradable: 0 };
          const elapsedHr = Math.max(1 / 60, (Date.now() - (psNow.startAt || Date.now())) / 3600000);
          const gph = Math.round((psNow.farmedTradable || 0) / elapsedHr);
          mkFarmedEl.innerHTML = `📈 本局实刷 <b style="color:#ffe08a">+${psNow.farmedTradable || 0} 钻</b> (${gph}/时)`;
        }
        const mkRelicsEl = shadow.getElementById('sc-mk-relics');
        if (mkRelicsEl) {
          const ov = F.RELICS.filter((r) => Math.floor(Number(g.relics?.[r.key]) || 0) >= 5).length;
          mkRelicsEl.textContent = `满层圣物 ${ov}`;
        }
      }

      if (logsEl && !runtime.config.ui.logsCollapsed) {
        logsEl.innerHTML = runtime.logs.length
          ? runtime.logs.map(formatLogLine).join('')
          : '<div class="muted">暂无操作记录</div>';
      }
    }

    function pushMonitorReport() {
      const url = String(runtime.config?.ui?.monitorUrl || '').trim();
      if (!url) return;
      const g = refs.game;
      if (!g) return;
      const formEl = document.querySelector('form.lg-form');
      if (formEl && formEl.offsetParent !== null) return;
      try {
        const lv = Number(g.shelter?.lv) || 0;
        const gemTotal = Math.floor(Number(g.inv?.gem) || 0);
        const gemBound = Math.floor(Number(g.gemBound) || 0);
        const gemTradable = Math.max(0, gemTotal - gemBound);
        const ps = runtime.profitStats || { startAt: Date.now(), farmedTradable: 0 };
        const elapsedHr = Math.max(1 / 60, (Date.now() - (ps.startAt || Date.now())) / 3600000);
        const snap = runtime.marketSnapshot || null;
        const bemUsd = snap?.orderBook?.bemUsd || snap?.bemUsd || 7;
        const soldUsdt = snap ? +P.rawToDecimalPrice('USDT', snap.soldUsdtRaw || 0).toFixed(4) : 0;
        const soldBem = snap ? +P.rawToDecimalPrice('BEM', snap.soldBemRaw || 0).toFixed(4) : 0;
        const payload = {
          id: 'main',
          window: 0,
          nickname: String(runtime.config.ui?.monitorLabel || '').trim() || 'Pe',
          sourceLabel: '本机大号',
          pageState: 'playing',
          extVersion: EXT_VERSION,
          enabled: Boolean(runtime.config.enabled),
          presetMode: runtime.config.presetMode || 'auto',
          autoPhaseTag: runtime.autoPhaseTag || null,
          lowPower: runtime.config.ui?.lowPower || 'off',
          undercutPct: runtime.config.market?.undercutPct ?? 0,
          lv,
          barracks: Number(g.barracks) || 0,
          towers: F.shelterTowerInfo ? F.shelterTowerInfo(lv)?.towers || 0 : 0,
          weaponIdx: g.weapon?.i ?? null,
          weaponReach: g.weapon?.reach ?? null,
          ch: Number(g.ch) || 0,
          day: Number(g.day) || 0,
          phase: g.phase || 'day',
          left: Math.max(0, Math.ceil(Number(g.left) || 0)),
          arena: Boolean(g.arena),
          worldOpen: Boolean(refs.world?.isOpen),
          power: Math.round(Number(g.power) || 0),
          questMain: Number(g.questMain) || 0,
          hp: Math.round(Number(g.hero?.hp) || 0),
          maxHp: Math.round(Number(g.maxHp) || 100),
          wallHp: Math.round(Number(g.shelter?.hp) || 0),
          wallMax: Math.round(Number(g.shelter?.max) || 0),
          workers: Number(g.workers) || 0,
          minersOut: Boolean(g.minersOut),
          squadLen: g.squad?.length || 0,
          squadCap: Number(g.cap) || 0,
          wood: Math.floor(Number(g.inv?.wood) || 0),
          stone: Math.floor(Number(g.inv?.stone) || 0),
          gold: Math.floor(Number(g.inv?.gold) || 0),
          gemTotal,
          gemBound,
          gemTradable,
          farmedTradable: Math.floor(Number(ps.farmedTradable) || 0),
          gemsPerHr: Math.round((ps.farmedTradable || 0) / elapsedHr),
          marketLoaded: Boolean(snap),
          usdtBal: snap ? +P.rawToDecimalPrice('USDT', snap.balance?.USDT || 0).toFixed(4) : null,
          bemBal: snap ? +P.rawToDecimalPrice('BEM', snap.balance?.BEM || 0).toFixed(4) : null,
          listingsCount: snap ? snap.listings?.length || 0 : null,
          soldCount: snap ? snap.soldCount || 0 : 0,
          soldUsdt,
          soldBem,
          soldUsdEst: snap ? +(soldUsdt + soldBem * bemUsd).toFixed(2) : 0,
          gemLowestUnit: snap?.orderBook?.gemLowestUnit || null,
          gemDepthRefUnit: snap?.orderBook?.gemDepthRefUnit || null,
          actionText: String(runtime.actionText || '').slice(0, 120),
          logs: Array.isArray(runtime.logs) ? runtime.logs.slice(0, 15) : []
        };
        window.postMessage({ source: BRIDGE_RES, type: 'MONITOR_REPORT', url, payload }, window.location.origin);
      } catch {}
    }

    installBackgroundKeepAliveGuard(window);
    const rafCtrl = installRafKeepAlive(window);

    renderShell();
    let lastTickRanAt = 0;
    let lastReportRanAt = 0;
    const runTickSafe = () => {
      lastTickRanAt = Date.now();
      tick();
    };
    const runReportSafe = () => {
      lastReportRanAt = Date.now();
      pushMonitorReport();
    };
    const onWorkerBeat = () => {
      const now = Date.now();
      // 切标签页或切 macOS 桌面后主线程 setInterval 会被 Chrome 限速至 1000ms，此处由 Web Worker 33ms 心跳无缝接管全速运行！
      if (now - lastTickRanAt >= 55) runTickSafe();
      if (now - lastReportRanAt >= 4200) runReportSafe();
    };
    rafCtrl?.addBeatListener?.(onWorkerBeat);

    const tickTimer = setInterval(runTickSafe, 50);
    const uiTimer = setInterval(renderTelemetry, 500);
    const reportTimer = setInterval(runReportSafe, 4000);

    // 注册零刷新热更新卸载钩子：未来任意版本注入时无损交接 refs/状态并彻底释放所有资源
    window.__SC_AP_DISPOSE__ = () => {
      clearInterval(tickTimer);
      clearInterval(uiTimer);
      clearInterval(reportTimer);
      rafCtrl?.removeBeatListener?.(onWorkerBeat);
      releaseAllBotKeys();
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('blur', onBlurKeepAlive);
      window.removeEventListener('focus', onBlurKeepAlive);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('message', onBridgeMessage);
      try {
        host.remove();
      } catch {}
      const snapshot = {
        config: JSON.parse(JSON.stringify(runtime.config)),
        logs: runtime.logs.slice(0, 30),
        repairsThisNight: runtime.repairsThisNight,
        duskSwitched: runtime.duskSwitched,
        prevPhase: runtime.prevPhase,
        prevDay: runtime.prevDay,
        prevWallHp: runtime.prevWallHp,
        lastHarvestCycleAt: runtime.lastHarvestCycleAt,
        outpostFailLog: { ...runtime.outpostFailLog },
        profitStats: { ...runtime.profitStats },
        bossHuntStats: { ...(runtime.bossHuntStats || { kills: 0, gems: 0, lastAt: 0 }) },
        hireBlockedUntil: runtime.hireBlockedUntil || 0,
        hireBlockedSquadLen: runtime.hireBlockedSquadLen ?? null
      };
      window.__SC_AP_HOT_STATE__ = snapshot;
      return snapshot;
    };

    const ctx = { refs, runtime, tick, dispose: window.__SC_AP_DISPOSE__ };
    window.__SC_AP_CTX__ = ctx;
    return ctx;
  }

  return {
    DEFAULT_CONFIG,
    mergeConfigPreserveUser,
    migrateSavedConfig,
    applyPresetToConfig,
    installRafKeepAlive,
    startBrowserAutopilot
  };
});

// === Boot Autopilot ===
;(function () {
  if (typeof globalThis !== 'undefined' && globalThis.__SC_AUTOPILOT__) {
    globalThis.__SC_AUTOPILOT__.startBrowserAutopilot();
  }
})();
