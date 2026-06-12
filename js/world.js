// world.js — プロシージャルワールド生成と描画
'use strict';

const BIOMES = {
  deepsea:  { color: '#15314f', walk: false },
  ocean:    { color: '#1d4d77', walk: false },
  beach:    { color: '#d8c389', walk: true },
  grass:    { color: '#5a9e4b', walk: true },
  forest:   { color: '#3e7a38', walk: true },
  desert:   { color: '#d9b46a', walk: true },
  snow:     { color: '#e8eef2', walk: true },
  mountain: { color: '#8c8577', walk: true },
  peak:     { color: '#c9c9c9', walk: false },
};

class World {
  constructor(seed) {
    this.seed = seed;
    this.w = CONFIG.WORLD_W;
    this.h = CONFIG.WORLD_H;
    this.biomeCache = new Map();
    this.shrines = [];
    this.chests = [];
    this.ruin = null; // 最終決戦の古代遺跡
    this._generateLandmarks();
  }

  // ---- 地形 ----
  elevationAt(tx, ty) {
    // 島型: 中心からの距離で海に落とす
    const nx = tx / this.w - 0.5, ny = ty / this.h - 0.5;
    const d = Math.sqrt(nx * nx + ny * ny) * 2;
    const e = fbm(tx * 0.012, ty * 0.012, this.seed, 5);
    return e * (1.0 - Math.pow(d, 2.2) * 0.85);
  }

  moistureAt(tx, ty) {
    return fbm(tx * 0.02, ty * 0.02, this.seed + 7777, 4);
  }

  tempAt(tx, ty) {
    // 北が寒く南が暑い + ノイズ
    const lat = ty / this.h;
    return lat * 0.75 + fbm(tx * 0.015, ty * 0.015, this.seed + 333, 3) * 0.35;
  }

  biomeAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 'deepsea';
    const key = ty * this.w + tx;
    const cached = this.biomeCache.get(key);
    if (cached) return cached;

    const e = this.elevationAt(tx, ty);
    const m = this.moistureAt(tx, ty);
    const t = this.tempAt(tx, ty);
    let b;
    if (e < 0.28) b = 'deepsea';
    else if (e < 0.36) b = 'ocean';
    else if (e < 0.40) b = 'beach';
    else if (e > 0.66) b = 'peak';
    else if (e > 0.585) b = 'mountain';
    else if (t < 0.35) b = 'snow';
    else if (t > 0.72 && m < 0.45) b = 'desert';
    else if (m > 0.55) b = 'forest';
    else b = 'grass';

    if (this.biomeCache.size > 250000) this.biomeCache.clear();
    this.biomeCache.set(key, b);
    return b;
  }

  isWalkableTile(tx, ty) {
    return BIOMES[this.biomeAt(tx, ty)].walk;
  }

  isWalkablePx(x, y) {
    return this.isWalkableTile(Math.floor(x / CONFIG.TILE), Math.floor(y / CONFIG.TILE));
  }

  // ---- ランドマーク生成 ----
  _generateLandmarks() {
    const rng = mulberry32(this.seed ^ 0xBEEF);
    const pickLand = (minE) => {
      for (let i = 0; i < 4000; i++) {
        const tx = 20 + Math.floor(rng() * (this.w - 40));
        const ty = 20 + Math.floor(rng() * (this.h - 40));
        const b = this.biomeAt(tx, ty);
        if (BIOMES[b].walk && b !== 'beach' && this.elevationAt(tx, ty) > (minE || 0.42)) {
          return { tx, ty };
        }
      }
      return { tx: this.w >> 1, ty: this.h >> 1 };
    };

    // 祠: 互いに離れた場所に配置
    while (this.shrines.length < CONFIG.SHRINE_COUNT) {
      const p = pickLand(0.45);
      const farEnough = this.shrines.every(s =>
        Math.hypot(s.tx - p.tx, s.ty - p.ty) > 90);
      if (farEnough) {
        this.shrines.push({ tx: p.tx, ty: p.ty, activated: false, id: this.shrines.length });
      }
    }

    // 古代遺跡(ボス戦の地): 島の中心付近
    for (let i = 0; i < 4000; i++) {
      const tx = (this.w >> 1) + Math.floor((rng() - 0.5) * 120);
      const ty = (this.h >> 1) + Math.floor((rng() - 0.5) * 120);
      if (this.isWalkableTile(tx, ty)) { this.ruin = { tx, ty }; break; }
    }
    if (!this.ruin) this.ruin = { tx: this.w >> 1, ty: this.h >> 1 };

    // 宝箱
    for (let i = 0; i < CONFIG.CHEST_COUNT; i++) {
      const p = pickLand(0.40);
      this.chests.push({ tx: p.tx, ty: p.ty, opened: false, id: i });
    }
  }

  spawnPoint() {
    // 最初の祠の近くの歩ける場所
    const s = this.shrines[0];
    for (let r = 2; r < 40; r++) {
      for (let a = 0; a < 12; a++) {
        const tx = s.tx + Math.round(Math.cos(a) * r);
        const ty = s.ty + Math.round(Math.sin(a) * r);
        if (this.isWalkableTile(tx, ty)) {
          return { x: (tx + 0.5) * CONFIG.TILE, y: (ty + 0.5) * CONFIG.TILE };
        }
      }
    }
    return { x: (s.tx + 0.5) * CONFIG.TILE, y: (s.ty + 0.5) * CONFIG.TILE };
  }

  // ---- 描画 ----
  draw(ctx, cam, viewW, viewH) {
    const T = CONFIG.TILE;
    const x0 = Math.floor(cam.x / T) - 1, y0 = Math.floor(cam.y / T) - 1;
    const x1 = Math.ceil((cam.x + viewW) / T) + 1, y1 = Math.ceil((cam.y + viewH) / T) + 1;

    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const b = this.biomeAt(tx, ty);
        ctx.fillStyle = BIOMES[b].color;
        const sx = tx * T - cam.x, sy = ty * T - cam.y;
        ctx.fillRect(sx, sy, T + 1, T + 1);

        // 装飾(座標ハッシュで決定論的に)
        const h = hash2D(tx, ty, this.seed + 99);
        if (b === 'forest' && h < 0.45) this._drawTree(ctx, sx, sy, h, '#2a5e27', '#214a1f');
        else if (b === 'grass' && h < 0.10) this._drawTree(ctx, sx, sy, h, '#3e7a38', '#2f5e2b');
        else if (b === 'grass' && h > 0.92) this._drawFlower(ctx, sx, sy, h);
        else if (b === 'desert' && h < 0.06) this._drawCactus(ctx, sx, sy);
        else if (b === 'snow' && h < 0.08) this._drawTree(ctx, sx, sy, h, '#5b7e72', '#46645a');
        else if ((b === 'mountain' || b === 'beach') && h < 0.08) this._drawRock(ctx, sx, sy, b);
        else if ((b === 'ocean') && h < 0.05) this._drawWave(ctx, sx, sy);
      }
    }
  }

  _drawTree(ctx, x, y, h, leaf, leafDark) {
    const T = CONFIG.TILE;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x + T / 2 - 2, y + T - 12, 4, 10);
    ctx.fillStyle = leafDark;
    ctx.beginPath(); ctx.arc(x + T / 2, y + T / 2 - 2, 11, 0, 7); ctx.fill();
    ctx.fillStyle = leaf;
    ctx.beginPath(); ctx.arc(x + T / 2 - 2, y + T / 2 - 5, 9, 0, 7); ctx.fill();
  }

  _drawFlower(ctx, x, y, h) {
    const T = CONFIG.TILE;
    ctx.fillStyle = h > 0.96 ? '#e86fae' : '#f2d34e';
    ctx.fillRect(x + (h * 97 % 1) * T, y + (h * 53 % 1) * T, 4, 4);
  }

  _drawCactus(ctx, x, y) {
    const T = CONFIG.TILE;
    ctx.fillStyle = '#4f8f43';
    ctx.fillRect(x + T / 2 - 3, y + 8, 6, T - 12);
    ctx.fillRect(x + T / 2 - 10, y + 14, 7, 4);
    ctx.fillRect(x + T / 2 + 3, y + 18, 7, 4);
  }

  _drawRock(ctx, x, y, b) {
    const T = CONFIG.TILE;
    ctx.fillStyle = b === 'beach' ? '#a99a78' : '#6a655c';
    ctx.beginPath(); ctx.arc(x + T / 2, y + T / 2 + 4, 8, 0, 7); ctx.fill();
  }

  _drawWave(ctx, x, y) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 16); ctx.quadraticCurveTo(x + 12, y + 12, x + 18, y + 16);
    ctx.quadraticCurveTo(x + 24, y + 20, x + 28, y + 16);
    ctx.stroke();
  }

  drawLandmarks(ctx, cam, viewW, viewH, time) {
    const T = CONFIG.TILE;
    const visible = (tx, ty) => {
      const sx = tx * T - cam.x, sy = ty * T - cam.y;
      return sx > -80 && sy > -80 && sx < viewW + 80 && sy < viewH + 80;
    };

    // 祠
    for (const s of this.shrines) {
      if (!visible(s.tx, s.ty)) continue;
      const x = s.tx * T - cam.x + T / 2, y = s.ty * T - cam.y + T / 2;
      // 台座
      ctx.fillStyle = '#5d5a52';
      ctx.fillRect(x - 18, y + 4, 36, 10);
      // 柱と屋根(鳥居風)
      ctx.fillStyle = s.activated ? '#46c8ff' : '#9c3b3b';
      ctx.fillRect(x - 14, y - 22, 5, 28);
      ctx.fillRect(x + 9, y - 22, 5, 28);
      ctx.fillRect(x - 20, y - 26, 40, 6);
      ctx.fillRect(x - 16, y - 16, 32, 4);
      if (s.activated) {
        const g = 0.5 + 0.5 * Math.sin(time * 3 + s.id);
        ctx.fillStyle = `rgba(110,220,255,${0.25 * g})`;
        ctx.beginPath(); ctx.arc(x, y - 8, 30 + g * 6, 0, 7); ctx.fill();
      }
    }

    // 古代遺跡
    if (visible(this.ruin.tx, this.ruin.ty)) {
      const x = this.ruin.tx * T - cam.x + T / 2, y = this.ruin.ty * T - cam.y + T / 2;
      ctx.fillStyle = '#4a4458';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time * 0.1;
        ctx.fillRect(x + Math.cos(a) * 42 - 5, y + Math.sin(a) * 42 - 14, 10, 28);
      }
      ctx.fillStyle = '#7a2cc9';
      const g = 0.5 + 0.5 * Math.sin(time * 2);
      ctx.beginPath(); ctx.arc(x, y, 10 + g * 4, 0, 7); ctx.fill();
    }

    // 宝箱
    for (const c of this.chests) {
      if (c.opened || !visible(c.tx, c.ty)) continue;
      const x = c.tx * T - cam.x + T / 2, y = c.ty * T - cam.y + T / 2;
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(x - 9, y - 6, 18, 13);
      ctx.fillStyle = '#b3792f';
      ctx.fillRect(x - 9, y - 9, 18, 6);
      ctx.fillStyle = '#f2d34e';
      ctx.fillRect(x - 2, y - 4, 4, 6);
    }
  }
}
