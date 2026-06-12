// ui.js — HUD、ミニマップ、メッセージ
'use strict';

class UI {
  constructor() {
    this.messages = []; // {text, life}
    this.minimapCanvas = null;
  }

  toast(text, life = 3) {
    this.messages.push({ text, life });
    if (this.messages.length > 5) this.messages.shift();
  }

  update(dt) {
    for (const m of this.messages) m.life -= dt;
    this.messages = this.messages.filter(m => m.life > 0);
  }

  // ミニマップの背景を一度だけ描いてキャッシュ
  buildMinimap(world) {
    const size = 160;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const step = world.w / size;
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const b = world.biomeAt(Math.floor(px * step), Math.floor(py * step));
        g.fillStyle = BIOMES[b].color;
        g.fillRect(px, py, 1, 1);
      }
    }
    this.minimapCanvas = c;
  }

  draw(ctx, game, W, H) {
    const p = game.player;

    // ---- 左上: ステータス ----
    this._panel(ctx, 12, 12, 240, 96);
    this._bar(ctx, 24, 26, 216, 14, p.hp / p.maxHp, '#e25555', `HP ${Math.ceil(p.hp)} / ${p.maxHp}`);
    this._bar(ctx, 24, 48, 216, 10, p.stamina / CONFIG.PLAYER.MAX_STAMINA, '#56c46a', '');
    this._bar(ctx, 24, 64, 216, 8, p.xp / p.xpNext, '#5aa3e8', '');
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Lv.${p.level}   ⚔️${p.atk}   💰${p.gold}   🧪${p.potions}`, 24, 94);

    // ---- 上中央: クエスト ----
    const obj = game.quest.objectiveText();
    ctx.font = 'bold 15px sans-serif';
    const tw = ctx.measureText(obj).width;
    this._panel(ctx, W / 2 - tw / 2 - 16, 12, tw + 32, 32);
    ctx.fillStyle = '#ffd966';
    ctx.fillText(obj, W / 2 - tw / 2, 33);

    // ---- 右上: ミニマップ ----
    if (this.minimapCanvas) {
      const ms = 160, mx = W - ms - 14, my = 14;
      ctx.fillStyle = 'rgba(10,12,20,0.7)';
      ctx.fillRect(mx - 4, my - 4, ms + 8, ms + 8);
      ctx.drawImage(this.minimapCanvas, mx, my);
      const sx = (x) => mx + (x / (game.world.w * CONFIG.TILE)) * ms;
      const sy = (y) => my + (y / (game.world.h * CONFIG.TILE)) * ms;
      // 祠
      for (const s of game.world.shrines) {
        ctx.fillStyle = s.activated ? '#46c8ff' : '#ff8a3d';
        ctx.fillRect(sx(s.tx * CONFIG.TILE) - 2, sy(s.ty * CONFIG.TILE) - 2, 5, 5);
      }
      // 遺跡
      ctx.fillStyle = '#c44dff';
      ctx.fillRect(sx(game.world.ruin.tx * CONFIG.TILE) - 2, sy(game.world.ruin.ty * CONFIG.TILE) - 2, 5, 5);
      // プレイヤー
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 3, 0, 7); ctx.fill();
    }

    // ---- 左下: 操作ガイド ----
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px sans-serif';
    ctx.fillText('WASD/矢印: 移動  Shift: ダッシュ  Space/クリック: 攻撃  E: 調べる  Q: ポーション  F5: セーブ  F9: ロード', 14, H - 14);

    // ---- 中央下: トースト ----
    ctx.font = 'bold 16px sans-serif';
    this.messages.forEach((m, i) => {
      const a = Math.min(1, m.life);
      ctx.globalAlpha = a;
      const w = ctx.measureText(m.text).width;
      const y = H - 90 - i * 34;
      this._panel(ctx, W / 2 - w / 2 - 14, y - 22, w + 28, 30);
      ctx.fillStyle = '#fff';
      ctx.fillText(m.text, W / 2 - w / 2, y);
      ctx.globalAlpha = 1;
    });

    // ---- 時刻表示 ----
    const t = game.timeOfDay;
    const hour = Math.floor(t * 24), min = Math.floor((t * 24 % 1) * 60);
    const icon = (t > 0.25 && t < 0.75) ? '☀️' : '🌙';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '14px sans-serif';
    ctx.fillText(`${icon} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`, W - 178, 196);
  }

  _panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10,12,20,0.65)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
  }

  _bar(ctx, x, y, w, h, ratio, color, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), h);
    if (label) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(label, x + 6, y + h - 3);
    }
  }

  drawOverlayScreen(ctx, W, H, title, sub, color) {
    ctx.fillStyle = 'rgba(5,6,12,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = 'bold 52px serif';
    ctx.fillText(title, W / 2, H / 2 - 20);
    ctx.fillStyle = '#ddd';
    ctx.font = '18px sans-serif';
    ctx.fillText(sub, W / 2, H / 2 + 28);
    ctx.textAlign = 'left';
  }
}
