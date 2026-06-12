// entities.js — プレイヤー、敵、パーティクル
'use strict';

class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.r = 13;
    this.dir = 0;            // 向き(ラジアン)
    this.hp = CONFIG.PLAYER.MAX_HP;
    this.maxHp = CONFIG.PLAYER.MAX_HP;
    this.stamina = CONFIG.PLAYER.MAX_STAMINA;
    this.gold = 0;
    this.level = 1;
    this.xp = 0;
    this.xpNext = 30;
    this.atk = 14;
    this.potions = 2;
    this.attackTimer = 0;    // 攻撃エフェクト残り時間
    this.attackCd = 0;
    this.invuln = 0;
    this.moving = false;
    this.running = false;
  }

  xpGain(v) {
    this.xp += v;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = Math.floor(this.xpNext * 1.35 + 10);
      this.maxHp += 12;
      this.hp = this.maxHp;
      this.atk += 3;
      return true; // レベルアップした
    }
    return false;
  }

  update(dt, input, world) {
    const C = CONFIG.PLAYER;
    let dx = 0, dy = 0;
    if (input.up) dy -= 1;
    if (input.down) dy += 1;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    this.moving = (dx !== 0 || dy !== 0);

    this.running = input.run && this.moving && this.stamina > 1;
    let speed = C.SPEED * (this.running ? C.RUN_MULT : 1);

    if (this.moving) {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      this.dir = Math.atan2(dy, dx);
      // 軸ごとに衝突判定(壁ずり)
      const nx = this.x + dx * speed * dt;
      if (world.isWalkablePx(nx + Math.sign(dx) * this.r * 0.7, this.y)) this.x = nx;
      const ny = this.y + dy * speed * dt;
      if (world.isWalkablePx(this.x, ny + Math.sign(dy) * this.r * 0.7)) this.y = ny;
    }

    // スタミナ
    if (this.running) this.stamina -= C.STAMINA_RUN_COST * dt;
    else this.stamina += C.STAMINA_REGEN * dt;
    this.stamina = Math.max(0, Math.min(C.MAX_STAMINA, this.stamina));

    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
  }

  tryAttack() {
    const C = CONFIG.PLAYER;
    if (this.attackCd > 0 || this.stamina < C.ATTACK_COST) return false;
    this.stamina -= C.ATTACK_COST;
    this.attackCd = C.ATTACK_CD;
    this.attackTimer = 0.18;
    return true;
  }

  usePotion() {
    if (this.potions <= 0 || this.hp >= this.maxHp) return false;
    this.potions--;
    this.hp = Math.min(this.maxHp, this.hp + 50);
    return true;
  }

  hurt(dmg) {
    if (this.invuln > 0) return false;
    this.hp -= dmg;
    this.invuln = CONFIG.PLAYER.INVULN;
    return true;
  }

  draw(ctx, cam, time) {
    const x = this.x - cam.x, y = this.y - cam.y;
    const blink = this.invuln > 0 && Math.floor(time * 12) % 2 === 0;

    // 影
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 10, 11, 5, 0, 0, 7); ctx.fill();

    if (!blink) {
      // 体
      ctx.fillStyle = '#3a6ea5';
      ctx.beginPath(); ctx.arc(x, y, this.r, 0, 7); ctx.fill();
      // 顔
      ctx.fillStyle = '#f1c9a0';
      ctx.beginPath(); ctx.arc(x, y - 4, 8, 0, 7); ctx.fill();
      // マント
      ctx.fillStyle = '#27496d';
      ctx.beginPath();
      ctx.arc(x, y, this.r, this.dir + Math.PI * 0.6, this.dir - Math.PI * 0.6);
      ctx.fill();
    }

    // 剣の振り
    if (this.attackTimer > 0) {
      const p = 1 - this.attackTimer / 0.18;
      const a0 = this.dir - CONFIG.PLAYER.ATTACK_ARC / 2;
      const a = a0 + CONFIG.PLAYER.ATTACK_ARC * p;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12);
      ctx.lineTo(x + Math.cos(a) * CONFIG.PLAYER.ATTACK_RANGE, y + Math.sin(a) * CONFIG.PLAYER.ATTACK_RANGE);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(160,220,255,0.35)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(x, y, CONFIG.PLAYER.ATTACK_RANGE * 0.8, a0, a);
      ctx.stroke();
    }
  }
}

class Enemy {
  constructor(type, x, y, hpMult = 1) {
    const t = CONFIG.ENEMY_TYPES[type];
    this.type = type;
    this.x = x; this.y = y;
    this.hp = t.hp * hpMult;
    this.maxHp = this.hp;
    this.dmg = t.dmg;
    this.speed = t.speed;
    this.range = t.range;
    this.color = t.color;
    this.r = t.r;
    this.xp = t.xp;
    this.gold = t.gold;
    this.hitCd = 0;
    this.wanderA = Math.random() * 7;
    this.wanderT = 0;
    this.flash = 0;
    this.isBoss = type === 'boss';
  }

  update(dt, player, world) {
    this.hitCd = Math.max(0, this.hitCd - dt);
    this.flash = Math.max(0, this.flash - dt);
    const dx = player.x - this.x, dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);

    let vx = 0, vy = 0;
    if (dist < this.range && dist > 1) {
      // 追跡
      vx = (dx / dist) * this.speed;
      vy = (dy / dist) * this.speed;
    } else {
      // 徘徊
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = 1 + Math.random() * 2.5;
        this.wanderA = Math.random() * Math.PI * 2;
      }
      vx = Math.cos(this.wanderA) * this.speed * 0.3;
      vy = Math.sin(this.wanderA) * this.speed * 0.3;
    }

    const nx = this.x + vx * dt;
    if (world.isWalkablePx(nx, this.y)) this.x = nx;
    const ny = this.y + vy * dt;
    if (world.isWalkablePx(this.x, ny)) this.y = ny;

    // 接触ダメージ
    if (dist < this.r + player.r && this.hitCd <= 0) {
      if (player.hurt(this.dmg)) {
        this.hitCd = 0.9;
        return { hitPlayer: true };
      }
    }
    return null;
  }

  draw(ctx, cam, time) {
    const x = this.x - cam.x, y = this.y - cam.y;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + this.r * 0.7, this.r * 0.9, this.r * 0.35, 0, 0, 7); ctx.fill();

    const wob = Math.sin(time * 6 + this.x * 0.01) * 2;
    ctx.fillStyle = this.flash > 0 ? '#ffffff' : this.color;
    ctx.beginPath();

    if (this.type === 'slime') {
      ctx.ellipse(x, y + wob * 0.5, this.r, this.r * 0.8 - wob * 0.5, 0, 0, 7);
    } else if (this.isBoss) {
      const pulse = 1 + Math.sin(time * 3) * 0.06;
      ctx.arc(x, y, this.r * pulse, 0, 7);
    } else {
      ctx.arc(x, y + wob * 0.3, this.r, 0, 7);
    }
    ctx.fill();

    // 目
    ctx.fillStyle = this.isBoss ? '#ff4d6d' : '#1c1c1c';
    ctx.beginPath();
    ctx.arc(x - this.r * 0.35, y - this.r * 0.2, this.isBoss ? 4 : 2.4, 0, 7);
    ctx.arc(x + this.r * 0.35, y - this.r * 0.2, this.isBoss ? 4 : 2.4, 0, 7);
    ctx.fill();

    // HPバー
    if (this.hp < this.maxHp) {
      const w = this.isBoss ? 60 : 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - w / 2, y - this.r - 12, w, 5);
      ctx.fillStyle = this.isBoss ? '#c44dff' : '#ff5b5b';
      ctx.fillRect(x - w / 2, y - this.r - 12, w * Math.max(0, this.hp / this.maxHp), 5);
    }
  }
}

class Particle {
  constructor(x, y, color, opts = {}) {
    this.x = x; this.y = y;
    const a = Math.random() * Math.PI * 2;
    const s = (opts.speed || 90) * (0.4 + Math.random() * 0.8);
    this.vx = Math.cos(a) * s;
    this.vy = Math.sin(a) * s - (opts.up || 0);
    this.life = this.maxLife = opts.life || 0.5;
    this.color = color;
    this.size = opts.size || 4;
    this.text = opts.text || null;
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 160 * dt;
    this.life -= dt;
    return this.life > 0;
  }
  draw(ctx, cam) {
    const t = this.life / this.maxLife;
    ctx.globalAlpha = t;
    if (this.text) {
      ctx.fillStyle = this.color;
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(this.text, this.x - cam.x, this.y - cam.y);
    } else {
      ctx.fillStyle = this.color;
      ctx.fillRect(this.x - cam.x, this.y - cam.y, this.size * t, this.size * t);
    }
    ctx.globalAlpha = 1;
  }
}
