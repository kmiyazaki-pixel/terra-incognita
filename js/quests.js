// quests.js — クエスト進行とセーブ/ロード
'use strict';

class QuestLog {
  constructor() {
    this.shrinesDone = 0;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.kills = 0;
    this.chestsOpened = 0;
  }

  objectiveText() {
    if (this.bossDefeated) return '🏆 すべての試練を制覇した!';
    if (this.bossSpawned) return '⚔️ 古代遺跡に現れた「深淵の番人」を倒せ!';
    return `🔥 世界に眠る祠を解放せよ(${this.shrinesDone} / ${CONFIG.SHRINE_COUNT})`;
  }
}

// セーブ/ロード(localStorageが使えない環境でもメモリ内で動作)
const SaveSystem = {
  KEY: 'terra-incognita-save-v1',
  _mem: null,

  save(game) {
    const data = {
      player: {
        x: game.player.x, y: game.player.y,
        hp: game.player.hp, maxHp: game.player.maxHp,
        gold: game.player.gold, level: game.player.level,
        xp: game.player.xp, xpNext: game.player.xpNext,
        atk: game.player.atk, potions: game.player.potions,
      },
      shrines: game.world.shrines.map(s => s.activated),
      chests: game.world.chests.map(c => c.opened),
      quest: { ...game.quest },
      time: game.timeOfDay,
    };
    try {
      localStorage.setItem(this.KEY, JSON.stringify(data));
    } catch (e) {
      this._mem = data; // フォールバック
    }
    return true;
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall through */ }
    return this._mem;
  },

  apply(game, data) {
    if (!data) return false;
    Object.assign(game.player, data.player);
    data.shrines.forEach((a, i) => { if (game.world.shrines[i]) game.world.shrines[i].activated = a; });
    data.chests.forEach((o, i) => { if (game.world.chests[i]) game.world.chests[i].opened = o; });
    Object.assign(game.quest, data.quest);
    game.timeOfDay = data.time || 0.3;
    return true;
  },

  clear() {
    try { localStorage.removeItem(this.KEY); } catch (e) {}
    this._mem = null;
  },
};
