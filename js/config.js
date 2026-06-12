// config.js — ゲーム全体の設定
'use strict';

const CONFIG = {
  TILE: 32,                // タイルのピクセルサイズ
  WORLD_W: 512,            // ワールド幅(タイル数)
  WORLD_H: 512,            // ワールド高さ(タイル数)
  SEED: 20260612,          // ワールド生成シード(変えると別の世界になる)

  DAY_LENGTH: 180,         // 1日の長さ(秒)

  PLAYER: {
    SPEED: 170,            // 移動速度 px/s
    RUN_MULT: 1.7,         // ダッシュ倍率
    MAX_HP: 100,
    MAX_STAMINA: 100,
    STAMINA_REGEN: 22,     // 毎秒回復
    STAMINA_RUN_COST: 30,  // ダッシュ毎秒消費
    ATTACK_COST: 12,
    ATTACK_RANGE: 46,
    ATTACK_ARC: Math.PI * 0.7,
    ATTACK_CD: 0.38,       // 攻撃クールダウン(秒)
    INVULN: 0.8,           // 被弾後の無敵時間
  },

  ENEMY_TYPES: {
    slime:  { name: 'スライム',   hp: 25,  dmg: 8,  speed: 55,  range: 220, color: '#5ec45e', r: 13, xp: 6,  gold: [1, 4] },
    wolf:   { name: 'オオカミ',   hp: 40,  dmg: 14, speed: 130, range: 300, color: '#8a8d97', r: 14, xp: 12, gold: [2, 6] },
    scorp:  { name: 'サソリ',     hp: 35,  dmg: 16, speed: 95,  range: 260, color: '#c9772b', r: 13, xp: 11, gold: [2, 7] },
    yeti:   { name: 'イエティ',   hp: 80,  dmg: 22, speed: 80,  range: 280, color: '#cfe6ef', r: 18, xp: 25, gold: [5, 14] },
    golem:  { name: 'ゴーレム',   hp: 120, dmg: 26, speed: 60,  range: 240, color: '#7d756a', r: 20, xp: 35, gold: [8, 20] },
    boss:   { name: '深淵の番人', hp: 900, dmg: 34, speed: 105, range: 9999, color: '#7a2cc9', r: 30, xp: 500, gold: [200, 300] },
  },

  // バイオームごとの出現テーブル
  BIOME_SPAWN: {
    grass:    ['slime', 'slime', 'wolf'],
    forest:   ['wolf', 'wolf', 'slime'],
    desert:   ['scorp', 'scorp', 'slime'],
    snow:     ['yeti', 'wolf'],
    mountain: ['golem', 'yeti'],
  },

  SPAWN_INTERVAL: 2.2,     // 敵スポーン判定間隔(秒)
  MAX_ENEMIES: 26,
  SPAWN_RADIUS: [380, 640],// プレイヤーからの距離範囲
  DESPAWN_DIST: 1100,

  SHRINE_COUNT: 5,         // 解放すべき祠の数
  CHEST_COUNT: 140,        // 宝箱の総数
};
