// main.js — ゲームループと統合
'use strict';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(CONFIG.SEED);
    const sp = this.world.spawnPoint();
    this.player = new Player(sp.x, sp.y);
    this.enemies = [];
    this.particles = [];
    this.quest = new QuestLog();
    this.ui = new UI();
    this.cam = { x: 0, y: 0 };
    this.timeOfDay = 0.3;     // 0=深夜 0.5=正午
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.state = 'title';     // title | play | dead | clear
    this.input = { up: false, down: false, left: false, right: false, run: false };
    this.spawnRng = mulberry32(CONFIG.SEED ^ 0xCAFE);

    this._bindInput();
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this.ui.buildMinimap(this.world);

    this.last = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  _resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  // ---- 入力 ----
  _bindInput() {
    const map = {
      KeyW: 'up', ArrowUp: 'up',
      KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      ShiftLeft: 'run', ShiftRight: 'run',
    };
    window.addEventListener('keydown', (e) => {
      if (map[e.code]) { this.input[map[e.code]] = true; e.preventDefault(); }
      if (this.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        this.start(); return;
      }
      if (this.state === 'dead' || this.state === 'clear') {
        if (e.code === 'Enter') { SaveSystem.clear(); location.reload(); }
        return;
      }
      if (this.state !== 'play') return;
      if (e.code === 'Space') { this._attack(); e.preventDefault(); }
      if (e.code === 'KeyE') this._interact();
      if (e.code === 'KeyQ') {
        if (this.player.usePotion()) {
          this.ui.toast('🧪 ポーションを使った(+50 HP)');
          this._burst(this.player.x, this.player.y, '#6ee36e', 10);
        }
      }
      if (e.code === 'F5') { e.preventDefault(); SaveSystem.save(this); this.ui.toast('💾 セーブしました'); }
      if (e.code === 'F9') {
        e.preventDefault();
        if (SaveSystem.apply(this, SaveSystem.load())) this.ui.toast('📂 ロードしました');
        else this.ui.toast('セーブデータがありません');
      }
    });
    window.addEventListener('keyup', (e) => {
      if (map[e.code]) this.input[map[e.code]] = false;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state === 'title') { this.start(); return; }
      if (this.state !== 'play') return;
      // クリック方向を向いて攻撃
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left + this.cam.x;
      const my = e.clientY - rect.top + this.cam.y;
      this.player.dir = Math.atan2(my - this.player.y, mx - this.player.x);
      this._attack();
    });
  }

  start() {
    this.state = 'play';
    const data = SaveSystem.load();
    if (data && SaveSystem.apply(this, data)) {
      this.ui.toast('📂 前回の冒険を再開しました');
    } else {
      this.ui.toast('🌍 テラ・インコグニタへようこそ。祠を探して解放せよ!');
    }
  }

  // ---- アクション ----
  _attack() {
    if (!this.player.tryAttack()) return;
    const P = CONFIG.PLAYER;
    for (const en of this.enemies) {
      const dx = en.x - this.player.x, dy = en.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > P.ATTACK_RANGE + en.r) continue;
      let da = Math.atan2(dy, dx) - this.player.dir;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > P.ATTACK_ARC / 2 + 0.25) continue;

      const dmg = this.player.atk + Math.floor(Math.random() * 6);
      en.hp -= dmg;
      en.flash = 0.1;
      // ノックバック
      const kb = en.isBoss ? 6 : 22;
      const nx = en.x + (dx / dist) * kb, ny = en.y + (dy / dist) * kb;
      if (this.world.isWalkablePx(nx, ny)) { en.x = nx; en.y = ny; }
      this.particles.push(new Particle(en.x, en.y - 16, '#ffd966', { text: `${dmg}`, life: 0.7, speed: 30, up: 60 }));
      this._burst(en.x, en.y, '#ff8a8a', 6);
      if (en.hp <= 0) this._kill(en);
    }
  }

  _kill(en) {
    this.enemies = this.enemies.filter(e => e !== en);
    this.quest.kills++;
    const gold = en.gold[0] + Math.floor(Math.random() * (en.gold[1] - en.gold[0] + 1));
    this.player.gold += gold;
    this._burst(en.x, en.y, en.color, 14);
    this.particles.push(new Particle(en.x, en.y - 14, '#ffd966', { text: `+${gold}💰`, life: 0.9, speed: 20, up: 60 }));
    if (this.player.xpGain(en.xp)) {
      this.ui.toast(`✨ レベルアップ! Lv.${this.player.level}(HP全回復)`);
      this._burst(this.player.x, this.player.y, '#7ec8ff', 24);
    }
    if (Math.random() < 0.12) {
      this.player.potions++;
      this.ui.toast('🧪 ポーションを拾った');
    }
    if (en.isBoss) {
      this.quest.bossDefeated = true;
      this.state = 'clear';
      SaveSystem.clear();
    }
  }

  _interact() {
    const T = CONFIG.TILE;
    const px = this.player.x, py = this.player.y;
    // 祠
    for (const s of this.world.shrines) {
      if (s.activated) continue;
      if (Math.hypot(s.tx * T + T / 2 - px, s.ty * T + T / 2 - py) < 70) {
        s.activated = true;
        this.quest.shrinesDone++;
        this.player.maxHp += 15;
        this.player.hp = this.player.maxHp;
        this._burst(px, py, '#46c8ff', 30);
        this.ui.toast(`🔥 祠を解放した!(${this.quest.shrinesDone}/${CONFIG.SHRINE_COUNT}) 最大HP+15`);
        if (this.quest.shrinesDone >= CONFIG.SHRINE_COUNT && !this.quest.bossSpawned) {
          this._spawnBoss();
        }
        SaveSystem.save(this);
        return;
      }
    }
    // 宝箱
    for (const c of this.world.chests) {
      if (c.opened) continue;
      if (Math.hypot(c.tx * T + T / 2 - px, c.ty * T + T / 2 - py) < 55) {
        c.opened = true;
        this.quest.chestsOpened++;
        const roll = Math.random();
        if (roll < 0.5) {
          const g = 10 + Math.floor(Math.random() * 30);
          this.player.gold += g;
          this.ui.toast(`📦 宝箱から ${g} ゴールドを手に入れた!`);
        } else if (roll < 0.85) {
          this.player.potions++;
          this.ui.toast('📦 宝箱からポーションを手に入れた!');
        } else {
          this.player.atk += 2;
          this.ui.toast('📦 古代の砥石を発見! 攻撃力+2');
        }
        this._burst(px, py, '#ffd966', 16);
        return;
      }
    }
  }

  _spawnBoss() {
    this.quest.bossSpawned = true;
    const T = CONFIG.TILE;
    const b = new Enemy('boss', this.world.ruin.tx * T + T / 2, this.world.ruin.ty * T + T / 2);
    this.enemies.push(b);
    this.ui.toast('⚡ 大地が震える…… 古代遺跡に「深淵の番人」が目覚めた!', 6);
  }

  _burst(x, y, color, n) {
    for (let i = 0; i < n; i++) this.particles.push(new Particle(x, y, color));
  }

  // ---- 敵スポーン ----
  _trySpawn(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0 || this.enemies.length >= CONFIG.MAX_ENEMIES) return;
    this.spawnTimer = CONFIG.SPAWN_INTERVAL;

    const [rMin, rMax] = CONFIG.SPAWN_RADIUS;
    const a = this.spawnRng() * Math.PI * 2;
    const d = rMin + this.spawnRng() * (rMax - rMin);
    const x = this.player.x + Math.cos(a) * d;
    const y = this.player.y + Math.sin(a) * d;
    if (!this.world.isWalkablePx(x, y)) return;

    const biome = this.world.biomeAt(Math.floor(x / CONFIG.TILE), Math.floor(y / CONFIG.TILE));
    const table = CONFIG.BIOME_SPAWN[biome];
    if (!table) return;
    const type = table[Math.floor(this.spawnRng() * table.length)];
    // 夜は強化
    const night = (this.timeOfDay < 0.25 || this.timeOfDay > 0.75);
    this.enemies.push(new Enemy(type, x, y, night ? 1.4 : 1));
  }

  // ---- メインループ ----
  _frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;

    if (this.state === 'play') this._update(dt);
    this._render();

    requestAnimationFrame((t) => this._frame(t));
  }

  _update(dt) {
    this.timeOfDay = (this.timeOfDay + dt / CONFIG.DAY_LENGTH) % 1;
    this.player.update(dt, this.input, this.world);
    this._trySpawn(dt);

    for (const en of this.enemies) {
      const r = en.update(dt, this.player, this.world);
      if (r && r.hitPlayer) {
        this._burst(this.player.x, this.player.y, '#ff5b5b', 8);
        if (this.player.hp <= 0) {
          this.state = 'dead';
        }
      }
    }
    // 遠すぎる敵を消す(ボス以外)
    this.enemies = this.enemies.filter(en =>
      en.isBoss || Math.hypot(en.x - this.player.x, en.y - this.player.y) < CONFIG.DESPAWN_DIST);

    this.particles = this.particles.filter(p => p.update(dt));
    this.ui.update(dt);

    // カメラ追従
    const W = this.canvas.width, H = this.canvas.height;
    this.cam.x += (this.player.x - W / 2 - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (this.player.y - H / 2 - this.cam.y) * Math.min(1, dt * 6);
  }

  _render() {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;

    this.world.draw(ctx, this.cam, W, H);
    this.world.drawLandmarks(ctx, this.cam, W, H, this.elapsed);

    // y座標順に描画(奥行き)
    const ents = [...this.enemies, this.player].sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw(ctx, this.cam, this.elapsed);

    for (const p of this.particles) p.draw(ctx, this.cam);

    // 昼夜の照明オーバーレイ
    const t = this.timeOfDay;
    let dark = 0;
    if (t < 0.22) dark = 0.62 * (1 - t / 0.22 * 0.4);
    else if (t < 0.3) dark = 0.4 * (1 - (t - 0.22) / 0.08);
    else if (t > 0.78) dark = Math.min(0.62, (t - 0.78) / 0.12 * 0.62);
    else if (t > 0.7) dark = (t - 0.7) / 0.08 * 0.25;
    if (dark > 0.01) {
      // プレイヤー周辺だけ明るい放射グラデーション
      const px = this.player.x - this.cam.x, py = this.player.y - this.cam.y;
      const g = ctx.createRadialGradient(px, py, 60, px, py, 380);
      g.addColorStop(0, `rgba(8,10,30,${dark * 0.25})`);
      g.addColorStop(1, `rgba(8,10,30,${dark})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // UI
    if (this.state === 'play') {
      this.ui.draw(ctx, this, W, H);
    } else if (this.state === 'title') {
      this.ui.drawOverlayScreen(ctx, W, H,
        'TERRA INCOGNITA',
        'Enter / クリックで冒険を始める — 5つの祠を解放し、深淵の番人を倒せ',
        '#ffd966');
    } else if (this.state === 'dead') {
      this.ui.drawOverlayScreen(ctx, W, H,
        'YOU DIED',
        'Enterで最初からやり直す',
        '#e25555');
    } else if (this.state === 'clear') {
      this.ui.drawOverlayScreen(ctx, W, H,
        'WORLD SAVED!',
        `討伐数 ${this.quest.kills} / 宝箱 ${this.quest.chestsOpened} / Lv.${this.player.level} — Enterで新たな冒険へ`,
        '#46c8ff');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game(document.getElementById('game'));
});
