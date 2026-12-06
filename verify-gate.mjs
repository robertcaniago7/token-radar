// Token Radar v3 (radar-4): local gate check. Fresh, written for this entry.
//
// Verifies an output directory against the bounty gates, so a failure is found
// here and not in front of the judge. It is the same shape the kit's check
// verifies, minus the parts only the kit can judge (transcripts, dossier bytes).
//
//   node verify-gate.mjs [out-dir]

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const out = process.argv[2] ?? 'out';
let failures = 0;
function fail(msg) {
  failures++;
  process.stderr.write(`FAIL: ${msg}\n`);
}
function ok(msg) {
  process.stdout.write(`ok: ${msg}\n`);
}

const boardRaw = await readFile(join(out, 'board.json'), 'utf8');
const board = JSON.parse(boardRaw).rows;
if (!Array.isArray(board) || board.length < 100 || board.length > 4000) fail(`board has ${board?.length} rows, needs 100-4000`);
else ok(`board has ${board.length} rows`);
const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
if (!ranks.every((r, i) => r === i + 1)) fail('ranks are not exactly 1..N');
else ok('ranks are exactly 1..N');
let mono = true;
for (let i = 1; i < board.length; i++) if (board[i].implied_value_usd > board[i - 1].implied_value_usd) mono = false;
if (!mono) fail('implied value rises with rank');
else ok('implied value never rises with rank');
if (board.length >= 2 && board[0].implied_value_usd === board[board.length - 1].implied_value_usd) fail('all rows share one implied value');
else ok('implied value varies across the board');
for (const r of board) {
  if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) fail(`${r.slug}: ${r.farm_steps?.length} farm steps`);
  for (const s of r.farm_steps ?? []) if (s.length < 20 || s.length > 600) fail(`${r.slug}: farm step of ${s.length} chars`);
  if (typeof r.launch_odds !== 'number' || r.launch_odds < 0 || r.launch_odds > 1) fail(`${r.slug}: launch odds ${r.launch_odds}`);
  if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) fail(`${r.slug}: implied value ${r.implied_value_usd}`);
  if (typeof r.edge !== 'string' || r.edge.trim().length < 20) fail(`${r.slug}: no edge sentence`);
}
ok('every row: 3-12 farm steps of 20-600 chars, odds in [0,1], positive implied value, edge sentence');

const dataRaw = await readFile(join(out, 'data.js'), 'utf8');
const data = JSON.parse(dataRaw.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const wlMissing = (data.watchlist ?? []).filter((s) => !board.some((r) => r.slug === s));
if (wlMissing.length > 0) fail(`watchlist missing from board: ${wlMissing.slice(0, 5).join(', ')}`);
else ok(`watchlist ${data.watchlist?.length}/${data.watchlist?.length} covered`);
if (data.ledger.ranked + data.ledger.live_token + data.ledger.excluded_pre_token !== data.ledger.total) fail('ledger lanes do not sum to the total');
else ok(`ledger: ${data.ledger.ranked} ranked + ${data.ledger.live_token} live-token + ${data.ledger.excluded_pre_token} excluded = ${data.ledger.total}`);
if (data.rows.length !== board.length) fail(`data.js has ${data.rows.length} rows, board.json has ${board.length}`);
else ok('data.js rows match board.json rows');

const dashFiles = await readdir(join(out, 'dashboard'));
let dashBytes = 0;
for (const f of dashFiles) dashBytes += (await stat(join(out, 'dashboard', f))).size;
if (dashFiles.length > 400) fail(`dashboard has ${dashFiles.length} files, max 400`);
else ok(`dashboard has ${dashFiles.length} files`);
if (dashBytes > 4 * 1024 * 1024) fail(`dashboard is ${dashBytes} bytes, max 4 MiB`);
else ok(`dashboard is ${dashBytes} bytes`);
if (dashBytes > 65_536) process.stdout.write(`note: dashboard source is ${dashBytes} bytes, over the 64 KiB dossier text cap — the judge reads it trimmed\n`);
else ok(`dashboard source is ${dashBytes} bytes, under the 64 KiB text cap`);

const shotFiles = (await readdir(join(out, 'screenshots'))).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
if (shotFiles.length < 3 || shotFiles.length > 4) fail(`screenshots: ${shotFiles.length} images, need 3-4`);
else ok(`screenshots: ${shotFiles.length} images`);
for (const f of shotFiles) {
  const size = (await stat(join(out, 'screenshots', f))).size;
  if (size > 524_288) fail(`screenshot ${f} is ${size} bytes, over 512 KiB`);
  else ok(`screenshot ${f} is ${size} bytes`);
}

const dossier = JSON.parse(await readFile(join(out, 'dossier.json'), 'utf8'));
if (dossier.schema !== 'makefun/dossier/v1') fail(`dossier schema is ${dossier.schema}`);
else ok(`dossier schema makefun/dossier/v1, cover ${dossier.cover}, ${dossier.images.length} images, text ${dossier.text.length} bytes`);
if (!Array.isArray(dossier.images) || dossier.images.length < 3 || dossier.images.length > 4) fail(`dossier has ${dossier.images?.length} images, need 3-4`);
if (typeof dossier.text !== 'string' || dossier.text.length > 65_536) fail(`dossier text is ${dossier.text?.length} bytes, over the 64 KiB cap`);
else ok(`dossier text ${dossier.text.length} bytes, under the 64 KiB cap`);

if (failures > 0) {
  process.stderr.write(`${failures} failure(s)\n`);
  process.exit(1);
}
process.stdout.write('all local gates pass\n');
