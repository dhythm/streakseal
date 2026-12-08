import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const host = '127.0.0.1';
const supporter = 'テスト応援者';

async function freePort() {
  const socket = createServer();
  socket.listen(0, host);
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function waitForServer(server, url) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    assert(
      server.exitCode === null && !server.signalCode,
      '開発サーバーが終了しました',
    );
    const response = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (response?.ok) return;
    await delay(300);
  }
  throw new Error(`開発サーバーの起動待ちがタイムアウトしました: ${url}`);
}

function signalGroup(pid, signal) {
  try {
    return process.kill(-pid, signal);
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

async function stopServer(pid) {
  if (!pid || !signalGroup(pid, 'SIGTERM')) return;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && signalGroup(pid, 0)) await delay(100);
  signalGroup(pid, 'SIGKILL');
}

const button = (scope, name) =>
  scope.getByRole('button', { name, exact: true });
const text = (scope, value) => scope.getByText(value, { exact: true });

async function login(page, name) {
  await button(page.getByRole('banner'), 'ログイン').click();
  const dialog = page.getByRole('dialog', { name: 'ログイン' });
  await dialog.getByLabel('Google').check();
  await dialog.getByLabel('表示名').fill(name);
  await button(dialog, 'ログインする').click();
  await text(page, 'ログインしました').waitFor();
  await text(page.getByRole('banner'), `${name}さん`).waitFor();
}

async function logout(page) {
  await button(page.getByRole('banner'), 'ログアウト').click();
  await text(page, 'ログアウトしました').waitFor();
}

async function balance(page, ticket) {
  const count = await page
    .locator(`#balances .stub-${ticket} strong`)
    .innerText();
  assert.match(count, /^\d+$/);
  return Number(count);
}

async function scenario(page, url, step) {
  const nav = page.getByRole('navigation', { name: 'メインナビゲーション' });
  await step('login', async () => {
    await page.goto(url);
    await text(page, '+0日').waitFor();
    await login(page, '自分');
  });

  await step('checkin', async () => {
    const before = await balance(page, 'spin');
    await page.locator('#habits [data-check="run"]').click();
    await text(page, 'チェックインしました。ガチャが回せます').waitFor();
    assert.equal(await balance(page, 'spin'), before + 1);
  });

  await step('gacha', async () => {
    const prizes = {
      freeze: 'お休み券',
      advance: '前倒しクリア券',
      hint: 'ヒント券',
      spin: 'もう一回',
    };
    const before = {};
    for (const ticket of Object.keys(prizes))
      before[ticket] = await balance(page, ticket);
    await button(page, 'ガチャを回す').click();
    await text(page, '抽選しました').waitFor();
    const result = await page.locator('#spinResult strong').innerText();
    const winner = Object.keys(prizes).find(
      (ticket) => result === `${prizes[ticket]}！`,
    );
    assert.ok(winner, `想定外のガチャ結果: ${result}`);
    for (const ticket of Object.keys(prizes)) {
      assert.equal(
        await balance(page, ticket),
        before[ticket] - Number(ticket === 'spin') + Number(ticket === winner),
        prizes[ticket],
      );
    }
    await text(
      page.locator('#ticketLog'),
      winner === 'spin' ? 'ガチャでもう一回' : 'ガチャで当選',
    ).waitFor();
  });

  await step('capsule', async () => {
    await nav.getByRole('link', { name: 'カプセル', exact: true }).click();
    const capsule = page.locator('#capsule-letter-a');
    const body =
      '最初の一歩を覚えていますか。今日まで走り続けた自分を、思いきり褒めてあげよう。';
    await text(capsule, '封印中').waitFor();
    assert.equal(await text(page, body).count(), 0);
    await button(
      page.getByRole('region', { name: 'デモ時計' }),
      '+1日',
    ).click();
    await page
      .locator('#offset')
      .filter({ hasText: /^\+1日$/ })
      .waitFor();
    await text(capsule, '開封できます').waitFor();
    await button(capsule, 'カプセルを開封').click();
    await text(page.locator('#memory-letter-a'), body).waitFor();
  });

  await step('discover', async () => {
    await logout(page);
    await login(page, supporter);
    await nav.getByRole('link', { name: 'みんなの挑戦' }).click();
    const challenge = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: '筋トレ', exact: true }),
    });
    await button(challenge, '応援する').click();
    await button(challenge, '応援済み').waitFor();
    await challenge.getByRole('link', { name: 'ケンジ' }).click();
    await page
      .getByRole('heading', { name: 'ケンジさんのプロフィール' })
      .waitFor();
    await button(page, 'フォローする').click();
    await page
      .getByRole('button', { name: 'フォロー中', pressed: true })
      .waitFor();
  });

  await step('notifications', async () => {
    await logout(page);
    await login(page, 'ケンジ');
    await nav.getByRole('link', { name: /^通知/ }).click();
    await page.getByRole('heading', { name: '通知センター' }).waitFor();
    for (const message of [
      '「筋トレ」を応援しました',
      'あなたをフォローしました',
    ]) {
      await page
        .getByRole('listitem')
        .filter({ hasText: `${supporter}さんが${message}` })
        .waitFor();
    }
  });
}

const port = await freePort();
const url = `http://${host}:${port}`;
const dataDir = await mkdtemp(join(tmpdir(), 'streakseal-e2e-'));
let server, browser;
const interrupt = () => {
  if (server?.pid) signalGroup(server.pid, 'SIGTERM');
  process.exitCode = 1;
};
try {
  server = spawn(
    'npm',
    ['run', 'dev', '--', '--hostname', host, '--port', String(port)],
    {
      env: { ...process.env, STREAKSEAL_DATA_DIR: dataDir },
      stdio: 'inherit',
      detached: true,
    },
  );
  await once(server, 'spawn');
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  await waitForServer(server, url);
  browser = await chromium.launch();
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  // 開発サーバーの初回コンパイルが遅い環境でも耐えるよう長めに取る
  page.setDefaultTimeout(120_000);
  await scenario(page, url, async (name, run) => {
    console.log(`E2E: ${name}`);
    try {
      await run();
    } catch (error) {
      await mkdir('e2e/failures', { recursive: true });
      const path = `e2e/failures/${name}-${Date.now()}.png`;
      try {
        await page.screenshot({ path, fullPage: true, timeout: 10_000 });
        console.error(`スクリーンショット: ${path}`);
      } catch (captureError) {
        console.error('スクリーンショットを保存できませんでした', captureError);
      }
      throw error;
    }
  });
} finally {
  try {
    await browser?.close();
  } finally {
    await stopServer(server?.pid);
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    await rm(dataDir, { recursive: true, force: true });
  }
}
