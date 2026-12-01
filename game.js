(() => {
  'use strict';

  // 游戏基础配置
  const GRID_SIZE = 20;
  const LOGICAL_SIZE = 480;
  const CELL_SIZE = LOGICAL_SIZE / GRID_SIZE;
  const STORAGE_KEY = 'neon_snake_high_score_v1';
  const SKIN_STORAGE_KEY = 'neon_snake_skin_v1';
  const DEFAULT_SKIN_ID = 'neon-green';
  const VOLUME_STORAGE_KEY = 'neon_snake_volume_v1';
  const DEFAULT_VOLUME = 100;

  // 蛇配色方案（蛇头、蛇身渐变、霓虹发光与眼睛对比色）
  const SNAKE_SKINS = {
    'neon-green': {
      name: '霓虹绿',
      hueStart: 142,
      hueEnd: 174,
      saturation: 78,
      headLightness: 58,
      bodyLightnessStart: 50,
      bodyLightnessEnd: 36,
      headGlow: 'rgba(34, 197, 94, 0.58)',
      bodyGlow: 'rgba(16, 185, 129, 0.28)',
      eyeColor: '#052e16',
      accentText: '#4ade80',
    },
    'cyber-cyan': {
      name: '赛博青蓝',
      hueStart: 188,
      hueEnd: 224,
      saturation: 88,
      headLightness: 60,
      bodyLightnessStart: 54,
      bodyLightnessEnd: 40,
      headGlow: 'rgba(56, 189, 248, 0.62)',
      bodyGlow: 'rgba(59, 130, 246, 0.3)',
      eyeColor: '#082f49',
      accentText: '#38bdf8',
    },
    'flame-rose': {
      name: '烈焰玫红',
      hueStart: 342,
      hueEnd: 374,
      saturation: 86,
      headLightness: 60,
      bodyLightnessStart: 54,
      bodyLightnessEnd: 40,
      headGlow: 'rgba(244, 63, 94, 0.62)',
      bodyGlow: 'rgba(249, 115, 22, 0.28)',
      eyeColor: '#4c0519',
      accentText: '#fb7185',
    },
    'electric-violet': {
      name: '电光紫粉',
      hueStart: 272,
      hueEnd: 318,
      saturation: 84,
      headLightness: 64,
      bodyLightnessStart: 56,
      bodyLightnessEnd: 42,
      headGlow: 'rgba(192, 132, 252, 0.62)',
      bodyGlow: 'rgba(232, 121, 249, 0.3)',
      eyeColor: '#2e1065',
      accentText: '#c084fc',
    },
    'gilded-amber': {
      name: '鎏金琥珀',
      hueStart: 46,
      hueEnd: 22,
      saturation: 92,
      headLightness: 58,
      bodyLightnessStart: 52,
      bodyLightnessEnd: 38,
      headGlow: 'rgba(250, 204, 21, 0.62)',
      bodyGlow: 'rgba(245, 158, 11, 0.3)',
      eyeColor: '#451a03',
      accentText: '#facc15',
    },
  };

  // 不同难度对应的基础步进间隔（毫秒）与最快上限
  const DIFFICULTIES = {
    easy: { baseInterval: 165, minInterval: 95, stepDecay: 2 },
    normal: { baseInterval: 125, minInterval: 68, stepDecay: 2.2 },
    hard: { baseInterval: 88, minInterval: 48, stepDecay: 2.5 },
  };

  // 方向向量映射
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  // DOM 元素引用
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const highScoreEl = document.getElementById('high-score');
  const lengthEl = document.getElementById('length');
  const overlayEl = document.getElementById('overlay');
  const overlayTitleEl = document.getElementById('overlay-title');
  const overlayDescEl = document.getElementById('overlay-desc');
  const overlayStatsEl = document.getElementById('overlay-stats');
  const primaryBtn = document.getElementById('primary-btn');
  const restartBtn = document.getElementById('restart-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const quickRestartBtn = document.getElementById('quick-restart-btn');
  const difficultyButtons = document.querySelectorAll('#difficulty-group .seg-btn');
  const wallWrapCheckbox = document.getElementById('wall-wrap');
  const soundBtn = document.getElementById('sound-btn');
  const volumeSlider = document.getElementById('volume-slider');
  const skinButtons = document.querySelectorAll('#skin-group .skin-swatch');
  const skinNameEl = document.getElementById('skin-name');
  const dpadButtons = document.querySelectorAll('.dpad-btn');

  // 轻量级 Web Audio API 合成音效，无需外部音频文件
  const sound = (() => {
    let audioCtx = null;
    let enabled = true;

    function ensureContext() {
      if (!enabled) return null;
      if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
        }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playTone(freq, duration, type = 'sine', volume = 0.08, endFreq = null) {
      const level = (volume * state.volume) / 100;
      if (level === 0) return;
      const ac = ensureContext();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    return {
      get enabled() {
        return enabled;
      },
      toggle() {
        enabled = !enabled;
        return enabled;
      },
      eat() {
        playTone(520, 0.09, 'triangle', 0.09, 780);
      },
      bonus() {
        playTone(660, 0.1, 'sine', 0.1, 990);
        setTimeout(() => playTone(880, 0.14, 'triangle', 0.09, 1320), 70);
      },
      gameOver() {
        playTone(300, 0.28, 'sawtooth', 0.07, 90);
      },
    };
  })();

  // 游戏状态
  const state = {
    status: 'idle', // 'idle' | 'running' | 'paused' | 'gameover'
    difficulty: 'normal',
    wallWrap: false,
    skinId: loadSnakeSkin(),
    volume: loadVolume(),
    snake: [],
    prevSnake: [],
    direction: DIRECTIONS.right,
    directionQueue: [],
    food: null,
    bonusFood: null, // { x, y, remaining, duration }
    foodsEaten: 0,
    score: 0,
    highScore: loadHighScore(),
    particles: [],
    stepInterval: DIFFICULTIES.normal.baseInterval,
    accumulator: 0,
    lastFrameTime: 0,
  };

  // 初始化高 DPI 画布，保证在 Retina 屏幕下边缘锐利
  function setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_SIZE * dpr;
    canvas.height = LOGICAL_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function loadHighScore() {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  }

  function saveHighScore(value) {
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // 隐私模式下忽略存储失败
    }
  }

  function loadSnakeSkin() {
    try {
      const saved = localStorage.getItem(SKIN_STORAGE_KEY);
      return saved && Object.prototype.hasOwnProperty.call(SNAKE_SKINS, saved)
        ? saved
        : DEFAULT_SKIN_ID;
    } catch {
      return DEFAULT_SKIN_ID;
    }
  }

  function saveSnakeSkin(skinId) {
    try {
      localStorage.setItem(SKIN_STORAGE_KEY, skinId);
    } catch {
      // 隐私模式下忽略存储失败
    }
  }

  function loadVolume() {
    try {
      const saved = parseFloat(localStorage.getItem(VOLUME_STORAGE_KEY));
      return Number.isFinite(saved) ? Math.min(100, Math.max(0, saved)) : DEFAULT_VOLUME;
    } catch {
      return DEFAULT_VOLUME;
    }
  }

  function saveVolume(value) {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(value));
    } catch {}
  }

  function getCurrentSkin() {
    return SNAKE_SKINS[state.skinId] || SNAKE_SKINS[DEFAULT_SKIN_ID];
  }

  // 同步蛇配色选择器选中态与文字提示
  function updateSkinUI() {
    const skin = getCurrentSkin();
    skinButtons.forEach((btn) => {
      const isSelected = btn.dataset.skin === state.skinId;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });
    if (skinNameEl) {
      skinNameEl.textContent = skin.name;
      skinNameEl.style.color = skin.accentText;
    }
  }

  // 切换蛇配色、持久化并立即重绘画布
  function setSnakeSkin(skinId) {
    if (!Object.prototype.hasOwnProperty.call(SNAKE_SKINS, skinId)) return;
    state.skinId = skinId;
    saveSnakeSkin(skinId);
    updateSkinUI();
    renderScene(performance.now());
  }

  // 重置蛇、食物和计分
  function resetGameData() {
    const centerY = Math.floor(GRID_SIZE / 2);
    const startX = Math.floor(GRID_SIZE / 2) - 1;

    state.snake = [
      { x: startX, y: centerY },
      { x: startX - 1, y: centerY },
      { x: startX - 2, y: centerY },
    ];
    state.prevSnake = state.snake.map((seg) => ({ ...seg }));
    state.direction = DIRECTIONS.right;
    state.directionQueue = [];
    state.foodsEaten = 0;
    state.score = 0;
    state.bonusFood = null;
    state.particles = [];
    state.accumulator = 0;
    updateStepInterval();
    state.food = spawnFood();
    updateHud();
  }

  function updateStepInterval() {
    const cfg = DIFFICULTIES[state.difficulty];
    state.stepInterval = Math.max(
      cfg.minInterval,
      cfg.baseInterval - state.foodsEaten * cfg.stepDecay
    );
  }

  // 在未被蛇身和其它食物占据的空格随机生成食物
  function spawnFood(extraOccupied = []) {
    const occupied = new Set();
    for (const seg of state.snake) {
      occupied.add(`${seg.x},${seg.y}`);
    }
    if (state.food) {
      occupied.add(`${state.food.x},${state.food.y}`);
    }
    if (state.bonusFood) {
      occupied.add(`${state.bonusFood.x},${state.bonusFood.y}`);
    }
    for (const pos of extraOccupied) {
      occupied.add(`${pos.x},${pos.y}`);
    }

    const emptyCells = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (!occupied.has(`${x},${y}`)) {
          emptyCells.push({ x, y });
        }
      }
    }

    if (emptyCells.length === 0) return null;
    return emptyCells[Math.floor(Math.random() * emptyCells.length)];
  }

  function maybeSpawnBonusFood() {
    if (state.bonusFood) return;
    // 每吃 5 个普通食物生成一颗限时金色奖励食物
    if (state.foodsEaten > 0 && state.foodsEaten % 5 === 0) {
      const pos = spawnFood();
      if (pos) {
        const duration = 6500;
        state.bonusFood = {
          x: pos.x,
          y: pos.y,
          duration,
          remaining: duration,
        };
      }
    }
  }

  // 生成粒子爆发特效
  function spawnParticles(gridX, gridY, color, count = 14) {
    const cx = (gridX + 0.5) * CELL_SIZE;
    const cy = (gridY + 0.5) * CELL_SIZE;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 1.2 + Math.random() * 2.8;
      state.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.5,
        life: 1,
        decay: 0.025 + Math.random() * 0.02,
        color,
      });
    }
  }

  function updateParticles() {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life -= p.decay;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
  }

  // 方向队列：限制最多缓存 2 次转向，避免单步内快速连按导致掉头自撞
  function enqueueDirection(dirName) {
    const nextDir = DIRECTIONS[dirName];
    if (!nextDir) return;

    const lastPlanned =
      state.directionQueue.length > 0
        ? state.directionQueue[state.directionQueue.length - 1]
        : state.direction;

    // 禁止同向重复或直接反向
    if (nextDir.x === lastPlanned.x && nextDir.y === lastPlanned.y) return;
    if (nextDir.x === -lastPlanned.x && nextDir.y === -lastPlanned.y) return;

    if (state.directionQueue.length < 2) {
      state.directionQueue.push(nextDir);
    }
  }

  // 执行一步游戏逻辑
  function step() {
    state.prevSnake = state.snake.map((seg) => ({ ...seg }));

    if (state.directionQueue.length > 0) {
      state.direction = state.directionQueue.shift();
    }

    const head = state.snake[0];
    let nextX = head.x + state.direction.x;
    let nextY = head.y + state.direction.y;

    // 边界判定：穿墙或撞墙结束
    if (state.wallWrap) {
      nextX = (nextX + GRID_SIZE) % GRID_SIZE;
      nextY = (nextY + GRID_SIZE) % GRID_SIZE;
    } else if (nextX < 0 || nextX >= GRID_SIZE || nextY < 0 || nextY >= GRID_SIZE) {
      triggerGameOver('撞到墙壁了！');
      return;
    }

    const willEatNormal = state.food && nextX === state.food.x && nextY === state.food.y;
    const willEatBonus =
      state.bonusFood && nextX === state.bonusFood.x && nextY === state.bonusFood.y;

    // 判定是否撞到自己（若本步未变长，旧蛇尾会离开，不计入碰撞）
    const bodyCheckLength = willEatNormal ? state.snake.length : state.snake.length - 1;
    for (let i = 0; i < bodyCheckLength; i++) {
      if (state.snake[i].x === nextX && state.snake[i].y === nextY) {
        triggerGameOver('咬到自己的尾巴了！');
        return;
      }
    }

    // 前进
    state.snake.unshift({ x: nextX, y: nextY });

    if (willEatNormal) {
      state.foodsEaten += 1;
      addScore(10);
      sound.eat();
      spawnParticles(nextX, nextY, '#fb7185', 14);
      updateStepInterval();

      const nextFood = spawnFood();
      if (!nextFood) {
        // 地图已满，玩家通关
        state.food = null;
        triggerVictory();
        return;
      }
      state.food = nextFood;
      maybeSpawnBonusFood();
    } else {
      state.snake.pop();
    }

    if (willEatBonus) {
      addScore(30);
      sound.bonus();
      spawnParticles(nextX, nextY, '#facc15', 22);
      state.bonusFood = null;
    }

    updateHud();
  }

  function addScore(points) {
    state.score += points;
    if (state.score > state.highScore) {
      state.highScore = state.score;
      saveHighScore(state.highScore);
    }
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    highScoreEl.textContent = String(state.highScore);
    lengthEl.textContent = String(state.snake.length);
  }

  // 浮层与状态切换
  function showOverlay({ title, desc, stats = '', primaryText, showRestart = false }) {
    overlayTitleEl.textContent = title;
    overlayDescEl.textContent = desc;
    if (stats) {
      overlayStatsEl.textContent = stats;
      overlayStatsEl.classList.remove('hidden');
    } else {
      overlayStatsEl.classList.add('hidden');
    }
    primaryBtn.textContent = primaryText;
    restartBtn.classList.toggle('hidden', !showRestart);
    overlayEl.classList.add('visible');
  }

  function hideOverlay() {
    overlayEl.classList.remove('visible');
  }

  function startNewGame() {
    resetGameData();
    state.status = 'running';
    state.lastFrameTime = performance.now();
    pauseBtn.disabled = false;
    pauseBtn.textContent = '暂停';
    hideOverlay();
  }

  function togglePause() {
    if (state.status === 'running') {
      state.status = 'paused';
      pauseBtn.textContent = '继续';
      showOverlay({
        title: '游戏已暂停',
        desc: '休息一下，按空格键或点击按钮继续挑战。',
        primaryText: '继续游戏',
        showRestart: true,
      });
    } else if (state.status === 'paused') {
      state.status = 'running';
      state.lastFrameTime = performance.now();
      pauseBtn.textContent = '暂停';
      hideOverlay();
    }
  }

  function triggerGameOver(reason) {
    state.status = 'gameover';
    pauseBtn.disabled = true;
    pauseBtn.textContent = '暂停';
    sound.gameOver();
    if (state.snake[0]) {
      spawnParticles(state.snake[0].x, state.snake[0].y, '#f43f5e', 20);
    }
    showOverlay({
      title: '游戏结束',
      desc: reason,
      stats: `本次得分：${state.score} · 蛇身长度：${state.snake.length} · 最高分：${state.highScore}`,
      primaryText: '再来一局',
      showRestart: false,
    });
  }

  function triggerVictory() {
    state.status = 'gameover';
    pauseBtn.disabled = true;
    sound.bonus();
    showOverlay({
      title: '完美通关！',
      desc: '你已经占满了整个棋盘，太强了！',
      stats: `最终得分：${state.score} · 最高分：${state.highScore}`,
      primaryText: '再玩一次',
      showRestart: false,
    });
  }

  // 绘制圆角矩形工具函数
  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
    ctx.fill();
  }

  // 渲染棋盘网格
  function renderGrid() {
    ctx.fillStyle = '#0d1426';
    ctx.fillRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i++) {
      const pos = i * CELL_SIZE;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, LOGICAL_SIZE);
      ctx.moveTo(0, pos);
      ctx.lineTo(LOGICAL_SIZE, pos);
    }
    ctx.stroke();

    // 穿墙模式启用时在四边绘制柔和虚线提示
    if (state.wallWrap) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(1, 1, LOGICAL_SIZE - 2, LOGICAL_SIZE - 2);
      ctx.restore();
    }
  }

  // 渲染普通食物与限时金果
  function renderFoods(now) {
    if (state.food) {
      const pulse = 1 + Math.sin(now * 0.008) * 0.09;
      const cx = (state.food.x + 0.5) * CELL_SIZE;
      const cy = (state.food.y + 0.5) * CELL_SIZE;
      const radius = CELL_SIZE * 0.34 * pulse;

      ctx.save();
      ctx.shadowColor = 'rgba(244, 63, 94, 0.75)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 高光点
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(cx - radius * 0.3, cy - radius * 0.3, radius * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (state.bonusFood) {
      const ratio = Math.max(0, state.bonusFood.remaining / state.bonusFood.duration);
      const cx = (state.bonusFood.x + 0.5) * CELL_SIZE;
      const cy = (state.bonusFood.y + 0.5) * CELL_SIZE;
      const pulse = 1 + Math.sin(now * 0.015) * 0.12;
      const radius = CELL_SIZE * 0.36 * pulse;

      ctx.save();
      // 外圈倒计时进度环
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, CELL_SIZE * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      // 金色发光核心
      ctx.shadowColor = 'rgba(250, 204, 21, 0.9)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 计算平滑插值位置（跨屏穿墙时不插值，防止飞线）
  function interpolatePos(prev, curr, t) {
    if (!prev || Math.abs(curr.x - prev.x) > 1 || Math.abs(curr.y - prev.y) > 1) {
      return { x: curr.x, y: curr.y };
    }
    return {
      x: prev.x + (curr.x - prev.x) * t,
      y: prev.y + (curr.y - prev.y) * t,
    };
  }

  // 渲染蛇身与朝向眼睛
  function renderSnake(alpha) {
    const t = state.status === 'running' ? alpha : 1;
    const total = state.snake.length;
    const skin = getCurrentSkin();

    // 从尾巴向蛇头绘制，保证蛇头覆盖在最上层
    for (let i = total - 1; i >= 0; i--) {
      const curr = state.snake[i];
      const prev = state.prevSnake[i] || curr;
      const pos = interpolatePos(prev, curr, t);

      const ratio = total > 1 ? i / (total - 1) : 0;
      const padding = i === 0 ? 1.5 : 2.2 + ratio * 1.4;
      const x = pos.x * CELL_SIZE + padding;
      const y = pos.y * CELL_SIZE + padding;
      const size = CELL_SIZE - padding * 2;

      // 蛇头与蛇身跟随当前所选配色做色相与明度渐变
      const rawHue = skin.hueStart + (skin.hueEnd - skin.hueStart) * ratio;
      const hue = ((rawHue % 360) + 360) % 360;
      const lightness =
        i === 0
          ? skin.headLightness
          : skin.bodyLightnessStart +
            (skin.bodyLightnessEnd - skin.bodyLightnessStart) * ratio;

      ctx.save();
      if (i === 0) {
        ctx.shadowColor = skin.headGlow;
        ctx.shadowBlur = 15;
      } else {
        ctx.shadowColor = skin.bodyGlow;
        ctx.shadowBlur = Math.max(2, 7 * (1 - ratio * 0.65));
      }
      ctx.fillStyle = `hsl(${hue}, ${skin.saturation}%, ${lightness}%)`;
      drawRoundedRect(x, y, size, size, i === 0 ? 7 : 6);
      ctx.restore();

      // 绘制蛇头眼睛，随移动方向转动
      if (i === 0) {
        const cx = pos.x * CELL_SIZE + CELL_SIZE / 2;
        const cy = pos.y * CELL_SIZE + CELL_SIZE / 2;
        const dir = state.direction;
        const forwardOffset = CELL_SIZE * 0.16;
        const sideOffset = CELL_SIZE * 0.18;

        const eye1 = {
          x: cx + dir.x * forwardOffset - dir.y * sideOffset,
          y: cy + dir.y * forwardOffset + dir.x * sideOffset,
        };
        const eye2 = {
          x: cx + dir.x * forwardOffset + dir.y * sideOffset,
          y: cy + dir.y * forwardOffset - dir.x * sideOffset,
        };

        ctx.fillStyle = skin.eyeColor;
        for (const eye of [eye1, eye2]) {
          ctx.beginPath();
          ctx.arc(eye.x, eye.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function renderParticles() {
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 统一重绘当前画布场景（支持在任意状态下即时刷新）
  function renderScene(now = performance.now()) {
    const alpha = Math.min(1, state.accumulator / state.stepInterval);
    renderGrid();
    renderFoods(now);
    renderSnake(alpha);
    renderParticles();
  }

  // 主循环
  function loop(now) {
    if (!state.lastFrameTime) {
      state.lastFrameTime = now;
    }
    const delta = Math.min(now - state.lastFrameTime, 120);
    state.lastFrameTime = now;

    if (state.status === 'running') {
      if (state.bonusFood) {
        state.bonusFood.remaining -= delta;
        if (state.bonusFood.remaining <= 0) {
          state.bonusFood = null;
        }
      }
      state.accumulator += delta;
      while (state.accumulator >= state.stepInterval && state.status === 'running') {
        state.accumulator -= state.stepInterval;
        step();
      }
    }

    updateParticles();
    renderScene(now);

    requestAnimationFrame(loop);
  }

  // 键盘事件绑定
  function handleKeyDown(e) {
    const key = e.key.toLowerCase();
    const keyToDir = {
      arrowup: 'up',
      w: 'up',
      arrowdown: 'down',
      s: 'down',
      arrowleft: 'left',
      a: 'left',
      arrowright: 'right',
      d: 'right',
    };

    if (keyToDir[key]) {
      e.preventDefault();
      if (state.status === 'idle') {
        startNewGame();
      }
      if (state.status === 'running') {
        enqueueDirection(keyToDir[key]);
      }
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.status === 'idle' || state.status === 'gameover') {
        startNewGame();
      } else {
        togglePause();
      }
    } else if (key === 'p') {
      e.preventDefault();
      togglePause();
    } else if (key === 'r') {
      e.preventDefault();
      startNewGame();
    } else if (key === 'm') {
      e.preventDefault();
      toggleSoundUI();
    }
  }

  // 画布触屏滑动控制
  let touchStartX = 0;
  let touchStartY = 0;

  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  canvas.addEventListener(
    'touchend',
    (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      const threshold = 24;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;

      if (state.status === 'idle') {
        startNewGame();
      }
      if (state.status !== 'running') return;

      if (Math.abs(dx) > Math.abs(dy)) {
        enqueueDirection(dx > 0 ? 'right' : 'left');
      } else {
        enqueueDirection(dy > 0 ? 'down' : 'up');
      }
    },
    { passive: true }
  );

  function toggleSoundUI() {
    const isOn = sound.toggle();
    soundBtn.textContent = isOn ? '🔊 音效开' : '🔇 静音';
    soundBtn.setAttribute('aria-pressed', String(isOn));
  }

  // UI 控件绑定
  primaryBtn.addEventListener('click', () => {
    if (state.status === 'paused') {
      togglePause();
    } else {
      startNewGame();
    }
  });

  restartBtn.addEventListener('click', startNewGame);
  quickRestartBtn.addEventListener('click', startNewGame);
  pauseBtn.addEventListener('click', togglePause);
  soundBtn.addEventListener('click', toggleSoundUI);

  volumeSlider.addEventListener('input', () => {
    state.volume = Number(volumeSlider.value);
    saveVolume(state.volume);
  });

  difficultyButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      difficultyButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.difficulty = btn.dataset.difficulty;
      updateStepInterval();
    });
  });

  wallWrapCheckbox.addEventListener('change', () => {
    state.wallWrap = wallWrapCheckbox.checked;
    renderScene(performance.now());
  });

  skinButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setSnakeSkin(btn.dataset.skin);
    });
  });

  dpadButtons.forEach((btn) => {
    const triggerDir = (e) => {
      e.preventDefault();
      if (state.status === 'idle') {
        startNewGame();
      }
      if (state.status === 'running') {
        enqueueDirection(btn.dataset.dir);
      }
    };
    btn.addEventListener('pointerdown', triggerDir);
  });

  // 页面切到后台时自动暂停，防止切回时撞墙
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.status === 'running') {
      togglePause();
    }
  });

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', setupCanvas);

  // 初始化并启动渲染循环
  setupCanvas();
  resetGameData();
  updateSkinUI();
  volumeSlider.value = String(state.volume);
  renderScene(performance.now());
  requestAnimationFrame(loop);
})();
