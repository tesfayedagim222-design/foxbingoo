import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  PUBLIC_HTTPS_URL,
  WEBAPP_URL,
  sanitizePublicHttpsUrl,
  createBotAdminService,
  isAdminTelegramConfigured,
  isAuthorizedSuperAdmin,
} from './telegram-admin-bot.js';

try {
  await import('dotenv/config');
} catch {
  // Continue safely if dotenv is not installed
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_PLAYERS = 300;
const MAX_CARTELLAS_PER_PLAYER = 3;
const INTERMISSION_SECONDS = 45;
const AUTO_DRAW_MS = 3500;
const TOTAL_CARTELLAS = 300;
const DERASH_PAYOUT_RATE = 0.8; // 80% of total placed stakes (20% house fee)
const FREE_CELL_INDEX = 12;
const ALLOWED_STAKES = new Set([10, 25, 50]);
const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'];

const BOT_WINNER_NAMES = [
  'Abebe K.',
  'Sara T.',
  'Dawit M.',
  'Hana G.',
  'Yonas B.',
  'Mekdes A.',
  'Bereket S.',
  'Tigist D.',
  'Robel H.',
  'Selam W.',
  'Chala N.',
  'Bontu K.',
];

/* --------------------------------------------------------------------------
   Static File Serving (Frontend + PWA Assets)
   -------------------------------------------------------------------------- */

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
};

const ROOT_ALLOWLIST = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/style.css', 'style.css'],
  ['/app.js', 'app.js'],
]);

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DIST_DIR = path.resolve(__dirname, 'dist');

function resolveSafeStaticFile(urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }

  if (decoded.includes('\0')) return null;

  const distIndex = path.join(DIST_DIR, 'index.html');
  const preferDist =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(distIndex) &&
    fs.statSync(distIndex).isFile();

  const relative = decoded.replace(/^\/+/, '');

  if (preferDist) {
    if (decoded === '/' || decoded === '/index.html') {
      return distIndex;
    }

    if (relative) {
      const distCandidate = path.resolve(DIST_DIR, relative);
      if (
        distCandidate.startsWith(DIST_DIR + path.sep) &&
        fs.existsSync(distCandidate) &&
        fs.statSync(distCandidate).isFile()
      ) {
        return distCandidate;
      }

      const publicCandidate = path.resolve(PUBLIC_DIR, relative);
      if (
        publicCandidate.startsWith(PUBLIC_DIR + path.sep) &&
        fs.existsSync(publicCandidate) &&
        fs.statSync(publicCandidate).isFile()
      ) {
        return publicCandidate;
      }
    }

    if (!path.extname(decoded)) {
      return distIndex;
    }

    return null;
  }

  // Serve root entry & core vanilla frontend files directly when present (dev/non-dist Docker)
  const rootTarget = ROOT_ALLOWLIST.get(decoded);
  if (rootTarget) {
    const candidate = path.resolve(__dirname, rootTarget);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  // Serve PWA manifest, service worker, icons, and assets from public/
  if (relative) {
    const publicCandidate = path.resolve(PUBLIC_DIR, relative);
    if (
      publicCandidate.startsWith(PUBLIC_DIR + path.sep) &&
      fs.existsSync(publicCandidate) &&
      fs.statSync(publicCandidate).isFile()
    ) {
      return publicCandidate;
    }

    // Fallback to built assets in dist/ if present
    const distCandidate = path.resolve(DIST_DIR, relative);
    if (
      distCandidate.startsWith(DIST_DIR + path.sep) &&
      fs.existsSync(distCandidate) &&
      fs.statSync(distCandidate).isFile()
    ) {
      return distCandidate;
    }
  }

  return null;
}

/* --------------------------------------------------------------------------
   Deterministic Cartella Generator (1–300) & Winning Pattern Verification
   -------------------------------------------------------------------------- */

const cartellaCache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCartellaGrid(id) {
  const cached = cartellaCache.get(id);
  if (cached) return cached;

  const rng = mulberry32(id * 2654435761 + 104729);
  const ranges = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ];

  const columns = ranges.map(([min, max], colIdx) => {
    const pool = [];
    for (let n = min; n <= max; n++) {
      pool.push(n);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 5);
    if (colIdx === 2) {
      picked[2] = 'FREE';
    }
    return picked;
  });

  const grid = Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (__, c) => columns[c][r])
  );

  cartellaCache.set(id, grid);
  return grid;
}

function getAllLines() {
  const lines = [];
  for (let r = 0; r < 5; r++) {
    const coords = [0, 1, 2, 3, 4].map((c) => [r, c]);
    lines.push({
      label: `Row ${r + 1}`,
      coords,
      indices: coords.map(([row, col]) => row * 5 + col),
    });
  }
  for (let c = 0; c < 5; c++) {
    const coords = [0, 1, 2, 3, 4].map((r) => [r, c]);
    lines.push({
      label: `Col ${c + 1}`,
      coords,
      indices: coords.map(([row, col]) => row * 5 + col),
    });
  }
  const mainDiagCoords = [0, 1, 2, 3, 4].map((i) => [i, i]);
  lines.push({
    label: 'Main Diagonal',
    coords: mainDiagCoords,
    indices: mainDiagCoords.map(([row, col]) => row * 5 + col),
  });
  const antiDiagCoords = [0, 1, 2, 3, 4].map((i) => [i, 4 - i]);
  lines.push({
    label: 'Anti-Diagonal',
    coords: antiDiagCoords,
    indices: antiDiagCoords.map(([row, col]) => row * 5 + col),
  });
  return lines;
}

const WINNING_LINES = getAllLines();

const FOUR_CORNERS_DEF = {
  label: 'Four Corners',
  coords: [
    [0, 0],
    [0, 4],
    [2, 2],
    [4, 0],
    [4, 4],
  ],
  indices: [0, 4, 12, 20, 24],
};

const X_PATTERN_DEF = {
  label: 'X-Pattern',
  coords: [
    [0, 0],
    [0, 4],
    [1, 1],
    [1, 3],
    [2, 2],
    [3, 1],
    [3, 3],
    [4, 0],
    [4, 4],
  ],
  indices: [0, 4, 6, 8, 12, 16, 18, 20, 24],
};

const FULL_HOUSE_DEF = {
  label: 'Full House',
  coords: Array.from({ length: 25 }, (_, i) => [Math.floor(i / 5), i % 5]),
  indices: Array.from({ length: 25 }, (_, i) => i),
};

const TWO_LINES_FALLBACK_DEF = {
  label: 'Two Lines',
  patternId: 'TWO_LINES',
  patternName: 'Two Lines',
  coords: Array.from(
    new Map(
      [...WINNING_LINES[0].coords, ...WINNING_LINES[1].coords].map(([r, c]) => [`${r}-${c}`, [r, c]])
    ).values()
  ),
  indices: Array.from(new Set([...WINNING_LINES[0].indices, ...WINNING_LINES[1].indices])),
};

const SINGLE_LINE_FALLBACK_DEF = {
  ...WINNING_LINES[0],
  patternId: 'ANY_LINE',
  patternName: 'Single Line',
  label: `Single Line · ${WINNING_LINES[0].label}`,
};

function buildIsCellMarked(markedCells) {
  const isBooleanMask =
    Array.isArray(markedCells) &&
    markedCells.length === 25 &&
    markedCells.every((v) => typeof v === 'boolean');

  return (index) => {
    if (index === FREE_CELL_INDEX) return true;
    if (markedCells instanceof Set) return markedCells.has(index);
    if (isBooleanMask) return markedCells[index];
    if (Array.isArray(markedCells)) return markedCells.includes(index);
    return false;
  };
}

function evaluateMarkedPatterns(markedCells, isBot = false) {
  const isMarked = buildIsCellMarked(markedCells);
  const completedLines = WINNING_LINES.filter((line) => line.indices.every(isMarked));
  const completedLinesCount = completedLines.length;

  if (isBot) {
    if (completedLinesCount < 2) {
      return {
        matched: false,
        patternId: null,
        patternName: null,
        label: null,
        coords: [],
        indices: [],
        completedLinesCount,
      };
    }
    const chosen = completedLines.slice(0, 2);
    const coordMap = new Map();
    const indexSet = new Set();
    for (const line of chosen) {
      line.coords.forEach(([r, c]) => coordMap.set(`${r}-${c}`, [r, c]));
      line.indices.forEach((idx) => indexSet.add(idx));
    }
    return {
      matched: true,
      patternId: 'TWO_LINES',
      patternName: 'Two Lines',
      label: `Two Lines · ${chosen[0].label} + ${chosen[1].label}`,
      coords: Array.from(coordMap.values()),
      indices: Array.from(indexSet),
      completedLinesCount,
    };
  }

  if (FULL_HOUSE_DEF.indices.every(isMarked)) {
    return {
      matched: true,
      patternId: 'FULL_HOUSE',
      patternName: 'Full House',
      label: 'Full House',
      coords: FULL_HOUSE_DEF.coords,
      indices: FULL_HOUSE_DEF.indices,
      completedLinesCount,
    };
  }

  if (X_PATTERN_DEF.indices.every(isMarked)) {
    return {
      matched: true,
      patternId: 'X_PATTERN',
      patternName: 'X-Pattern',
      label: 'X-Pattern',
      coords: X_PATTERN_DEF.coords,
      indices: X_PATTERN_DEF.indices,
      completedLinesCount,
    };
  }

  if (completedLinesCount >= 2) {
    const chosen = completedLines.slice(0, 2);
    const coordMap = new Map();
    const indexSet = new Set();
    for (const line of chosen) {
      line.coords.forEach(([r, c]) => coordMap.set(`${r}-${c}`, [r, c]));
      line.indices.forEach((idx) => indexSet.add(idx));
    }
    return {
      matched: true,
      patternId: 'TWO_LINES',
      patternName: 'Two Lines',
      label: `Two Lines · ${chosen[0].label} + ${chosen[1].label}`,
      coords: Array.from(coordMap.values()),
      indices: Array.from(indexSet),
      completedLinesCount,
    };
  }

  if (FOUR_CORNERS_DEF.indices.every(isMarked)) {
    return {
      matched: true,
      patternId: 'FOUR_CORNERS',
      patternName: 'Four Corners',
      label: 'Four Corners',
      coords: FOUR_CORNERS_DEF.coords,
      indices: FOUR_CORNERS_DEF.indices,
      completedLinesCount,
    };
  }

  if (completedLinesCount >= 1) {
    const line = completedLines[0];
    return {
      matched: true,
      patternId: 'ANY_LINE',
      patternName: 'Single Line',
      label: `Single Line · ${line.label}`,
      coords: line.coords,
      indices: line.indices,
      completedLinesCount,
    };
  }

  return {
    matched: false,
    patternId: null,
    patternName: null,
    label: null,
    coords: [],
    indices: [],
    completedLinesCount,
  };
}

function checkBingoPattern(markedCells, isBot = false) {
  return evaluateMarkedPatterns(markedCells, Boolean(isBot)).matched;
}

function getCalledCellIndices(grid, calledSet) {
  const indices = new Set();
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c;
      const val = grid[r][c];
      if (idx === FREE_CELL_INDEX && val === 'FREE') {
        indices.add(idx);
      } else if (typeof val === 'number' && calledSet.has(val)) {
        indices.add(idx);
      }
    }
  }
  return indices;
}

function resolveVerifiedMarkedIndices(grid, calledSet, markedCells) {
  const calledIndices = getCalledCellIndices(grid, calledSet);
  if (markedCells === null || markedCells === undefined) {
    return { verifiedIndices: calledIndices, calledIndices };
  }

  const verifiedIndices = new Set([FREE_CELL_INDEX]);

  if (
    Array.isArray(markedCells) &&
    markedCells.length === 25 &&
    markedCells.every((v) => typeof v === 'boolean')
  ) {
    for (let idx = 0; idx < 25; idx++) {
      if (markedCells[idx] && calledIndices.has(idx)) {
        verifiedIndices.add(idx);
      }
    }
    return { verifiedIndices, calledIndices };
  }

  const rawItems =
    markedCells instanceof Set
      ? Array.from(markedCells)
      : Array.isArray(markedCells)
        ? markedCells
        : [];
  const looksLikeCardValues = rawItems.some(
    (v) => v === 'FREE' || v === '*' || (typeof v === 'number' && v >= 25)
  );

  if (looksLikeCardValues) {
    const valSet = new Set(rawItems);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const idx = r * 5 + c;
        const val = grid[r][c];
        if (idx === FREE_CELL_INDEX && val === 'FREE') {
          verifiedIndices.add(idx);
        } else if (typeof val === 'number' && valSet.has(val) && calledSet.has(val)) {
          verifiedIndices.add(idx);
        }
      }
    }
  } else {
    const idxSet = new Set(
      rawItems.filter((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 25)
    );
    for (const idx of idxSet) {
      if (calledIndices.has(idx)) {
        verifiedIndices.add(idx);
      }
    }
  }

  return { verifiedIndices, calledIndices };
}

function validateBingoClaim({ cartellaId, markedCells = null, calledNumbers = [], isBot = false }) {
  if (!Number.isInteger(cartellaId) || cartellaId < 1 || cartellaId > TOTAL_CARTELLAS) {
    return {
      valid: false,
      isValid: false,
      patternId: null,
      patternName: null,
      winningLine: null,
      unmarkedCalledLine: null,
      completedLinesCount: 0,
    };
  }

  const grid = getCartellaGrid(cartellaId);
  const calledSet = calledNumbers instanceof Set ? calledNumbers : new Set(calledNumbers || []);
  const { verifiedIndices, calledIndices } = resolveVerifiedMarkedIndices(
    grid,
    calledSet,
    markedCells
  );

  const isPatternComplete = checkBingoPattern(verifiedIndices, Boolean(isBot));
  const evaluation = evaluateMarkedPatterns(verifiedIndices, Boolean(isBot));

  if (isPatternComplete && evaluation.matched) {
    const winningLine = {
      label: evaluation.label,
      patternId: evaluation.patternId,
      patternName: evaluation.patternName,
      coords: evaluation.coords,
      indices: evaluation.indices,
    };
    return {
      valid: true,
      isValid: true,
      patternId: evaluation.patternId,
      patternName: evaluation.patternName,
      winningLine,
      unmarkedCalledLine: null,
      completedLinesCount: evaluation.completedLinesCount,
    };
  }

  const calledEvaluation = evaluateMarkedPatterns(calledIndices, Boolean(isBot));
  const unmarkedCalledLine = calledEvaluation.matched
    ? {
        label: calledEvaluation.label,
        patternId: calledEvaluation.patternId,
        patternName: calledEvaluation.patternName,
        coords: calledEvaluation.coords,
        indices: calledEvaluation.indices,
      }
    : null;

  return {
    valid: false,
    isValid: false,
    patternId: null,
    patternName: null,
    winningLine: null,
    unmarkedCalledLine,
    completedLinesCount: evaluation.completedLinesCount,
  };
}

/* --------------------------------------------------------------------------
   Authoritative Multiplayer Room Engine
   -------------------------------------------------------------------------- */

const room = {
  roomNumber: 104,
  phase: 'INTERMISSION',
  intermissionEndsAt: Date.now() + INTERMISSION_SECONDS * 1000,
  nextDrawAt: 0,
  lastCrowdTickAt: Date.now(),
  lastSecondBroadcast: INTERMISSION_SECONDS,
  drawDeck: [],
  calledNumbers: [],
  calledSet: new Set(),
  takenEntries: new Map(),
  playerCartellas: new Map(),
  roundConcluded: false,
  lastWinner: null,
};

const wsActionIdempotencyCache = new Map();

function getRoomStateFilePath() {
  return path.join(path.dirname(resolveBotStateFilePath()), 'dil-bingo-room-state.json');
}

function saveRoomState() {
  try {
    const filePath = getRoomStateFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const snapshot = {
      roomNumber: room.roomNumber,
      phase: room.phase,
      intermissionEndsAt: room.intermissionEndsAt,
      nextDrawAt: room.nextDrawAt,
      drawDeck: room.drawDeck,
      calledNumbers: room.calledNumbers,
      takenEntries: Array.from(room.takenEntries.entries()),
      roundConcluded: room.roundConcluded,
      lastWinner: room.lastWinner,
      savedAt: Date.now(),
    };
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Non-fatal room persistence error
  }
}

function restoreRoomStateIfValid() {
  try {
    const filePath = getRoomStateFilePath();
    if (!fs.existsSync(filePath)) return;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!raw || typeof raw !== 'object') return;
    const now = Date.now();
    const ageMs = now - (Number(raw.savedAt) || 0);
    if (ageMs < 0 || ageMs > 5 * 60 * 1000) return;

    const validIntermission =
      raw.phase === 'INTERMISSION' &&
      Number(raw.intermissionEndsAt) > now + 2000 &&
      !raw.roundConcluded;
    const validLive =
      raw.phase === 'LIVE' &&
      !raw.roundConcluded &&
      Array.isArray(raw.drawDeck) &&
      raw.drawDeck.length > 0 &&
      ageMs < 120 * 1000;

    if (!validIntermission && !validLive) {
      if (typeof raw.roomNumber === 'number' && raw.roomNumber > room.roomNumber) {
        room.roomNumber = raw.roomNumber + 1;
      }
      if (raw.lastWinner && typeof raw.lastWinner === 'object') {
        room.lastWinner = raw.lastWinner;
      }
      return;
    }

    room.roomNumber = Number(raw.roomNumber) || room.roomNumber;
    room.phase = raw.phase;
    room.intermissionEndsAt = Number(raw.intermissionEndsAt) || now + INTERMISSION_SECONDS * 1000;
    room.nextDrawAt = validLive
      ? Math.max(now + 1000, Number(raw.nextDrawAt) || now + AUTO_DRAW_MS)
      : 0;
    room.drawDeck = Array.isArray(raw.drawDeck) ? raw.drawDeck.filter((n) => typeof n === 'number') : [];
    room.calledNumbers = Array.isArray(raw.calledNumbers)
      ? raw.calledNumbers.filter((n) => typeof n === 'number')
      : [];
    room.calledSet = new Set(room.calledNumbers);
    room.takenEntries = new Map();
    room.playerCartellas = new Map();
    if (Array.isArray(raw.takenEntries)) {
      for (const pair of raw.takenEntries) {
        if (!Array.isArray(pair) || pair.length !== 2) continue;
        const cid = Number(pair[0]);
        const entry = pair[1];
        if (!Number.isInteger(cid) || !entry || typeof entry !== 'object') continue;
        room.takenEntries.set(cid, entry);
        if (!entry.isBot && entry.playerId) {
          const list = room.playerCartellas.get(entry.playerId) || [];
          if (!list.includes(cid) && list.length < MAX_CARTELLAS_PER_PLAYER) {
            list.push(cid);
            room.playerCartellas.set(entry.playerId, list);
          }
        }
      }
    }
    room.roundConcluded = Boolean(raw.roundConcluded);
    room.lastWinner = raw.lastWinner || null;
  } catch {
    // Fallback cleanly to fresh intermission
  }
}

function getPlayerLockedDetails(playerId) {
  if (!playerId) return [];
  const ids = room.playerCartellas.get(playerId) || [];
  const result = [];
  for (const cid of ids) {
    const entry = room.takenEntries.get(cid);
    if (entry && !entry.isBot && entry.playerId === playerId) {
      result.push({
        cartellaId: cid,
        stake: entry.stake,
        stakeFromPlay: typeof entry.stakeFromPlay === 'number' ? entry.stakeFromPlay : entry.stake,
        stakeFromWin: typeof entry.stakeFromWin === 'number' ? entry.stakeFromWin : 0,
      });
    }
  }
  return result;
}

function sanitizePlayerName(raw) {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return cleaned ? cleaned.slice(0, 24) : 'Player';
}

function sanitizePlayerId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;
  return trimmed;
}

function getPlayersCount() {
  return Math.min(MAX_PLAYERS, room.takenEntries.size);
}

function getRealHumanEntries() {
  const humans = [];
  for (const entry of room.takenEntries.values()) {
    if (!entry.isBot) humans.push(entry);
  }
  return humans;
}

function getBotEntries() {
  const bots = [];
  for (const entry of room.takenEntries.values()) {
    if (entry.isBot) bots.push(entry);
  }
  return bots;
}

const LINE_MASKS = WINNING_LINES.map((line) =>
  line.indices.reduce((mask, idx) => mask | (1 << idx), 0)
);

function countCompletedLineMasks(mask) {
  let count = 0;
  for (let i = 0; i < LINE_MASKS.length; i++) {
    if ((mask & LINE_MASKS[i]) === LINE_MASKS[i]) {
      count += 1;
    }
  }
  return count;
}

function createShuffledDeck() {
  const deck = Array.from({ length: 75 }, (_, i) => i + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function buildNumberBitLookup(cartellaIds) {
  return cartellaIds.map((id) => {
    const grid = getCartellaGrid(id);
    const map = new Map();
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const val = grid[r][c];
        if (typeof val === 'number') {
          map.set(val, 1 << (r * 5 + c));
        }
      }
    }
    return map;
  });
}

function evaluateDeckCompletion(deck, humanLookups, botLookups) {
  const humanMasks = new Uint32Array(humanLookups.length);
  humanMasks.fill(1 << FREE_CELL_INDEX);
  const botMasks = new Uint32Array(botLookups.length);
  botMasks.fill(1 << FREE_CELL_INDEX);

  let firstHumanWinIdx = 75;
  let firstBotWinIdx = 75;
  let firstBotSingleLineIdx = 75;

  for (let step = 0; step < deck.length; step++) {
    const ball = deck[step];
    if (firstHumanWinIdx === 75) {
      for (let i = 0; i < humanLookups.length; i++) {
        const bit = humanLookups[i].get(ball);
        if (bit) {
          humanMasks[i] |= bit;
          if (countCompletedLineMasks(humanMasks[i]) >= 1) {
            firstHumanWinIdx = step;
            break;
          }
        }
      }
    }
    if (firstBotWinIdx === 75) {
      for (let j = 0; j < botLookups.length; j++) {
        const bit = botLookups[j].get(ball);
        if (bit) {
          botMasks[j] |= bit;
          const lines = countCompletedLineMasks(botMasks[j]);
          if (lines >= 1 && firstBotSingleLineIdx === 75) {
            firstBotSingleLineIdx = step;
          }
          if (lines >= 2) {
            firstBotWinIdx = step;
            break;
          }
        }
      }
    }
    if ((humanLookups.length === 0 || firstHumanWinIdx < 75) && (botLookups.length === 0 || firstBotWinIdx < 75)) {
      break;
    }
  }
  return { firstHumanWinIdx, firstBotWinIdx, firstBotSingleLineIdx };
}

function buildFairLiveDeck(humanIds, botIds) {
  if (humanIds.length === 0) {
    return createShuffledDeck();
  }

  const humanLookups = buildNumberBitLookup(humanIds);
  const botLookups = buildNumberBitLookup(botIds);

  let bestTwoLineSafeDeck = null;
  for (let attempt = 0; attempt < 36; attempt++) {
    const candidate = createShuffledDeck();
    const ev = evaluateDeckCompletion(candidate, humanLookups, botLookups);
    if (ev.firstHumanWinIdx < ev.firstBotSingleLineIdx) {
      return candidate;
    }
    if (ev.firstHumanWinIdx < ev.firstBotWinIdx && !bestTwoLineSafeDeck) {
      bestTwoLineSafeDeck = candidate;
    }
  }
  if (bestTwoLineSafeDeck) {
    return bestTwoLineSafeDeck;
  }

  const chosenHumanId = humanIds[Math.floor(Math.random() * humanIds.length)];
  const chosenGrid = getCartellaGrid(chosenHumanId);
  const chosenLine = WINNING_LINES[Math.floor(Math.random() * WINNING_LINES.length)];
  const winNums = new Set();
  for (const [r, c] of chosenLine.coords) {
    const val = chosenGrid[r][c];
    if (typeof val === 'number') winNums.add(val);
  }

  const deck = createShuffledDeck();
  const winNumsArr = Array.from(winNums);
  const slotPool = Array.from({ length: 16 }, (_, idx) => idx);
  for (let i = slotPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slotPool[i], slotPool[j]] = [slotPool[j], slotPool[i]];
  }
  const targetSlots = slotPool.slice(0, winNumsArr.length).sort((a, b) => a - b);

  for (let i = 0; i < winNumsArr.length; i++) {
    const num = winNumsArr[i];
    const targetIdx = targetSlots[i];
    const curIdx = deck.indexOf(num);
    if (curIdx !== -1 && curIdx !== targetIdx) {
      [deck[targetIdx], deck[curIdx]] = [deck[curIdx], deck[targetIdx]];
    }
  }

  for (let guard = 0; guard < 60; guard++) {
    const ev = evaluateDeckCompletion(deck, humanLookups, botLookups);
    if (ev.firstHumanWinIdx < ev.firstBotWinIdx) {
      break;
    }
    let swapFrom = -1;
    for (let idx = ev.firstBotWinIdx; idx >= 0; idx--) {
      if (!winNums.has(deck[idx])) {
        swapFrom = idx;
        break;
      }
    }
    let swapTo = -1;
    for (let idx = deck.length - 1; idx > ev.firstHumanWinIdx; idx--) {
      if (!winNums.has(deck[idx])) {
        swapTo = idx;
        break;
      }
    }
    if (swapFrom === -1 || swapTo === -1 || swapFrom >= swapTo) break;
    [deck[swapFrom], deck[swapTo]] = [deck[swapTo], deck[swapFrom]];
  }

  return deck;
}

function getServerDerashPool() {
  let totalPool = 0;
  for (const entry of room.takenEntries.values()) {
    totalPool += entry.stake;
  }
  return Math.round(totalPool * DERASH_PAYOUT_RATE);
}

function pickAvailableCartellaId() {
  if (room.takenEntries.size >= TOTAL_CARTELLAS) return null;
  for (let attempt = 0; attempt < 150; attempt++) {
    const candidate = Math.floor(Math.random() * TOTAL_CARTELLAS) + 1;
    if (!room.takenEntries.has(candidate)) {
      return candidate;
    }
  }
  for (let id = 1; id <= TOTAL_CARTELLAS; id++) {
    if (!room.takenEntries.has(id)) return id;
  }
  return null;
}

function seedInitialCrowd() {
  const targetCount = 120 + Math.floor(Math.random() * 45);
  for (let i = 0; i < targetCount; i++) {
    const id = pickAvailableCartellaId();
    if (!id) break;
    room.takenEntries.set(id, {
      cartellaId: id,
      stake: 10,
      playerId: `crowd-${id}`,
      playerName: BOT_WINNER_NAMES[id % BOT_WINNER_NAMES.length],
      isBot: true,
    });
  }
}

function serializeRoomSyncPayload(targetPlayerId = null) {
  const now = Date.now();
  const remainingSeconds =
    room.phase === 'INTERMISSION'
      ? Math.max(0, Math.ceil((room.intermissionEndsAt - now) / 1000))
      : 0;

  return {
    roomNumber: room.roomNumber,
    phase: room.phase,
    remainingSeconds,
    intermissionEndsAt: room.intermissionEndsAt,
    nextDrawAt: room.nextDrawAt,
    playersCount: getPlayersCount(),
    maxPlayers: MAX_PLAYERS,
    maxCartellasPerPlayer: MAX_CARTELLAS_PER_PLAYER,
    derashPool: getServerDerashPool(),
    // Privacy rule: expose only taken cartella numbers, never owner identities or rosters
    takenCartellas: Array.from(room.takenEntries.keys()),
    calledNumbers: [...room.calledNumbers],
    roundConcluded: room.roundConcluded,
    lastWinner: room.lastWinner,
    myCartellas: targetPlayerId ? getPlayerLockedDetails(targetPlayerId) : undefined,
    appSettings:
      typeof botAdminService !== 'undefined' && typeof botAdminService.getAppSettings === 'function'
        ? botAdminService.getAppSettings()
        : undefined,
  };
}

let wss;

function sendPacket(ws, type, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      type,
      payload,
      senderId: 'server',
      msgId: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sentAt: Date.now(),
    })
  );
}

function broadcastPacket(type, payload, excludeWs = null) {
  if (!wss) return;
  const packet = JSON.stringify({
    type,
    payload,
    senderId: 'server',
    msgId: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sentAt: Date.now(),
  });
  for (const client of wss.clients) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(packet);
    }
  }
}

function broadcastRoomSyncToClients() {
  if (!wss) return;
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      sendPacket(client, 'ROOM_SYNC', serializeRoomSyncPayload(client.playerId));
    }
  }
}

function startNewIntermission(incrementRound) {
  if (incrementRound) {
    room.roomNumber += 1;
  }
  room.phase = 'INTERMISSION';
  room.intermissionEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;
  room.nextDrawAt = 0;
  room.lastCrowdTickAt = Date.now();
  room.lastSecondBroadcast = INTERMISSION_SECONDS;
  room.drawDeck = [];
  room.calledNumbers = [];
  room.calledSet = new Set();
  room.takenEntries = new Map();
  room.playerCartellas = new Map();
  room.roundConcluded = false;

  saveRoomState();
  broadcastRoomSyncToClients();
}

function startLiveRound() {
  if (room.phase === 'LIVE') return;
  room.phase = 'LIVE';
  room.calledNumbers = [];
  room.calledSet = new Set();
  room.roundConcluded = false;
  room.nextDrawAt = Date.now() + AUTO_DRAW_MS;

  const humanIds = getRealHumanEntries().map((e) => e.cartellaId);
  const botIds = getBotEntries().map((e) => e.cartellaId);
  room.drawDeck = buildFairLiveDeck(humanIds, botIds);

  saveRoomState();
  broadcastRoomSyncToClients();
}

function concludeRoundOnServer({ winnerPeerId, winnerName, cartellaId, winningLine, derashPrize }) {
  if (room.roundConcluded) return;
  room.roundConcluded = true;

  const nextEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;
  const patternName = winningLine.patternName || winningLine.label;
  room.lastWinner = {
    roundNumber: room.roomNumber,
    winnerName,
    cartellaId,
    pot: derashPrize,
    lineLabel: winningLine.label,
    patternName,
  };

  broadcastPacket('ROUND_WINNER', {
    roomNumber: room.roomNumber,
    patternName,
    winnerPeerId,
    winnerName,
    cartellaId,
    winningLine,
    derashPrize,
    nextIntermissionEndsAt: nextEndsAt,
  });

  botAdminService.recordRoundWinner({
    winnerPeerId,
    winnerName,
    cartellaId,
    pot: derashPrize,
    patternName,
    isBot: winnerPeerId === 'bot',
  });

  startNewIntermission(true);
}

function resolveGuaranteedServerWinner() {
  if (room.roundConcluded) return;
  const humanEntries = getRealHumanEntries();

  // Real-Player Priority: if >= 1 real player joined, a real player MUST win
  if (humanEntries.length > 0) {
    let bestHuman = humanEntries[0];
    let bestLinesCount = -1;
    let bestProgress = -1;
    let bestLine = null;

    for (const entry of humanEntries) {
      const grid = getCartellaGrid(entry.cartellaId);
      const claim = validateBingoClaim({
        cartellaId: entry.cartellaId,
        markedCells: null,
        calledNumbers: room.calledNumbers,
        isBot: false,
      });
      const progress = getCalledCellIndices(grid, room.calledSet).size;
      const linesCount = claim.completedLinesCount;

      if (claim.valid && claim.winningLine) {
        if (
          !bestLine ||
          linesCount > bestLinesCount ||
          (linesCount === bestLinesCount && progress > bestProgress)
        ) {
          bestHuman = entry;
          bestLinesCount = linesCount;
          bestProgress = progress;
          bestLine = claim.winningLine;
        }
      } else if (
        !bestLine &&
        (linesCount > bestLinesCount || (linesCount === bestLinesCount && progress > bestProgress))
      ) {
        bestHuman = entry;
        bestLinesCount = linesCount;
        bestProgress = progress;
      }
    }

    const derashPrize = Math.max(
      Math.round(bestHuman.stake * DERASH_PAYOUT_RATE),
      getServerDerashPool()
    );

    concludeRoundOnServer({
      winnerPeerId: bestHuman.playerId,
      winnerName: bestHuman.playerName,
      cartellaId: bestHuman.cartellaId,
      winningLine: bestLine || SINGLE_LINE_FALLBACK_DEF,
      derashPrize,
    });
    return;
  }

  // Zero real players: bot may ONLY win with Two Lines (TWO_LINES)
  let bestBot = null;
  let bestBotLines = -1;
  let bestBotProgress = -1;
  let bestBotLine = null;

  for (const entry of room.takenEntries.values()) {
    const grid = getCartellaGrid(entry.cartellaId);
    const claim = validateBingoClaim({
      cartellaId: entry.cartellaId,
      markedCells: null,
      calledNumbers: room.calledNumbers,
      isBot: true,
    });
    const progress = getCalledCellIndices(grid, room.calledSet).size;
    const linesCount = claim.completedLinesCount;

    if (claim.valid && claim.winningLine) {
      if (
        !bestBotLine ||
        linesCount > bestBotLines ||
        (linesCount === bestBotLines && progress > bestBotProgress)
      ) {
        bestBot = entry;
        bestBotLines = linesCount;
        bestBotProgress = progress;
        bestBotLine = claim.winningLine;
      }
    } else if (
      !bestBotLine &&
      (linesCount > bestBotLines || (linesCount === bestBotLines && progress > bestBotProgress))
    ) {
      bestBot = entry;
      bestBotLines = linesCount;
      bestBotProgress = progress;
    }
  }

  concludeRoundOnServer({
    winnerPeerId: 'bot',
    winnerName: bestBot ? bestBot.playerName : BOT_WINNER_NAMES[0],
    cartellaId: bestBot ? bestBot.cartellaId : 1,
    winningLine: bestBotLine || TWO_LINES_FALLBACK_DEF,
    derashPrize: getServerDerashPool(),
  });
}

function drawNextServerBall() {
  if (room.phase !== 'LIVE' || room.roundConcluded) return;

  if (room.drawDeck.length === 0) {
    resolveGuaranteedServerWinner();
    return;
  }

  const nextNum = room.drawDeck.shift();
  room.calledNumbers.push(nextNum);
  room.calledSet.add(nextNum);
  room.nextDrawAt = Date.now() + AUTO_DRAW_MS;
  botAdminService.recordBallDrawn();
  saveRoomState();

  broadcastPacket('BALL_DRAWN', {
    roomNumber: room.roomNumber,
    num: nextNum,
    calledNumbers: [...room.calledNumbers],
    nextDrawAt: room.nextDrawAt,
    remainingBalls: room.drawDeck.length,
  });

  // Real-Player Priority: bots never win when at least one real player is in the round.
  // When 0 real players are in the round, a bot ONLY wins upon completing TWO LINES (TWO_LINES).
  const humanEntries = getRealHumanEntries();
  if (humanEntries.length === 0 && room.calledNumbers.length >= 8) {
    for (const entry of room.takenEntries.values()) {
      if (!entry.isBot) continue;
      const botValidation = validateBingoClaim({
        cartellaId: entry.cartellaId,
        markedCells: null,
        calledNumbers: room.calledNumbers,
        isBot: true,
      });
      if (botValidation.valid && botValidation.winningLine) {
        concludeRoundOnServer({
          winnerPeerId: 'bot',
          winnerName: entry.playerName,
          cartellaId: entry.cartellaId,
          winningLine: botValidation.winningLine,
          derashPrize: getServerDerashPool(),
        });
        return;
      }
    }
  }

  if (room.drawDeck.length === 0) {
    setTimeout(() => {
      if (room.phase === 'LIVE' && !room.roundConcluded) {
        resolveGuaranteedServerWinner();
      }
    }, 1500);
  }
}

function handleClientMessage(ws, rawData) {
  let msg;
  try {
    msg = JSON.parse(rawData);
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  const payload = msg.payload && typeof msg.payload === 'object' ? msg.payload : {};

  switch (msg.type) {
    case 'HELLO': {
      const pid = sanitizePlayerId(payload.playerId || msg.senderId);
      if (pid) {
        ws.playerId = pid;
        botAdminService.upsertPlayerFromWebSocket({
          playerId: pid,
          playerName: sanitizePlayerName(payload.playerName),
          username: typeof payload.username === 'string' ? payload.username : '',
        });
        const pendingGrants = botAdminService.getPendingGrantsForPlayer(pid);
        if (pendingGrants.length > 0) {
          sendPacket(ws, 'VIRTUAL_CREDITS_GRANTED', { grants: pendingGrants });
        }
        const pendingWalletEffects = botAdminService.getPendingWalletEffectsForPlayer(pid);
        const walletRequests = botAdminService.getPlayerWalletRequests(pid);
        if (pendingWalletEffects.length > 0 || walletRequests.length > 0) {
          sendPacket(ws, 'WALLET_REQUEST_DECIDED', {
            effects: pendingWalletEffects,
            requests: walletRequests,
          });
        }
      }
      sendPacket(ws, 'ROOM_SYNC', serializeRoomSyncPayload(pid));
      break;
    }

    case 'CREDITS_ACK': {
      const pid = ws.playerId || sanitizePlayerId(msg.senderId);
      const grantIds = Array.isArray(payload.grantIds) ? payload.grantIds : [];
      if (pid && grantIds.length > 0) {
        botAdminService.acknowledgeGrantsForPlayer(pid, grantIds);
      }
      break;
    }

    case 'WALLET_EFFECTS_ACK': {
      const pid = ws.playerId || sanitizePlayerId(msg.senderId);
      const effectIds = Array.isArray(payload.effectIds)
        ? payload.effectIds.filter((id) => typeof id === 'string')
        : [];
      if (pid && effectIds.length > 0) {
        botAdminService.acknowledgeWalletEffectsForPlayer(pid, effectIds);
      }
      break;
    }

    case 'LOCK_CARTELLA':
    case 'CARD_PLACED': {
      const cartellaId = Number(payload.cartellaId);
      const stake = Number(payload.stake);
      const playerId = sanitizePlayerId(payload.playerId || payload.peerId || msg.senderId);
      const playerName = sanitizePlayerName(payload.playerName);
      const actionKey = typeof payload.actionKey === 'string' ? payload.actionKey.trim().slice(0, 80) : '';

      if (!playerId) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          reason: 'Invalid player session ID.',
        });
        return;
      }

      ws.playerId = playerId;
      botAdminService.upsertPlayerFromWebSocket({
        playerId,
        playerName,
        username: typeof payload.username === 'string' ? payload.username : '',
      });

      if (actionKey) {
        const now = Date.now();
        for (const [k, v] of wsActionIdempotencyCache.entries()) {
          if (v.expiresAt <= now) wsActionIdempotencyCache.delete(k);
        }
        const dedupeKey = `LOCK:${playerId}:${room.roomNumber}:${actionKey}`;
        const hit = wsActionIdempotencyCache.get(dedupeKey);
        if (hit) {
          sendPacket(ws, hit.type, hit.payload);
          return;
        }
      }

      if (botAdminService.isPlayerRestricted(playerId)) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Your account is currently restricted by the Super Admin.',
        });
        return;
      }

      if (room.phase !== 'INTERMISSION') {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Round is already live. Wait for the next 45s intermission.',
        });
        return;
      }

      if (!Number.isInteger(cartellaId) || cartellaId < 1 || cartellaId > TOTAL_CARTELLAS) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Invalid cartella number (must be 1–300).',
        });
        return;
      }

      if (!ALLOWED_STAKES.has(stake)) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Invalid stake tier.',
        });
        return;
      }

      const existingIds = room.playerCartellas.get(playerId) || [];
      if (existingIds.includes(cartellaId)) {
        const entry = room.takenEntries.get(cartellaId);
        sendPacket(ws, 'LOCK_CONFIRMED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake: entry ? entry.stake : stake,
          playerId,
          myCartellas: getPlayerLockedDetails(playerId),
        });
        return;
      }

      if (existingIds.length >= MAX_CARTELLAS_PER_PLAYER) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          code: 'MAX_CARTELLAS_REACHED',
          maxCartellas: MAX_CARTELLAS_PER_PLAYER,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: `Maximum ${MAX_CARTELLAS_PER_PLAYER} cartellas allowed per round.`,
        });
        return;
      }

      const currentHolder = room.takenEntries.get(cartellaId);
      if (currentHolder && !currentHolder.isBot) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: `Cartella #${cartellaId} was just taken by another player.`,
        });
        return;
      }

      if (!currentHolder && room.takenEntries.size >= MAX_PLAYERS) {
        for (const [key, entry] of room.takenEntries.entries()) {
          if (entry.isBot) {
            room.takenEntries.delete(key);
            break;
          }
        }
      }

      if (!room.takenEntries.has(cartellaId) && room.takenEntries.size >= MAX_PLAYERS) {
        sendPacket(ws, 'LOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          stake,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Room is at full 300-player capacity.',
        });
        return;
      }

      const lockSplit = botAdminService.recordCartellaLocked({
        playerId,
        stake,
        isBot: false,
        stakeFromPlay:
          typeof payload.stakeFromPlay === 'number' ? payload.stakeFromPlay : null,
        stakeFromWin:
          typeof payload.stakeFromWin === 'number' ? payload.stakeFromWin : null,
      });
      const resolvedFromPlay =
        typeof lockSplit?.stakeFromPlay === 'number'
          ? lockSplit.stakeFromPlay
          : typeof payload.stakeFromPlay === 'number'
            ? Math.max(0, payload.stakeFromPlay)
            : stake;
      const resolvedFromWin =
        typeof lockSplit?.stakeFromWin === 'number'
          ? lockSplit.stakeFromWin
          : typeof payload.stakeFromWin === 'number'
            ? Math.max(0, payload.stakeFromWin)
            : 0;

      room.takenEntries.set(cartellaId, {
        cartellaId,
        stake,
        stakeFromPlay: resolvedFromPlay,
        stakeFromWin: resolvedFromWin,
        playerId,
        playerName,
        isBot: false,
      });
      room.playerCartellas.set(playerId, [...existingIds, cartellaId]);
      saveRoomState();

      const confirmPayload = {
        roomNumber: room.roomNumber,
        cartellaId,
        stake,
        stakeFromPlay: resolvedFromPlay,
        stakeFromWin: resolvedFromWin,
        playerId,
        myCartellas: getPlayerLockedDetails(playerId),
      };
      if (actionKey) {
        wsActionIdempotencyCache.set(`LOCK:${playerId}:${room.roomNumber}:${actionKey}`, {
          expiresAt: Date.now() + 15000,
          type: 'LOCK_CONFIRMED',
          payload: confirmPayload,
        });
      }

      sendPacket(ws, 'LOCK_CONFIRMED', confirmPayload);
      broadcastRoomSyncToClients();
      break;
    }

    case 'UNLOCK_CARTELLA': {
      const cartellaId = Number(payload.cartellaId);
      const playerId = sanitizePlayerId(payload.playerId || payload.peerId || msg.senderId);
      const actionKey = typeof payload.actionKey === 'string' ? payload.actionKey.trim().slice(0, 80) : '';

      if (!playerId) {
        sendPacket(ws, 'UNLOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason: 'Invalid player session ID.',
        });
        return;
      }

      ws.playerId = playerId;

      if (actionKey) {
        const now = Date.now();
        for (const [k, v] of wsActionIdempotencyCache.entries()) {
          if (v.expiresAt <= now) wsActionIdempotencyCache.delete(k);
        }
        const dedupeKey = `UNLOCK:${playerId}:${room.roomNumber}:${actionKey}`;
        const hit = wsActionIdempotencyCache.get(dedupeKey);
        if (hit) {
          sendPacket(ws, hit.type, hit.payload);
          return;
        }
      }

      if (room.phase !== 'INTERMISSION' || room.roundConcluded) {
        sendPacket(ws, 'UNLOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: 'Cartellas cannot be unlocked after the live round starts.',
        });
        return;
      }

      const entry = room.takenEntries.get(cartellaId);
      const existingIds = room.playerCartellas.get(playerId) || [];
      if (!entry || entry.isBot || entry.playerId !== playerId || !existingIds.includes(cartellaId)) {
        sendPacket(ws, 'UNLOCK_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          myCartellas: getPlayerLockedDetails(playerId),
          reason: `Cartella #${cartellaId} is not locked by you in this round.`,
        });
        return;
      }

      room.takenEntries.delete(cartellaId);
      const remainingIds = existingIds.filter((id) => id !== cartellaId);
      if (remainingIds.length > 0) {
        room.playerCartellas.set(playerId, remainingIds);
      } else {
        room.playerCartellas.delete(playerId);
      }
      const refundFromPlay =
        typeof entry.stakeFromPlay === 'number' ? entry.stakeFromPlay : entry.stake;
      const refundFromWin =
        typeof entry.stakeFromWin === 'number' ? entry.stakeFromWin : 0;
      botAdminService.recordCartellaUnlocked({
        playerId,
        stake: entry.stake,
        stakeFromPlay: refundFromPlay,
        stakeFromWin: refundFromWin,
      });
      saveRoomState();

      const unlockPayload = {
        roomNumber: room.roomNumber,
        cartellaId,
        stake: entry.stake,
        stakeFromPlay: refundFromPlay,
        stakeFromWin: refundFromWin,
        playerId,
        myCartellas: getPlayerLockedDetails(playerId),
      };
      if (actionKey) {
        wsActionIdempotencyCache.set(`UNLOCK:${playerId}:${room.roomNumber}:${actionKey}`, {
          expiresAt: Date.now() + 15000,
          type: 'UNLOCK_CONFIRMED',
          payload: unlockPayload,
        });
      }

      sendPacket(ws, 'UNLOCK_CONFIRMED', unlockPayload);
      broadcastRoomSyncToClients();
      break;
    }

    case 'CLAIM_BINGO':
    case 'BINGO_CLAIMED': {
      const cartellaId = Number(payload.cartellaId);
      const playerId = sanitizePlayerId(
        payload.playerId || payload.winnerPeerId || msg.senderId
      );
      const playerName = sanitizePlayerName(payload.playerName || payload.winnerName);

      if (room.phase !== 'LIVE' || room.roundConcluded) {
        sendPacket(ws, 'CLAIM_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason: 'This round has already concluded.',
        });
        return;
      }

      const ownedIds = playerId ? room.playerCartellas.get(playerId) || [] : [];
      if (!playerId || !ownedIds.includes(cartellaId)) {
        sendPacket(ws, 'CLAIM_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason: 'Cartella ownership could not be verified for this round.',
        });
        return;
      }

      const entry = room.takenEntries.get(cartellaId);
      if (!entry || entry.playerId !== playerId) {
        sendPacket(ws, 'CLAIM_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason: 'Cartella entry not found in active round.',
        });
        return;
      }

      if (entry.isBot && getRealHumanEntries().length > 0) {
        sendPacket(ws, 'CLAIM_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason: 'Real players have priority in this round.',
        });
        return;
      }

      const rawMarked = Array.isArray(payload.markedIndices)
        ? payload.markedIndices
        : Array.isArray(payload.markedCells)
          ? payload.markedCells
          : null;

      const validation = validateBingoClaim({
        cartellaId,
        markedCells: rawMarked,
        calledNumbers: room.calledNumbers,
        isBot: Boolean(entry.isBot),
      });

      if (!validation.valid || !validation.winningLine) {
        sendPacket(ws, 'CLAIM_REJECTED', {
          roomNumber: room.roomNumber,
          cartellaId,
          reason:
            'No valid winning BINGO pattern completed on called numbers (all pattern numbers must be drawn).',
        });
        return;
      }

      const derashPrize = Math.max(
        Math.round(entry.stake * DERASH_PAYOUT_RATE),
        getServerDerashPool()
      );

      concludeRoundOnServer({
        winnerPeerId: playerId,
        winnerName: playerName || entry.playerName,
        cartellaId,
        winningLine: validation.winningLine,
        derashPrize,
      });
      break;
    }

    case 'REACTION': {
      const now = Date.now();
      if (ws.lastReactionAt && now - ws.lastReactionAt < 300) return;
      ws.lastReactionAt = now;

      const reactionRaw = typeof payload.reaction === 'string' ? payload.reaction.trim() : '';
      if (!reactionRaw) return;
      const reaction = reactionRaw.slice(0, 24);

      broadcastPacket(
        'REACTION',
        {
          roomNumber: room.roomNumber,
          reaction,
        },
        ws
      );
      break;
    }

    default:
      break;
  }
}

/* --------------------------------------------------------------------------
   HTTP + WebSocket Server Bootstrap (Port 3000)
   -------------------------------------------------------------------------- */

const server = http.createServer((req, res) => {
  if (!req.url) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  let pathname = '/';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    res.writeHead(400);
    res.end('Invalid URL');
    return;
  }

  captureWebAppUrlFromHeaders(req.headers);

  if (
    pathname === '/health' ||
    pathname === '/api/health' ||
    pathname === '/api/server-status'
  ) {
    applyPublicCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const body = JSON.stringify(getServerStatusPayload());
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
  }

  if (pathname.startsWith('/api/admin/')) {
    applyAdminCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const sendAdminJson = (statusCode, payload) => {
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload));
    };

    if (pathname === '/api/admin/session' && (req.method === 'GET' || req.method === 'HEAD')) {
      const auth = authenticateAdminRequest(req);
      sendAdminJson(200, {
        ok: true,
        authorized: auth.ok,
        telegramUserId: auth.ok ? auth.adminUserId : null,
      });
      return;
    }

    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      sendAdminJson(auth.status, { ok: false, error: auth.error });
      return;
    }

    if (pathname === '/api/admin/overview' && (req.method === 'GET' || req.method === 'HEAD')) {
      sendAdminJson(200, {
        ok: true,
        adminUserId: auth.adminUserId,
        room: getServerStatusPayload(),
        store: botAdminService.getStoreSnapshot(),
      });
      return;
    }

    if (req.method === 'POST') {
      readJsonRequestBody(req, 16 * 1024)
        .then((body) => {
          if (pathname === '/api/admin/requests/decide') {
            const requestId =
              typeof body?.requestId === 'string' ? body.requestId.trim() : '';
            const decision = body?.decision;
            if (!/^[A-Za-z0-9_-]{3,32}$/.test(requestId)) {
              sendAdminJson(400, { ok: false, error: 'Invalid requestId.' });
              return;
            }
            if (decision !== 'APPROVED' && decision !== 'REJECTED') {
              sendAdminJson(400, { ok: false, error: 'Decision must be APPROVED or REJECTED.' });
              return;
            }
            const result = botAdminService.decideVirtualCreditRequest({
              requestId,
              decision,
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok
              ? 200
              : result.code === 'ACCESS_DENIED'
                ? 403
                : result.code === 'NOT_FOUND'
                  ? 404
                  : 409;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/players/grant') {
            const playerRef =
              typeof body?.playerRef === 'string' ? body.playerRef.trim() : '';
            const amount = Number(body?.amount);
            if (!/^P\d{1,12}$/.test(playerRef)) {
              sendAdminJson(400, { ok: false, error: 'Invalid playerRef.' });
              return;
            }
            if (!Number.isInteger(amount) || amount < 1 || amount > 5000) {
              sendAdminJson(400, {
                ok: false,
                error: 'Amount must be an integer between 1 and 5000.',
              });
              return;
            }
            const result = botAdminService.adminGrantBonusCredits({
              playerRef,
              amount,
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok ? 200 : result.code === 'NOT_FOUND' ? 404 : 400;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/players/restrict') {
            const playerRef =
              typeof body?.playerRef === 'string' ? body.playerRef.trim() : '';
            if (!/^P\d{1,12}$/.test(playerRef)) {
              sendAdminJson(400, { ok: false, error: 'Invalid playerRef.' });
              return;
            }
            const result = botAdminService.adminTogglePlayerRestriction({
              playerRef,
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok ? 200 : result.code === 'NOT_FOUND' ? 404 : 400;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/wallet-requests/decide') {
            const requestId =
              typeof body?.requestId === 'string' ? body.requestId.trim() : '';
            const decision = body?.decision;
            if (!/^[A-Za-z0-9_-]{3,32}$/.test(requestId)) {
              sendAdminJson(400, { ok: false, error: 'Invalid requestId.' });
              return;
            }
            if (decision !== 'APPROVED' && decision !== 'REJECTED') {
              sendAdminJson(400, { ok: false, error: 'Decision must be APPROVED or REJECTED.' });
              return;
            }
            const result = botAdminService.decideWalletTransferRequest({
              requestId,
              decision,
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok
              ? 200
              : result.code === 'ACCESS_DENIED'
                ? 403
                : result.code === 'NOT_FOUND'
                  ? 404
                  : 409;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/promo/create') {
            const result = botAdminService.createPromoCode({
              code: typeof body?.code === 'string' ? body.code : '',
              bonusAmount: Number(body?.bonusAmount),
              maxUses: body?.maxUses === undefined ? 100 : Number(body.maxUses),
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok ? 200 : result.code === 'ACCESS_DENIED' ? 403 : 400;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/promo/toggle') {
            const result = botAdminService.togglePromoCode({
              code: typeof body?.code === 'string' ? body.code : '',
              adminUserId: auth.adminUserId,
            });
            const statusCode = result.ok
              ? 200
              : result.code === 'ACCESS_DENIED'
                ? 403
                : result.code === 'NOT_FOUND'
                  ? 404
                  : 400;
            sendAdminJson(statusCode, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/settings') {
            const rawSettings =
              body?.settings && typeof body.settings === 'object' ? body.settings : body;
            const result = botAdminService.updateAppSettings({
              settings: rawSettings,
              adminUserId: auth.adminUserId,
            });
            if (result.ok && result.settings && wss) {
              broadcastPacket('SETTINGS_UPDATED', { appSettings: result.settings });
            }
            sendAdminJson(result.ok ? 200 : 400, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          if (pathname === '/api/admin/fraud/clear') {
            const alertId = typeof body?.alertId === 'string' ? body.alertId.trim() : null;
            const playerRef = typeof body?.playerRef === 'string' ? body.playerRef.trim() : null;
            const result = botAdminService.clearFraudAlert({
              alertId,
              playerRef,
              adminUserId: auth.adminUserId,
            });
            sendAdminJson(result.ok ? 200 : 400, {
              ...result,
              store: botAdminService.getStoreSnapshot(),
            });
            return;
          }

          sendAdminJson(404, { ok: false, error: 'Admin endpoint not found.' });
        })
        .catch((err) => {
          sendAdminJson(err?.statusCode || 400, {
            ok: false,
            error: err?.message || 'Invalid JSON body.',
          });
        });
      return;
    }

    sendAdminJson(405, { ok: false, error: 'Method Not Allowed' });
    return;
  }

  if (pathname.startsWith('/api/wallet/')) {
    applyAdminCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const sendWalletJson = (statusCode, payload) => {
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload));
    };

    if (pathname === '/api/wallet/requests' && (req.method === 'GET' || req.method === 'HEAD')) {
      const parsedReqUrl = new URL(req.url, 'http://localhost');
      const queryPid = parsedReqUrl.searchParams.get('playerId') || '';
      const identity = resolveWalletRequestIdentity(req, queryPid, 'Player');
      if (!identity.ok) {
        sendWalletJson(identity.status, { ok: false, error: identity.error });
        return;
      }
      sendWalletJson(200, {
        ok: true,
        playerId: identity.playerId,
        hasApprovedFirstDeposit: botAdminService.hasPlayerApprovedFirstDeposit(identity.playerId),
        settings: botAdminService.getAppSettings(),
        requests: botAdminService.getPlayerWalletRequests(identity.playerId),
        pendingEffects: botAdminService.getPendingWalletEffectsForPlayer(identity.playerId),
      });
      return;
    }

    if (req.method === 'POST') {
      readJsonRequestBody(req, 16 * 1024)
        .then((body) => {
          if (pathname === '/api/wallet/requests') {
            const identity = resolveWalletRequestIdentity(
              req,
              body?.playerId,
              body?.playerName
            );
            if (!identity.ok) {
              sendWalletJson(identity.status, { ok: false, error: identity.error });
              return;
            }
            const result = botAdminService.createWalletTransferRequest({
              playerId: identity.playerId,
              telegramUserId: identity.telegramUserId,
              username: identity.username,
              displayName: identity.displayName,
              type: body?.type,
              amount: Number(body?.amount),
              paymentMethod: body?.paymentMethod,
              paymentMethodName: body?.paymentMethodName,
              accountNumber: body?.accountNumber,
              reference: body?.reference,
              availableWinBalance: Number(
                body?.availableWinBalance !== undefined
                  ? body.availableWinBalance
                  : body?.availableBalance
              ),
              availableBalance: Number(body?.availableBalance),
              idempotencyKey: typeof body?.idempotencyKey === 'string' ? body.idempotencyKey : '',
            });
            const statusCode = result.ok
              ? 201
              : result.code === 'RESTRICTED' || result.code === 'FIRST_DEPOSIT_REQUIRED'
                ? 403
                : 400;
            sendWalletJson(statusCode, result);
            return;
          }

          if (pathname === '/api/wallet/transfer-to-play') {
            const identity = resolveWalletRequestIdentity(
              req,
              body?.playerId,
              body?.playerName
            );
            if (!identity.ok) {
              sendWalletJson(identity.status, { ok: false, error: identity.error });
              return;
            }
            const result = botAdminService.transferWinToPlay({
              playerId: identity.playerId,
              telegramUserId: identity.telegramUserId,
              username: identity.username,
              displayName: identity.displayName,
              amount: Number(body?.amount),
              idempotencyKey: typeof body?.idempotencyKey === 'string' ? body.idempotencyKey : '',
            });
            const statusCode = result.ok
              ? 200
              : result.code === 'RESTRICTED' || result.code === 'FIRST_DEPOSIT_REQUIRED'
                ? 403
                : 400;
            sendWalletJson(statusCode, result);
            return;
          }

          if (pathname === '/api/wallet/effects/ack') {
            const identity = resolveWalletRequestIdentity(req, body?.playerId, 'Player');
            if (!identity.ok) {
              sendWalletJson(identity.status, { ok: false, error: identity.error });
              return;
            }
            const effectIds = Array.isArray(body?.effectIds)
              ? body.effectIds.filter((id) => typeof id === 'string')
              : [];
            if (effectIds.length > 0) {
              botAdminService.acknowledgeWalletEffectsForPlayer(identity.playerId, effectIds);
            }
            sendWalletJson(200, { ok: true });
            return;
          }

          if (pathname === '/api/wallet/player/sync') {
            const identity = resolveWalletRequestIdentity(
              req,
              body?.playerId,
              body?.playerName
            );
            if (!identity.ok) {
              sendWalletJson(identity.status, { ok: false, error: identity.error });
              return;
            }
            const result = botAdminService.syncPlayerProfile({
              playerId: identity.playerId,
              telegramUserId: identity.telegramUserId,
              username: identity.username,
              displayName: identity.displayName,
              phoneNumber: typeof body?.phoneNumber === 'string' ? body.phoneNumber : '',
              language: typeof body?.language === 'string' ? body.language : null,
              referredBy: typeof body?.referredBy === 'string' ? body.referredBy : '',
            });
            const botUsername = botAdminService.getBotUsername();
            sendWalletJson(result.ok ? 200 : 400, {
              ...result,
              botUsername,
              supportUrl: resolveSupportUrl(botUsername),
            });
            return;
          }

          if (pathname === '/api/wallet/promo/redeem') {
            const identity = resolveWalletRequestIdentity(
              req,
              body?.playerId,
              body?.playerName
            );
            if (!identity.ok) {
              sendWalletJson(identity.status, { ok: false, error: identity.error });
              return;
            }
            const result = botAdminService.redeemPromoCode({
              playerId: identity.playerId,
              telegramUserId: identity.telegramUserId,
              username: identity.username,
              displayName: identity.displayName,
              code: typeof body?.code === 'string' ? body.code : '',
            });
            const statusCode = result.ok
              ? 200
              : result.code === 'RESTRICTED'
                ? 403
                : 400;
            sendWalletJson(statusCode, result);
            return;
          }

          sendWalletJson(404, { ok: false, error: 'Wallet endpoint not found.' });
        })
        .catch((err) => {
          sendWalletJson(err?.statusCode || 400, {
            ok: false,
            error: err?.message || 'Invalid JSON body.',
          });
        });
      return;
    }

    sendWalletJson(405, { ok: false, error: 'Method Not Allowed' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const filePath = resolveSafeStaticFile(pathname);
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath).toLowerCase();
  const contentType =
    baseName === 'manifest.json'
      ? 'application/manifest+json; charset=utf-8'
      : MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': ext === '.html' || path.basename(filePath) === 'service-worker.js' ? 'no-cache' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  });
});

wss = new WebSocketServer({
  noServer: true,
  maxPayload: 16 * 1024,
});

server.on('upgrade', (request, socket, head) => {
  let pathname = '/';
  try {
    pathname = new URL(request.url || '/', 'http://localhost').pathname;
  } catch {
    socket.destroy();
    return;
  }

  if (pathname === '/' || pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  sendPacket(ws, 'ROOM_SYNC', serializeRoomSyncPayload());

  ws.on('message', (data) => {
    handleClientMessage(ws, data.toString());
  });
});

const roomTickInterval = setInterval(() => {
  const now = Date.now();
  if (room.phase === 'INTERMISSION') {
    const remainingMs = Math.max(0, room.intermissionEndsAt - now);
    const remainingSec = Math.ceil(remainingMs / 1000);

    const appSettings =
      typeof botAdminService !== 'undefined' && typeof botAdminService.getAppSettings === 'function'
        ? botAdminService.getAppSettings()
        : null;
    const targetBots = Math.max(
      0,
      Math.min(MAX_PLAYERS, Number(appSettings?.botTargetCartellas ?? 55) || 0)
    );
    const currentBots = getBotEntries().length;

    let crowdChanged = false;
    if (
      remainingMs > 1000 &&
      now - room.lastCrowdTickAt >= 900 &&
      currentBots < targetBots &&
      getPlayersCount() < MAX_PLAYERS
    ) {
      room.lastCrowdTickAt = now;
      const elapsedSec = Math.max(0, INTERMISSION_SECONDS - remainingMs / 1000);
      const curveProgress = Math.min(1, elapsedSec / Math.max(1, INTERMISSION_SECONDS - 2));
      const expectedBots = Math.min(targetBots, Math.ceil(curveProgress * targetBots));
      const deficit = expectedBots - currentBots;
      const burst =
        deficit > 0 ? Math.min(targetBots - currentBots, Math.max(1, Math.min(4, deficit))) : 0;
      for (let i = 0; i < burst; i++) {
        const id = pickAvailableCartellaId();
        if (id) {
          room.takenEntries.set(id, {
            cartellaId: id,
            stake: 10,
            playerId: `crowd-${id}`,
            playerName: BOT_WINNER_NAMES[id % BOT_WINNER_NAMES.length],
            isBot: true,
          });
          crowdChanged = true;
        }
      }
    }

    if (remainingMs <= 0) {
      startLiveRound();
    } else if (crowdChanged || remainingSec !== room.lastSecondBroadcast) {
      room.lastSecondBroadcast = remainingSec;
      if (crowdChanged || remainingSec % 5 === 0) {
        broadcastRoomSyncToClients();
      }
    }
  } else if (room.phase === 'LIVE' && !room.roundConcluded) {
    if (now >= room.nextDrawAt) {
      drawNextServerBall();
    }
  }
}, 500);

const wsKeepaliveInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, 30000);

/* --------------------------------------------------------------------------
   Runtime Environment Inspection, Diagnostics & Telegram Bot Launcher
   -------------------------------------------------------------------------- */

let discoveredForwardedWebAppUrl = null;
const lastSeenForwardedInfo = {
  proto: null,
  host: null,
  isPreviewProxy: false,
};

const BLOCKED_TELEGRAM_DOMAINS = new Set([
  'google.com',
  'bing.com',
  'yahoo.com',
  'duckduckgo.com',
  'localhost',
]);

function isAuthenticatedPreviewHost(hostname) {
  if (typeof hostname !== 'string') return false;
  return /^ais-dev-.*\.run\.app$/i.test(hostname.trim());
}

function isSafePublicTelegramHost(hostname) {
  if (!hostname || hostname.length > 253) return false;
  if (!/^[a-zA-Z0-9.-]+$/.test(hostname)) return false;
  const lower = hostname.toLowerCase();
  if (
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('127.') ||
    lower.startsWith('10.') ||
    lower.startsWith('169.254.') ||
    lower.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(lower) ||
    isAuthenticatedPreviewHost(lower)
  ) {
    return false;
  }
  for (const blocked of BLOCKED_TELEGRAM_DOMAINS) {
    if (lower === blocked || lower.endsWith(`.${blocked}`)) {
      return false;
    }
  }
  return lower.includes('.');
}

function parseRawHttpUrl(rawUrl, defaultScheme = 'https') {
  if (typeof rawUrl !== 'string') return null;
  let candidate = rawUrl.trim();
  if (!candidate || candidate.startsWith('MY_')) return null;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `${defaultScheme}://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizePublicWebAppUrl(rawUrl, defaultScheme = 'https') {
  const parsed = parseRawHttpUrl(rawUrl, defaultScheme);
  if (!parsed || parsed.protocol !== 'https:') return null;
  if (!isSafePublicTelegramHost(parsed.hostname)) return null;
  return parsed.origin;
}

function captureWebAppUrlFromHeaders(headers) {
  if (!headers) return;
  const rawProto =
    typeof headers['x-forwarded-proto'] === 'string'
      ? headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
      : '';
  const rawHost =
    typeof headers['x-forwarded-host'] === 'string'
      ? headers['x-forwarded-host'].split(',')[0].trim()
      : typeof headers.host === 'string'
        ? headers.host.split(',')[0].trim()
        : '';

  if (rawProto) lastSeenForwardedInfo.proto = rawProto;
  if (rawHost && !/[\s/?#@\\]/.test(rawHost)) {
    lastSeenForwardedInfo.host = rawHost;
    try {
      const hostOnly = new URL(`https://${rawHost}`).hostname;
      if (isAuthenticatedPreviewHost(hostOnly) || (rawProto && rawProto !== 'https')) {
        lastSeenForwardedInfo.isPreviewProxy = true;
      }
    } catch {
      // Ignore malformed host
    }
  }

  if (discoveredForwardedWebAppUrl || rawProto !== 'https' || !rawHost || /[\s/?#@\\]/.test(rawHost)) {
    return;
  }
  try {
    const parsed = new URL(`https://${rawHost}`);
    if (!isSafePublicTelegramHost(parsed.hostname)) return;
    discoveredForwardedWebAppUrl = parsed.origin;
    lastSeenForwardedInfo.isPreviewProxy = false;
    if (typeof botAdminService !== 'undefined' && typeof botAdminService.triggerMenuButtonSync === 'function') {
      botAdminService.triggerMenuButtonSync();
    }
  } catch {
    // Ignore malformed forwarded headers
  }
}

function getConfiguredAllowedCorsOrigins() {
  const rawList = [
    PUBLIC_HTTPS_URL,
    WEBAPP_URL,
    process.env.PUBLIC_HTTPS_URL,
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGIN,
    process.env.WEBAPP_URL,
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(',');

  const allowed = new Set();
  for (const part of rawList.split(',')) {
    const parsed = parseRawHttpUrl(part, 'https');
    if (parsed) {
      allowed.add(parsed.origin.toLowerCase());
    }
  }
  return allowed;
}

function applyPublicCorsHeaders(req, res) {
  const originHeader = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (!originHeader) return;
  const parsedOrigin = parseRawHttpUrl(originHeader, 'https');
  if (!parsedOrigin) return;

  const allowedOrigins = getConfiguredAllowedCorsOrigins();
  const originLower = parsedOrigin.origin.toLowerCase();
  const isPermitted =
    allowedOrigins.size > 0
      ? allowedOrigins.has(originLower)
      : parsedOrigin.protocol === 'https:' ||
        parsedOrigin.hostname === 'localhost' ||
        parsedOrigin.hostname === '127.0.0.1';

  if (isPermitted) {
    res.setHeader('Access-Control-Allow-Origin', parsedOrigin.origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
}

function applyAdminCorsHeaders(req, res) {
  const originHeader = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (!originHeader) return;
  const parsedOrigin = parseRawHttpUrl(originHeader, 'https');
  if (!parsedOrigin) return;

  const allowedOrigins = getConfiguredAllowedCorsOrigins();
  const rawHostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const requestHost =
    typeof rawHostHeader === 'string' ? rawHostHeader.split(',')[0].trim().toLowerCase() : '';
  const isSameHost = Boolean(requestHost) && parsedOrigin.host.toLowerCase() === requestHost;
  const isPermitted =
    isSameHost || allowedOrigins.has(parsedOrigin.origin.toLowerCase());

  if (isPermitted) {
    res.setHeader('Access-Control-Allow-Origin', parsedOrigin.origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-Telegram-Init-Data, Authorization'
    );
  }
}

function readJsonRequestBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Malformed JSON payload.');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', () => {
      const err = new Error('Failed to read request body.');
      err.statusCode = 400;
      reject(err);
    });
  });
}

const MAX_TELEGRAM_INIT_DATA_AGE_SEC = 86400;

function verifyTelegramWebAppInitData(initDataRaw, botToken) {
  if (typeof initDataRaw !== 'string' || !initDataRaw.trim() || initDataRaw.length > 8192) {
    return { ok: false, error: 'Missing Telegram initData.' };
  }
  if (typeof botToken !== 'string' || !botToken.trim()) {
    return { ok: false, error: 'Telegram bot token is not configured.' };
  }

  let params;
  try {
    params = new URLSearchParams(initDataRaw.trim());
  } catch {
    return { ok: false, error: 'Malformed Telegram initData.' };
  }

  const receivedHash = (params.get('hash') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) {
    return { ok: false, error: 'Missing or invalid Telegram signature.' };
  }

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken.trim())
    .digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const receivedBuf = Buffer.from(receivedHash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');
  if (
    receivedBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(receivedBuf, computedBuf)
  ) {
    return { ok: false, error: 'Invalid Telegram initData signature.' };
  }

  const authDateSec = Number(params.get('auth_date'));
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !Number.isFinite(authDateSec) ||
    authDateSec <= 0 ||
    nowSec - authDateSec > MAX_TELEGRAM_INIT_DATA_AGE_SEC ||
    authDateSec - nowSec > 300
  ) {
    return { ok: false, error: 'Expired Telegram session.' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'Missing Telegram user payload.' };
  }
  let userObj;
  try {
    userObj = JSON.parse(userRaw);
  } catch {
    return { ok: false, error: 'Invalid Telegram user JSON.' };
  }
  if (!userObj || typeof userObj !== 'object' || userObj.is_bot === true) {
    return { ok: false, error: 'Invalid Telegram user.' };
  }

  return { ok: true, user: userObj };
}

function extractTelegramInitDataFromRequest(req) {
  const headerVal = req.headers['x-telegram-init-data'];
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && /^tma\s+/i.test(authHeader.trim())) {
    return authHeader.trim().replace(/^tma\s+/i, '');
  }
  return '';
}

function authenticateAdminRequest(req) {
  const botToken =
    typeof process.env.TELEGRAM_BOT_TOKEN === 'string'
      ? process.env.TELEGRAM_BOT_TOKEN.trim()
      : '';
  const initDataRaw = extractTelegramInitDataFromRequest(req);
  const verified = verifyTelegramWebAppInitData(initDataRaw, botToken);
  if (!verified.ok) {
    return { ok: false, status: 401, error: verified.error };
  }
  const rawUserId = verified.user.id;
  if (!isAuthorizedSuperAdmin(rawUserId, verified.user)) {
    return { ok: false, status: 403, error: 'Access Denied.' };
  }
  return {
    ok: true,
    adminUserId: String(rawUserId),
    user: verified.user,
  };
}

function resolveWalletRequestIdentity(req, rawPlayerId, rawDisplayName) {
  const initDataRaw = extractTelegramInitDataFromRequest(req);
  if (initDataRaw) {
    const botToken =
      typeof process.env.TELEGRAM_BOT_TOKEN === 'string'
        ? process.env.TELEGRAM_BOT_TOKEN.trim()
        : '';
    const verified = verifyTelegramWebAppInitData(initDataRaw, botToken);
    if (!verified.ok) {
      return { ok: false, status: 401, error: verified.error };
    }
    const tgId = String(verified.user.id || '').replace(/[^0-9]/g, '');
    if (!/^\d{4,20}$/.test(tgId)) {
      return { ok: false, status: 401, error: 'Invalid Telegram user ID.' };
    }
    const first = typeof verified.user.first_name === 'string' ? verified.user.first_name.trim() : '';
    const last = typeof verified.user.last_name === 'string' ? verified.user.last_name.trim() : '';
    const username = typeof verified.user.username === 'string' ? verified.user.username.trim() : '';
    const displayName =
      [first, last].filter(Boolean).join(' ') || username || sanitizePlayerName(rawDisplayName);
    return {
      ok: true,
      playerId: `tg_${tgId}`,
      telegramUserId: tgId,
      username,
      displayName: displayName.slice(0, 32),
    };
  }

  const candidateId = sanitizePlayerId(rawPlayerId);
  if (!candidateId || candidateId.startsWith('tg_')) {
    return { ok: false, status: 401, error: 'Valid player session is required.' };
  }
  return {
    ok: true,
    playerId: candidateId,
    telegramUserId: null,
    username: '',
    displayName: sanitizePlayerName(rawDisplayName),
  };
}

function resolveTelegramWebAppUrl() {
  return (
    sanitizePublicHttpsUrl(PUBLIC_HTTPS_URL) ||
    sanitizePublicHttpsUrl(WEBAPP_URL) ||
    sanitizePublicHttpsUrl(process.env.PUBLIC_HTTPS_URL || '') ||
    sanitizePublicHttpsUrl(process.env.WEBAPP_URL || '') ||
    normalizePublicWebAppUrl(process.env.WEBAPP_URL) ||
    normalizePublicWebAppUrl(process.env.FRONTEND_URL) ||
    normalizePublicWebAppUrl(process.env.RENDER_EXTERNAL_URL) ||
    normalizePublicWebAppUrl(process.env.RAILWAY_PUBLIC_DOMAIN) ||
    normalizePublicWebAppUrl(process.env.KOYEB_PUBLIC_DOMAIN) ||
    normalizePublicWebAppUrl(process.env.SERVICE_URL) ||
    normalizePublicWebAppUrl(process.env.CLOUD_RUN_URL) ||
    normalizePublicWebAppUrl(process.env.APP_URL) ||
    discoveredForwardedWebAppUrl
  );
}

function inspectRuntimeEnvironment() {
  const platform =
    process.env.RENDER || process.env.RENDER_EXTERNAL_URL
      ? 'render'
      : process.env.RAILWAY_PUBLIC_DOMAIN || process.env.RAILWAY_ENVIRONMENT
        ? 'railway'
        : process.env.KOYEB_PUBLIC_DOMAIN || process.env.KOYEB_APP_NAME
          ? 'koyeb'
          : process.env.K_SERVICE || process.env.CLOUD_RUN_URL || parseRawHttpUrl(process.env.APP_URL)
            ? 'cloud-run'
            : 'local';

  const publicUrl = resolveTelegramWebAppUrl();
  const parsedAppUrl = parseRawHttpUrl(process.env.APP_URL);
  const isAuthenticatedPreview = Boolean(
    (parsedAppUrl && isAuthenticatedPreviewHost(parsedAppUrl.hostname)) ||
      lastSeenForwardedInfo.isPreviewProxy
  );

  const hostMode = publicUrl
    ? 'public-https'
    : isAuthenticatedPreview || (lastSeenForwardedInfo.proto && lastSeenForwardedInfo.proto !== 'https')
      ? 'preview-or-proxy'
      : 'local';

  const telegramBotConfigured = Boolean(
    typeof process.env.TELEGRAM_BOT_TOKEN === 'string' &&
      process.env.TELEGRAM_BOT_TOKEN.trim()
  );

  return {
    port: PORT,
    host: HOST,
    platform,
    hostMode,
    hasPublicHttpsUrl: Boolean(publicUrl),
    publicUrl,
    telegramBotConfigured,
  };
}

function getRoomSecondsLeft() {
  const now = Date.now();
  if (room.phase === 'INTERMISSION') {
    return Math.max(0, Math.ceil((room.intermissionEndsAt - now) / 1000));
  }
  if (room.roundConcluded || room.nextDrawAt <= 0) {
    return 0;
  }
  return Math.max(0, Math.ceil((room.nextDrawAt - now) / 1000));
}

function resolveBotStateFilePath() {
  const customFile =
    typeof process.env.STATE_FILE_PATH === 'string' ? process.env.STATE_FILE_PATH.trim() : '';
  if (customFile) return path.resolve(customFile);
  const customDir = typeof process.env.DATA_DIR === 'string' ? process.env.DATA_DIR.trim() : '';
  if (customDir) return path.resolve(customDir, 'dil-bingo-bot-state.json');
  return path.resolve(__dirname, 'data', 'dil-bingo-bot-state.json');
}

function resolveSupportUrl(botUsername) {
  const settingsSupport =
    typeof botAdminService !== 'undefined' && typeof botAdminService.getAppSettings === 'function'
      ? botAdminService.getAppSettings()?.supportUsername
      : '';
  if (typeof settingsSupport === 'string' && settingsSupport.trim()) {
    const clean = settingsSupport.trim().replace(/^@+/, '');
    if (clean.length >= 3) {
      return `https://t.me/${clean}`;
    }
  }
  const rawSupport =
    typeof process.env.SUPPORT_URL === 'string' && process.env.SUPPORT_URL.trim()
      ? process.env.SUPPORT_URL.trim()
      : typeof process.env.SUPPORT_USERNAME === 'string' && process.env.SUPPORT_USERNAME.trim()
        ? `https://t.me/${process.env.SUPPORT_USERNAME.trim().replace(/^@+/, '')}`
        : '';
  if (rawSupport && /^https:\/\/[a-zA-Z0-9.-]+/.test(rawSupport)) {
    return rawSupport;
  }
  if (botUsername) {
    return `https://t.me/${botUsername}`;
  }
  return null;
}

function getServerStatusPayload() {
  const envInfo = inspectRuntimeEnvironment();
  const derash = getServerDerashPool();
  const botUsername =
    typeof botAdminService !== 'undefined' && typeof botAdminService.getBotUsername === 'function'
      ? botAdminService.getBotUsername()
      : null;
  const database =
    typeof botAdminService !== 'undefined' && typeof botAdminService.getStorageHealth === 'function'
      ? botAdminService.getStorageHealth()
      : { status: 'ok', engine: 'json-file', writable: true, playersCount: 0, requestsCount: 0 };
  return {
    status: 'ok',
    app: 'FOXBINGO',
    uptime: process.uptime(),
    port: envInfo.port,
    host: envInfo.host,
    platform: envInfo.platform,
    hostMode: envInfo.hostMode,
    hasPublicHttpsUrl: envInfo.hasPublicHttpsUrl,
    publicUrl: envInfo.publicUrl,
    telegramBotConfigured: envInfo.telegramBotConfigured,
    botUsername,
    supportUrl: resolveSupportUrl(botUsername),
    adminConfigured: isAdminTelegramConfigured(),
    database,
    roomNumber: room.roomNumber,
    phase: room.phase,
    secondsLeft: getRoomSecondsLeft(),
    playersCount: getPlayersCount(),
    maxPlayers: MAX_PLAYERS,
    derash,
    derashPool: derash,
    appSettings:
      typeof botAdminService !== 'undefined' && typeof botAdminService.getAppSettings === 'function'
        ? botAdminService.getAppSettings()
        : undefined,
  };
}

function logStartupDiagnostics() {
  const diag = inspectRuntimeEnvironment();
  const storageOk =
    typeof botAdminService.verifyPersistence === 'function' ? botAdminService.verifyPersistence() : true;
  console.log(
    [
      `[DIL BINGO] Runtime Diagnostics:`,
      `bind=http://${diag.host}:${diag.port}`,
      `platform=${diag.platform}`,
      `hostMode=${diag.hostMode}`,
      `publicUrl=${diag.publicUrl || 'none'}`,
      `storage=${storageOk ? 'ok' : 'degraded'}`,
      `telegramBotToken=${diag.telegramBotConfigured ? 'configured' : 'not-set'}`,
      `adminTelegramId=${isAdminTelegramConfigured() ? 'configured' : 'not-set'}`,
    ].join(' | ')
  );
  if (!diag.hasPublicHttpsUrl) {
    console.log(
      '[FOXBINGO] Hint: Set PUBLIC_HTTPS_URL (in telegram-admin-bot.js or env) or WEBAPP_URL to a public https:// URL to attach Mini App launch buttons.'
    );
  }
}

function getTelegramRoomStatusMessage() {
  const secondsLeft = getRoomSecondsLeft();
  const phaseLabel = room.phase === 'INTERMISSION' ? '45s Intermission' : 'Live Game';
  const playersCount = getPlayersCount();
  const derashPool = getServerDerashPool().toLocaleString('en-US');

  return [
    `DIL BINGO · Room #${room.roomNumber}`,
    `Phase: ${phaseLabel} (${room.phase})`,
    `Seconds Left: ${secondsLeft}s`,
    `Players: ${playersCount} / ${MAX_PLAYERS}`,
    `DERASH Pool: ${derashPool} Virtual Credits`,
  ].join('\n');
}

const botAdminService = createBotAdminService({
  stateFilePath: resolveBotStateFilePath(),
  getRoomSnapshot: () => {
    const envInfo = inspectRuntimeEnvironment();
    return {
      roomNumber: room.roomNumber,
      phase: room.phase,
      secondsLeft: getRoomSecondsLeft(),
      playersCount: getPlayersCount(),
      humanPlayersCount: getRealHumanEntries().length,
      maxPlayers: MAX_PLAYERS,
      derash: getServerDerashPool(),
      hostMode: envInfo.hostMode,
      platform: envInfo.platform,
      publicUrl: envInfo.publicUrl,
    };
  },
  getRoomStatusMessage: getTelegramRoomStatusMessage,
  pushPlayerCreditsWs: (playerId, grants) => {
    let sent = false;
    if (!wss) return false;
    for (const client of wss.clients) {
      if (client.playerId === playerId && client.readyState === WebSocket.OPEN) {
        sendPacket(client, 'VIRTUAL_CREDITS_GRANTED', { grants });
        sent = true;
      }
    }
    return sent;
  },
  pushPlayerWalletDecisionWs: (playerId, effects, playerRequests) => {
    let sent = false;
    if (!wss) return false;
    for (const client of wss.clients) {
      if (client.playerId === playerId && client.readyState === WebSocket.OPEN) {
        sendPacket(client, 'WALLET_REQUEST_DECIDED', {
          effects,
          requests: playerRequests || [],
        });
        sent = true;
      }
    }
    return sent;
  },
  pushPlayerRestrictionWs: (playerId, isRestricted) => {
    if (!wss) return;
    for (const client of wss.clients) {
      if (client.playerId === playerId && client.readyState === WebSocket.OPEN) {
        sendPacket(client, 'ACCOUNT_STATUS', { isRestricted });
      }
    }
  },
});

function startTelegramBotLauncher() {
  botAdminService.startTelegramBotPolling({
    resolveTelegramWebAppUrl,
  });
}

restoreRoomStateIfValid();

server.listen(PORT, HOST, () => {
  console.log(`DIL BINGO WebSocket & HTTP server listening on http://${HOST}:${PORT}`);
  logStartupDiagnostics();
  startTelegramBotLauncher();
});

let shuttingDown = false;
function shutdownGracefully(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[DIL BINGO] Received ${signal}, shutting down cleanly...`);
  clearInterval(roomTickInterval);
  clearInterval(wsKeepaliveInterval);
  if (typeof botAdminService.stopTelegramBotPolling === 'function') {
    botAdminService.stopTelegramBotPolling();
  }
  if (wss) {
    for (const client of wss.clients) {
      try {
        client.close(1001, 'Server shutting down');
      } catch {
        // Ignore close error
      }
    }
    wss.close();
  }
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
process.on('SIGINT', () => shutdownGracefully('SIGINT'));
