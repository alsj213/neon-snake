import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const ARTIFACTS = path.join(__dirname, 'artifacts');

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/home/liu/.npm-global/lib/node_modules/playwright');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pickPort() {
  return new Promise((res, rej) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
    s.on('error', rej);
  });
}

async function startServer() {
  const port = await pickPort();
  const proc = spawn(
    'python3',
    ['-m', 'http.server', String(port), '--directory', PROJECT_ROOT, '--bind', '127.0.0.1'],
    { stdio: 'ignore' }
  );
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 50 && !ready; i++) {
    try {
      const r = await fetch(`${base}/index.html`, { signal: AbortSignal.timeout(1000) });
      ready = r.ok;
    } catch {
      await sleep(100);
    }
  }
  if (!ready) throw new Error(`server on :${port} never became ready`);
  return { proc, base, port };
}

const PROBE = `(() => {
  const read = (test) => {
    const c = document.getElementById('game-canvas');
    const g = c.getContext('2d');
    const w = c.width, h = c.height;
    const d = g.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = d[i], gr = d[i+1], b = d[i+2], a = d[i+3];
      if (a > 0 && test(r, gr, b)) {
        count++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    return { minX, minY, maxX, maxY, count, cy: count ? (minY + maxY) / 2 : -1 };
  };
  window.__probe = {
    snake: () => read((r, g, b) => g > r + 30 && g > b + 20 && g > 60),
    food: () => read((r, g, b) => r > 180 && r > g + 40 && r > b + 40),
    bonus: () => read((r, g, b) => r > 200 && g > 170 && b < 90),
    ui: () => ({
      overlayVisible: document.getElementById('overlay').classList.contains('visible'),
      title: document.getElementById('overlay-title').textContent,
      stats: document.getElementById('overlay-stats').textContent,
      pauseText: document.getElementById('pause-btn').textContent,
      pauseDisabled: document.getElementById('pause-btn').disabled,
      score: document.getElementById('score').textContent,
      highScore: document.getElementById('high-score').textContent,
      length: document.getElementById('length').textContent,
      skinName: document.getElementById('skin-name').textContent,
      wrapChecked: document.getElementById('wall-wrap').checked,
      volume: document.getElementById('volume-slider').value,
      soundOn: document.getElementById('sound-btn').getAttribute('aria-pressed') === 'true'
    })
  };
  return 'ok';
})()`;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function makePage(browser, base) {
  const page = await browser.newPage({ viewport: { width: 560, height: 720 } });
  await page.goto(`${base}/index.html`, { waitUntil: 'load' });
  await page.evaluate(PROBE);
  return page;
}

const journeys = {
  async doctor(ctx) {
    const r = await fetch(`${ctx.base}/index.html`);
    ctx.check('D1', '服务返回 200', r.status === 200, `status=${r.status}`);
    const html = await r.text();
    ctx.check('D2', '页面包含游戏标题', html.includes('贪吃蛇'), '');
    ctx.check('D3', '服务进程存活', ctx.server.proc.exitCode === null, `pid=${ctx.server.proc.pid}`);
  },

  async 'start-move'(ctx) {
    const page = ctx.page;
    await page.click('#primary-btn');
    await sleep(80);
    const b0 = await page.evaluate('window.__probe.snake()');
    await sleep(400);
    const b1 = await page.evaluate('window.__probe.snake()');
    ctx.check(
      'S1',
      '开局后蛇在移动（包围盒 400ms 内变化）',
      !same([b0.minX, b0.minY, b0.maxX], [b1.minX, b1.minY, b1.maxX]),
      `dx=${b1.minX - b0.minX}px`
    );
    await page.keyboard.press('ArrowUp');
    const c0 = await page.evaluate('window.__probe.snake()');
    await sleep(250);
    const c1 = await page.evaluate('window.__probe.snake()');
    await sleep(250);
    const c2 = await page.evaluate('window.__probe.snake()');
    ctx.check('S2', '按 ↑ 后蛇向上移动（质心 y 递减）', c2.cy < c0.cy - 20, `cy ${Math.round(c0.cy)}→${Math.round(c2.cy)}`);
    ctx.check('S3', '三次采样中包围盒持续变化', !same(c0, c1) && !same(c1, c2), '');
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(PROBE);
    await page.click('#primary-btn');
    const over = await page
      .waitForFunction(
        () => document.getElementById('overlay').classList.contains('visible') &&
          document.getElementById('overlay-title').textContent === '游戏结束',
        { timeout: 4000 }
      )
      .then(() => true)
      .catch(() => false);
    ctx.check('S4', '不开穿墙时开局撞墙进入游戏结束浮层', over, '');
  },

  async 'eat-score'(ctx) {
    const page = ctx.page;
    await page.click('label.toggle');
    await page.click('#primary-btn');
    const start = Date.now();
    let dir = 'right';
    let headRow = 10;
    let foodRow = null;
    let ui = await page.evaluate('window.__probe.ui()');
    while (ui.score === '0' && Date.now() - start < 15000) {
      const probe = await page.evaluate(
        `(() => { const f = window.__probe.food(); const s = window.__probe.snake();
          return { hasFood: f.count > 20, foodRow: Math.floor(f.cy / 24), s }; })()`
      );
      if (probe.hasFood) {
        foodRow = probe.foodRow;
        headRow =
          dir === 'up'
            ? Math.floor(probe.s.minY / 24)
            : dir === 'down'
              ? Math.floor(probe.s.maxY / 24)
              : Math.floor(probe.s.cy / 24);
        const diff = foodRow - headRow;
        if (diff < 0) {
          await page.keyboard.press('ArrowUp');
          dir = 'up';
        } else if (diff > 0) {
          await page.keyboard.press('ArrowDown');
          dir = 'down';
        } else {
          await page.keyboard.press('ArrowRight');
          dir = 'right';
        }
      }
      await sleep(60);
      ui = await page.evaluate('window.__probe.ui()');
    }
    ctx.check(
      'E1',
      '转向策略使蛇在 15s 内吃到食物',
      ui.score !== '0',
      `耗时 ${Math.round((Date.now() - start) / 100) / 10}s, head=${headRow}, food=${foodRow}, dir=${dir}`
    );
    ctx.check('E2', 'HUD 得分 +10', ui.score === '10', `score=${ui.score}`);
    ctx.check('E3', '蛇身长度 3→4', ui.length === '4', `length=${ui.length}`);
    ctx.check('E4', '最高分同步更新', Number(ui.highScore) >= 10, `high=${ui.highScore}`);
    await page.screenshot({ path: ctx.artifact('eat.png') });
  },

  async pause(ctx) {
    const page = ctx.page;
    await page.click('label.toggle');
    await page.click('#primary-btn');
    await sleep(150);
    const pre = await page.evaluate('window.__probe.ui()');
    await page.keyboard.press('p');
    await sleep(150);
    const paused = await page.evaluate('window.__probe.ui()');
    ctx.check(
      'P1',
      '按 P 出现暂停浮层且按钮变「继续」',
      paused.overlayVisible && paused.title === '游戏已暂停' && paused.pauseText === '继续',
      ''
    );
    const f0 = await page.evaluate('window.__probe.snake()');
    await sleep(700);
    const f1 = await page.evaluate('window.__probe.snake()');
    ctx.check('P2', '暂停期间包围盒 700ms 逐字节冻结', same(f0, f1), JSON.stringify(f0));
    await page.screenshot({ path: ctx.artifact('paused.png') });
    await page.keyboard.press('p');
    const r0 = await page.evaluate('window.__probe.snake()');
    const rUi = await page.evaluate('window.__probe.ui()');
    ctx.check('P3', '恢复瞬间蛇位置与暂停时一致', same(r0, f1), '');
    ctx.check('P4', '恢复后浮层隐藏、按钮变「暂停」', !rUi.overlayVisible && rUi.pauseText === '暂停', '');
    ctx.check('P5', '恢复后循环继续推进', await (async () => {
      const a = await page.evaluate('window.__probe.snake()');
      await sleep(400);
      const b = await page.evaluate('window.__probe.snake()');
      return !same(a, b);
    })(), '');
    ctx.check(
      'P6',
      '得分与长度跨暂停保持',
      rUi.score === pre.score && rUi.length === pre.length,
      `score ${pre.score}→${rUi.score}, length ${pre.length}→${rUi.length}`
    );
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(PROBE);
    const idleBefore = await page.evaluate('window.__probe.ui()');
    await page.keyboard.press('p');
    await sleep(200);
    const idleAfter = await page.evaluate('window.__probe.ui()');
    ctx.check(
      'P7',
      'idle 状态按 P 为无操作（不启动游戏）',
      idleBefore.overlayVisible &&
        idleAfter.overlayVisible &&
        idleAfter.title === '准备开始' &&
        idleAfter.pauseDisabled,
      ''
    );
  },

  async persist(ctx) {
    const page = ctx.page;
    await page.click('[data-skin="cyber-cyan"]');
    await sleep(120);
    let ui = await page.evaluate('window.__probe.ui()');
    ctx.check('C1', '点击青蓝色块后提示文字更新', ui.skinName === '赛博青蓝', `skin=${ui.skinName}`);
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(PROBE);
    ui = await page.evaluate('window.__probe.ui()');
    ctx.check('C2', '刷新后皮肤从 localStorage 恢复', ui.skinName === '赛博青蓝', `skin=${ui.skinName}`);
    await page.click('label.toggle');
    await sleep(100);
    const checked = await page.evaluate('window.__probe.ui()');
    ctx.check('C3', '穿墙开关点击生效', checked.wrapChecked === true, '');
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(PROBE);
    const after = await page.evaluate('window.__probe.ui()');
    ctx.check('C4', '刷新后穿墙复位（设计如此，不持久化）', after.wrapChecked === false, `checked=${after.wrapChecked}`);
    await page.screenshot({ path: ctx.artifact('persist.png') });
  },

  async volume(ctx) {
    const page = ctx.page;
    const ui = () => page.evaluate('window.__probe.ui()');
    const storedVolume = () => page.evaluate("localStorage.getItem('neon_snake_volume_v1')");
    const attrs = await page.evaluate(() => {
      const el = document.getElementById('volume-slider');
      return el ? `${el.type} ${el.min}..${el.max} step=${el.step}` : 'missing';
    });
    const expected = 'range 0..100 step=5';
    ctx.check('V1', '工具栏存在 #volume-slider（range 0-100，步进 5）', attrs === expected, attrs);
    if (attrs !== expected) return;

    const fresh = await ui();
    ctx.check('V2', '全新存档时滑块为默认值 100', fresh.volume === '100', `value=${fresh.volume}`);

    const box = await page.locator('#volume-slider').boundingBox();
    const thumbWidth = 16;
    const trackX = (ratio) => box.x + thumbWidth / 2 + (box.width - thumbWidth) * ratio;
    const y = box.y + box.height / 2;
    await page.mouse.move(trackX(1), y);
    await page.mouse.down();
    await page.mouse.move(trackX(0.4), y, { steps: 8 });
    await page.mouse.up();

    const dragged = await ui();
    ctx.check('V3', '真实鼠标把滑块拖到轨道 40% 处，滑块值为 40', dragged.volume === '40', `value=${dragged.volume}`);
    const stored = await storedVolume();
    ctx.check('V4', '拖动后 localStorage 写入 "40"', stored === '40', `stored=${stored}`);

    await page.reload({ waitUntil: 'load' });
    await page.evaluate(PROBE);
    const restored = await ui();
    ctx.check('V5', '刷新后滑块恢复为 40', restored.volume === '40', `value=${restored.volume}`);

    await page.keyboard.press('m');
    const muted = await ui();
    await page.keyboard.press('m');
    const unmuted = await ui();
    ctx.check(
      'V6',
      '按 M 切换静音时滑块保持 40（静音与音量互不影响）',
      muted.soundOn === false && muted.volume === '40' && unmuted.soundOn === true && unmuted.volume === '40',
      `soundOn ${muted.soundOn}→${unmuted.soundOn}, value=${unmuted.volume}`
    );
    await page.screenshot({ path: ctx.artifact('volume.png') });

    const clampedCases = [
      ['-5', '0'],
      ['150', '100'],
      ['', '100'],
      ['abc', '100'],
    ];
    for (const [i, [seeded, expectedVolume]] of clampedCases.entries()) {
      await page.evaluate((v) => localStorage.setItem('neon_snake_volume_v1', v), seeded);
      await page.reload({ waitUntil: 'load' });
      await page.evaluate(PROBE);
      const clamped = await ui();
      ctx.check(
        `V${7 + i}`,
        `存储值为 ${JSON.stringify(seeded)} 时滑块为 ${expectedVolume}`,
        clamped.volume === expectedVolume,
        `value=${clamped.volume}`
      );
    }
  },
};

const journeyName = process.argv[2];
if (!journeyName || !journeys[journeyName]) {
  console.error('usage: node verify.mjs <doctor|start-move|eat-score|pause|persist|volume>');
  process.exit(2);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(ARTIFACTS, `${stamp}-${journeyName}`);
fs.mkdirSync(outDir, { recursive: true });
const checks = [];
const ctx = {
  base: '',
  server: null,
  page: null,
  check(id, desc, pass, detail) {
    checks.push({ id, desc, pass: Boolean(pass), detail: String(detail) });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${desc}${detail ? `  [${detail}]` : ''}`);
  },
  artifact(name) {
    return path.join(outDir, name);
  },
};

let browser = null;
let exitCode = 0;
try {
  if (journeyName === 'doctor') {
    const server = await startServer();
    ctx.server = server;
    ctx.base = server.base;
    await journeys.doctor(ctx);
  } else {
    const server = await startServer();
    ctx.server = server;
    ctx.base = server.base;
    try {
      browser = await playwright.chromium.launch({ headless: true });
    } catch {
      browser = await playwright.chromium.launch({
        headless: true,
        executablePath:
          '/home/liu/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
      });
    }
    ctx.page = await makePage(browser, ctx.base);
    await journeys[journeyName](ctx);
  }
} catch (err) {
  ctx.check('X0', 'journey 执行中断', false, String(err && err.message ? err.message : err));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (ctx.server && ctx.server.proc.exitCode === null) {
    ctx.server.proc.kill('SIGTERM');
    await sleep(200);
    if (ctx.server.proc.exitCode === null) ctx.server.proc.kill('SIGKILL');
  }
  const passed = checks.filter((c) => c.pass).length;
  exitCode = checks.length > 0 && passed === checks.length ? 0 : 1;
  const evidence = {
    journey: journeyName,
    origin: ctx.base || null,
    startedAt: stamp,
    passed,
    total: checks.length,
    exitCode,
    checks,
  };
  fs.writeFileSync(path.join(outDir, 'evidence.json'), JSON.stringify(evidence, null, 2));
  console.log(`SUMMARY ${passed}/${total(checks)}  evidence: ${path.join(outDir, 'evidence.json')}`);
}
function total(list) {
  return list.length;
}
process.exit(exitCode);
