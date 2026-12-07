import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  PUBLIC_HTTPS_URL,
  WEBAPP_URL,
  sanitizePublicHttpsUrl,
  createBotAdminService,
  isAdminTelegramConfigured,
  isAuthorizedSuperAdmin,
} from './telegram-admin-bot.js';

type PatternId = 'ANY_LINE' | 'TWO_LINES' | 'FOUR_CORNERS' | 'X_PATTERN' | 'FULL_HOUSE';
type RoomPhase = 'INTERMISSION' | 'LIVE';
type CellValue = number | 'FREE';

interface PatternDef {
  label: string;
  patternId?: PatternId;
  patternName?: string;
  coords: Array<[number, number]>;
  indices: number[];
}

interface TakenEntry {
  cartellaId: number;
  stake: number;
  stakeFromPlay?: number;
  stakeFromWin?: number;
  playerId: string;
  playerName: string;
  isBot: boolean;
}

interface WinnerRecord {
  roundNumber: number;
  winnerName: string;
  cartellaId: number;
  pot: number;
  lineLabel: string;
  patternName: string;
}

interface ExtendedWebSocket extends WebSocket {
  isAlive?: boolean;
  playerId?: string;
  lastReactionAt?: number;
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const INTERMISSION_SECONDS = 45;
const AUTO_DRAW_MS = 3500;
const TOTAL_CARTELLAS = 300;
const MAX_ROOM_PLAYERS = 300;
const MAX_CARTELLAS_PER_PLAYER = 3;
const DERASH_PAYOUT_RATE = 0.8;
const FREE_CELL_INDEX = 12;
const ALLOWED_STAKES = new Set([10, 25, 50]);
const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;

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
   Deterministic Cartella Generator (1–300) & Pattern Verification
   -------------------------------------------------------------------------- */

const cartellaCache = new Map<number, CellValue[][]>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCartellaGrid(id: number): CellValue[][] {
  const cached = cartellaCache.get(id);
  if (cached) return cached;

  const rng = mulberry32(id * 2654435761 + 104729);
  const ranges: Array<[number, number]> = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ];

  const columns: CellValue[][] = ranges.map(([min, max], colIdx) => {
    const pool: number[] = [];
    for (let n = min; n <= max; n++) {
      pool.push(n);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked: CellValue[] = pool.slice(0, 5);
    if (colIdx === 2) {
      picked[2] = 'FREE';
    }
    return picked;
  });

  const grid: CellValue[][] = Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (__, c) => columns[c][r])
  );

  cartellaCache.set(id, grid);
  return grid;
}

function getAllLines(): PatternDef[] {
  const lines: PatternDef[] = [];
  for (let r = 0; r < 5; r++) {
    const coords = [0, 1, 2, 3, 4].map((c): [number, number] => [r, c]);
    lines.push({
      label: `Row ${r + 1}`,
      coords,
      indices: coords.map(([row, col]) => row * 5 + col),
    });
  }
  for (let c = 0; c < 5; c++) {
    const coords = [0, 1, 2, 3, 4].map((r): [number, number] => [r, c]);
    lines.push({
      label: `Col ${c + 1}`,
      coords,
      indices: coords.map(([row, col]) => row * 5 + col),
    });
  }
  const mainDiagCoords = [0, 1, 2, 3, 4].map((i): [number, number] => [i, i]);
  lines.push({
    label: 'Main Diagonal',
    coords: mainDiagCoords,
    indices: mainDiagCoords.map(([row, col]) => row * 5 + col),
  });
  const antiDiagCoords = [0, 1, 2, 3, 4].map((i): [number, number] => [i, 4 - i]);
  lines.push({
    label: 'Anti-Diagonal',
    coords: antiDiagCoords,
    indices: antiDiagCoords.map(([row, col]) => row * 5 + col),
  });
  return lines;
}

const WINNING_LINES = getAllLines();

const FOUR_CORNERS_DEF: PatternDef = {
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

const X_PATTERN_DEF: PatternDef = {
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

const FULL_HOUSE_DEF: PatternDef = {
  label: 'Full House',
  coords: Array.from({ length: 25 }, (_, i): [number, number] => [Math.floor(i / 5), i % 5]),
  indices: Array.from({ length: 25 }, (_, i) => i),
};

const TWO_LINES_FALLBACK_DEF: PatternDef = {
  label: 'Two Lines',
  patternId: 'TWO_LINES',
  patternName: 'Two Lines',
  coords: Array.from(
    new Map(
      [...WINNING_LINES[0].coords, ...WINNING_LINES[1].coords].map(([r, c]) => [
        `${r}-${c}`,
        [r, c] as [number, number],
      ])
    ).values()
  ),
  indices: Array.from(new Set([...WINNING_LINES[0].indices, ...WINNING_LINES[1].indices])),
};

const SINGLE_LINE_FALLBACK_DEF: PatternDef = {
  ...WINNING_LINES[0],
  patternId: 'ANY_LINE',
  patternName: 'Single Line',
  label: `Single Line · ${WINNING_LINES[0].label}`,
};

type MarkedCellsInput = Set<number | 'FREE'> | boolean[] | Array<number | 'FREE'> | null | undefined;

interface PatternEvaluationResult {
  matched: boolean;
  patternId: PatternId | null;
  patternName: string | null;
  label: string | null;
  coords: Array<[number, number]>;
  indices: number[];
  completedLinesCount: number;
}

interface BingoClaimValidationResult {
  valid: boolean;
  isValid: boolean;
  patternId: PatternId | null;
  patternName: string | null;
  winningLine: PatternDef | null;
  unmarkedCalledLine: PatternDef | null;
  completedLinesCount: number;
}

function buildIsCellMarked(markedCells: MarkedCellsInput): (index: number) => boolean {
  const isBooleanMask =
    Array.isArray(markedCells) &&
    markedCells.length === 25 &&
    markedCells.every((v): v is boolean => typeof v === 'boolean');

  const indexSet =
    markedCells instanceof Set
      ? markedCells
      : Array.isArray(markedCells) && !isBooleanMask
        ? new Set<number | 'FREE'>(markedCells as Array<number | 'FREE'>)
        : null;

  return (index: number) => {
    if (index === FREE_CELL_INDEX) return true;
    if (isBooleanMask && Array.isArray(markedCells)) return Boolean(markedCells[index]);
    if (indexSet) return indexSet.has(index);
    return false;
  };
}

function evaluateMarkedPatterns(markedCells: MarkedCellsInput, isBot = false): PatternEvaluationResult {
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
    const coordMap = new Map<string, [number, number]>();
    const indexSet = new Set<number>();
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
    const coordMap = new Map<string, [number, number]>();
    const indexSet = new Set<number>();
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

function checkBingoPattern(markedCells: MarkedCellsInput, isBot = false): boolean {
  return evaluateMarkedPatterns(markedCells, Boolean(isBot)).matched;
}

function getCalledCellIndices(grid: CellValue[][], calledSet: Set<number>): Set<number> {
  const indices = new Set<number>();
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

function resolveVerifiedMarkedIndices(
  grid: CellValue[][],
  calledSet: Set<number>,
  markedCells: MarkedCellsInput
): { verifiedIndices: Set<number>; calledIndices: Set<number> } {
  const calledIndices = getCalledCellIndices(grid, calledSet);
  if (markedCells === null || markedCells === undefined) {
    return { verifiedIndices: calledIndices, calledIndices };
  }

  const verifiedIndices = new Set<number>([FREE_CELL_INDEX]);

  if (
    Array.isArray(markedCells) &&
    markedCells.length === 25 &&
    markedCells.every((v): v is boolean => typeof v === 'boolean')
  ) {
    for (let idx = 0; idx < 25; idx++) {
      if (markedCells[idx] && calledIndices.has(idx)) {
        verifiedIndices.add(idx);
      }
    }
    return { verifiedIndices, calledIndices };
  }

  const rawItems: Array<number | string> =
    markedCells instanceof Set
      ? Array.from(markedCells)
      : Array.isArray(markedCells)
        ? (markedCells as Array<number | 'FREE'>)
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
      rawItems.filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 25)
    );
    for (const idx of idxSet) {
      if (calledIndices.has(idx)) {
        verifiedIndices.add(idx);
      }
    }
  }

  return { verifiedIndices, calledIndices };
}

function validateBingoClaim(params: {
  cartellaId: number;
  markedCells?: MarkedCellsInput;
  calledNumbers: number[] | Set<number>;
  isBot?: boolean;
}): BingoClaimValidationResult {
  const { cartellaId, markedCells = null, calledNumbers, isBot = false } = params;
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

  if (isPatternComplete && evaluation.matched && evaluation.patternId && evaluation.patternName && evaluation.label) {
    const winningLine: PatternDef = {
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
  const unmarkedCalledLine: PatternDef | null =
    calledEvaluation.matched && calledEvaluation.patternId && calledEvaluation.patternName && calledEvaluation.label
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
   Authoritative Multiplayer Room State
   -------------------------------------------------------------------------- */

interface ServerRoomState {
  roomNumber: number;
  phase: RoomPhase;
  intermissionEndsAt: number;
  nextDrawAt: number;
  lastCrowdTickAt: number;
  lastSecondBroadcast: number;
  drawDeck: number[];
  calledNumbers: number[];
  calledSet: Set<number>;
  takenEntries: Map<number, TakenEntry>;
  playerCartellas: Map<string, number[]>;
  roundConcluded: boolean;
  lastWinner: WinnerRecord | null;
}

const room: ServerRoomState = {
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

const wsActionIdempotencyCache = new Map<string, { expiresAt: number; type: string; payload: unknown }>();

function getRoomStateFilePath(): string {
  return path.join(path.dirname(resolveBotStateFilePath()), 'dil-bingo-room-state.json');
}

function saveRoomState(): void {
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
    // Non-fatal room snapshot persistence warning
  }
}

function restoreRoomStateIfValid(): void {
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
        room.lastWinner = raw.lastWinner as WinnerRecord;
      }
      return;
    }

    room.roomNumber = Number(raw.roomNumber) || room.roomNumber;
    room.phase = raw.phase;
    room.intermissionEndsAt = Number(raw.intermissionEndsAt) || now + INTERMISSION_SECONDS * 1000;
    room.nextDrawAt = validLive
      ? Math.max(now + 1000, Number(raw.nextDrawAt) || now + AUTO_DRAW_MS)
      : 0;
    room.drawDeck = Array.isArray(raw.drawDeck) ? raw.drawDeck.filter((n: unknown) => typeof n === 'number') : [];
    room.calledNumbers = Array.isArray(raw.calledNumbers)
      ? raw.calledNumbers.filter((n: unknown) => typeof n === 'number')
      : [];
    room.calledSet = new Set(room.calledNumbers);
    room.takenEntries = new Map();
    room.playerCartellas = new Map();
    if (Array.isArray(raw.takenEntries)) {
      for (const pair of raw.takenEntries) {
        if (!Array.isArray(pair) || pair.length !== 2) continue;
        const cid = Number(pair[0]);
        const entry = pair[1] as TakenEntry;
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
    room.lastWinner = (raw.lastWinner as WinnerRecord | null) || null;
  } catch {
    // Fallback cleanly to fresh intermission
  }
}

function getPlayerLockedDetails(
  playerId: string | null | undefined
): Array<{ cartellaId: number; stake: number; stakeFromPlay?: number; stakeFromWin?: number }> {
  if (!playerId) return [];
  const ids = room.playerCartellas.get(playerId) || [];
  const result: Array<{
    cartellaId: number;
    stake: number;
    stakeFromPlay?: number;
    stakeFromWin?: number;
  }> = [];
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

function sanitizePlayerName(raw: unknown): string {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return cleaned ? cleaned.slice(0, 24) : 'Player';
}

function sanitizePlayerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;
  return trimmed;
}

function getPlayersCount(): number {
  return Math.min(MAX_ROOM_PLAYERS, room.takenEntries.size);
}

function getRealHumanEntries(): TakenEntry[] {
  const humans: TakenEntry[] = [];
  for (const entry of room.takenEntries.values()) {
    if (!entry.isBot) humans.push(entry);
  }
  return humans;
}

function getBotEntries(): TakenEntry[] {
  const bots: TakenEntry[] = [];
  for (const entry of room.takenEntries.values()) {
    if (entry.isBot) bots.push(entry);
  }
  return bots;
}

const LINE_MASKS: number[] = WINNING_LINES.map((line) =>
  line.indices.reduce((mask, idx) => mask | (1 << idx), 0)
);

function countCompletedLineMasks(mask: number): number {
  let count = 0;
  for (let i = 0; i < LINE_MASKS.length; i++) {
    if ((mask & LINE_MASKS[i]) === LINE_MASKS[i]) {
      count += 1;
    }
  }
  return count;
}

function createShuffledDeck(): number[] {
  const deck = Array.from({ length: 75 }, (_, i) => i + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function buildNumberBitLookup(cartellaIds: number[]): Array<Map<number, number>> {
  return cartellaIds.map((id) => {
    const grid = getCartellaGrid(id);
    const map = new Map<number, number>();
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

function evaluateDeckCompletion(
  deck: number[],
  humanLookups: Array<Map<number, number>>,
  botLookups: Array<Map<number, number>>
): {
  firstHumanWinIdx: number;
  firstBotWinIdx: number;
  firstBotSingleLineIdx: number;
} {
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

function buildFairLiveDeck(humanIds: number[], botIds: number[]): number[] {
  if (humanIds.length === 0) {
    return createShuffledDeck();
  }

  const humanLookups = buildNumberBitLookup(humanIds);
  const botLookups = buildNumberBitLookup(botIds);

  let bestTwoLineSafeDeck: number[] | null = null;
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

  // Deterministic repair: fairly select one human's line and ensure it completes before any bot pattern
  const chosenHumanId = humanIds[Math.floor(Math.random() * humanIds.length)];
  const chosenGrid = getCartellaGrid(chosenHumanId);
  const chosenLine = WINNING_LINES[Math.floor(Math.random() * WINNING_LINES.length)];
  const winNums = new Set<number>();
  for (const [r, c] of chosenLine.coords) {
    const val = chosenGrid[r][c];
    if (typeof val === 'number') winNums.add(val);
  }

  const deck = createShuffledDeck();
  const winNumsArr = Array.from(winNums);
  const targetSlots: number[] = [];
  const slotPool = Array.from({ length: 16 }, (_, idx) => idx);
  for (let i = slotPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slotPool[i], slotPool[j]] = [slotPool[j], slotPool[i]];
  }
  for (let i = 0; i < winNumsArr.length; i++) {
    targetSlots.push(slotPool[i]);
  }
  targetSlots.sort((a, b) => a - b);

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
    // Defer a non-winning-line ball inside [0..ev.firstBotWinIdx] to the tail of the deck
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

function getServerDerashPool(): number {
  let totalPool = 0;
  for (const entry of room.takenEntries.values()) {
    totalPool += entry.stake;
  }
  return Math.round(totalPool * DERASH_PAYOUT_RATE);
}

function pickAvailableCartellaId(): number | null {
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

function seedInitialCrowd(): void {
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

function serializeRoomSyncPayload(targetPlayerId?: string | null) {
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
    maxPlayers: MAX_ROOM_PLAYERS,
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

let wss: WebSocketServer;

function sendPacket(ws: WebSocket, type: string, payload: unknown): void {
  if (ws.readyState !== WebSocket.OPEN) return;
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

function broadcastPacket(type: string, payload: unknown, excludeWs?: WebSocket): void {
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

function broadcastRoomSyncToClients(): void {
  if (!wss) return;
  for (const client of wss.clients) {
    const extClient = client as ExtendedWebSocket;
    if (extClient.readyState === WebSocket.OPEN) {
      sendPacket(extClient, 'ROOM_SYNC', serializeRoomSyncPayload(extClient.playerId));
    }
  }
}

function startNewIntermission(incrementRound: boolean): void {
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

function startLiveRound(): void {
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

function concludeRoundOnServer(params: {
  winnerPeerId: string;
  winnerName: string;
  cartellaId: number;
  winningLine: PatternDef;
  derashPrize: number;
}): void {
  if (room.roundConcluded) return;
  room.roundConcluded = true;

  const nextEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;
  const patternName = params.winningLine.patternName || params.winningLine.label;
  room.lastWinner = {
    roundNumber: room.roomNumber,
    winnerName: params.winnerName,
    cartellaId: params.cartellaId,
    pot: params.derashPrize,
    lineLabel: params.winningLine.label,
    patternName,
  };

  broadcastPacket('ROUND_WINNER', {
    roomNumber: room.roomNumber,
    patternName,
    winnerPeerId: params.winnerPeerId,
    winnerName: params.winnerName,
    cartellaId: params.cartellaId,
    winningLine: params.winningLine,
    derashPrize: params.derashPrize,
    nextIntermissionEndsAt: nextEndsAt,
  });

  botAdminService.recordRoundWinner({
    winnerPeerId: params.winnerPeerId,
    winnerName: params.winnerName,
    cartellaId: params.cartellaId,
    pot: params.derashPrize,
    patternName,
    isBot: params.winnerPeerId === 'bot',
  });

  startNewIntermission(true);
}

function resolveGuaranteedServerWinner(): void {
  if (room.roundConcluded) return;
  const humanEntries = getRealHumanEntries();

  // Real-Player Priority: if >= 1 real player joined, a real player MUST win
  if (humanEntries.length > 0) {
    let bestHuman = humanEntries[0];
    let bestLinesCount = -1;
    let bestProgress = -1;
    let bestLine: PatternDef | null = null;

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

  // Spectator-only round with 0 humans: bot may ONLY win with Two Lines (TWO_LINES)
  let bestBot: TakenEntry | null = null;
  let bestBotLines = -1;
  let bestBotProgress = -1;
  let bestBotLine: PatternDef | null = null;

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

  const chosenId = bestBot ? bestBot.cartellaId : 1;
  const chosenName = bestBot ? bestBot.playerName : BOT_WINNER_NAMES[0];
  concludeRoundOnServer({
    winnerPeerId: 'bot',
    winnerName: chosenName,
    cartellaId: chosenId,
    winningLine: bestBotLine || TWO_LINES_FALLBACK_DEF,
    derashPrize: getServerDerashPool(),
  });
}

function drawNextServerBall(): void {
  if (room.phase !== 'LIVE' || room.roundConcluded) return;

  if (room.drawDeck.length === 0) {
    resolveGuaranteedServerWinner();
    return;
  }

  const nextNum = room.drawDeck.shift()!;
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

  // Real-Player Priority: only check bots when 0 real humans are in the round,
  // and require TWO LINES (TWO_LINES) for bots to qualify for BINGO.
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

function handleClientMessage(ws: ExtendedWebSocket, rawData: string): void {
  let msg: { type?: unknown; payload?: Record<string, unknown>; senderId?: unknown };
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
      const grantIds = Array.isArray(payload.grantIds)
        ? payload.grantIds.filter((id): id is string => typeof id === 'string')
        : [];
      if (pid && grantIds.length > 0) {
        botAdminService.acknowledgeGrantsForPlayer(pid, grantIds);
      }
      break;
    }

    case 'WALLET_EFFECTS_ACK': {
      const pid = ws.playerId || sanitizePlayerId(msg.senderId);
      const effectIds = Array.isArray(payload.effectIds)
        ? payload.effectIds.filter((id): id is string => typeof id === 'string')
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
        const idempotentPayload = {
          roomNumber: room.roomNumber,
          cartellaId,
          stake: entry ? entry.stake : stake,
          playerId,
          myCartellas: getPlayerLockedDetails(playerId),
        };
        sendPacket(ws, 'LOCK_CONFIRMED', idempotentPayload);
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

      if (!currentHolder && room.takenEntries.size >= MAX_ROOM_PLAYERS) {
        for (const [key, entry] of room.takenEntries.entries()) {
          if (entry.isBot) {
            room.takenEntries.delete(key);
            break;
          }
        }
      }

      if (!room.takenEntries.has(cartellaId) && room.takenEntries.size >= MAX_ROOM_PLAYERS) {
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

      const rawMarkedSource = Array.isArray(payload.markedIndices)
        ? payload.markedIndices
        : Array.isArray(payload.markedCells)
          ? payload.markedCells
          : null;
      const filteredMarked = rawMarkedSource
        ? rawMarkedSource.filter(
            (v): v is number | 'FREE' => typeof v === 'number' || v === 'FREE'
          )
        : null;

      const validation = validateBingoClaim({
        cartellaId,
        markedCells: filteredMarked,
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
   Server Bootstrap (Express + Vite/Static + WebSocket on Port 3000)
   -------------------------------------------------------------------------- */

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, _res, next) => {
    captureWebAppUrlFromHeaders(req.headers);
    next();
  });

  app.options(['/health', '/api/health', '/api/server-status'], (req, res) => {
    applyPublicCorsHeaders(req, res);
    res.status(204).end();
  });

  app.get(['/health', '/api/health', '/api/server-status'], (req, res) => {
    applyPublicCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.json(getServerStatusPayload());
  });

  app.options('/api/admin/*', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.status(204).end();
  });

  app.use('/api/admin', express.json({ limit: '16kb' }));

  app.get('/api/admin/session', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    res.json({
      ok: true,
      authorized: auth.ok,
      telegramUserId: auth.ok ? auth.adminUserId : null,
    });
  });

  app.get('/api/admin/overview', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    res.json({
      ok: true,
      adminUserId: auth.adminUserId,
      room: getServerStatusPayload(),
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/requests/decide', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const requestId =
      typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const decision = req.body?.decision;
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(requestId)) {
      res.status(400).json({ ok: false, error: 'Invalid requestId.' });
      return;
    }
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ ok: false, error: 'Decision must be APPROVED or REJECTED.' });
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
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/players/grant', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const playerRef =
      typeof req.body?.playerRef === 'string' ? req.body.playerRef.trim() : '';
    const amount = Number(req.body?.amount);
    if (!/^P\d{1,12}$/.test(playerRef)) {
      res.status(400).json({ ok: false, error: 'Invalid playerRef.' });
      return;
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > 5000) {
      res.status(400).json({ ok: false, error: 'Amount must be an integer between 1 and 5000.' });
      return;
    }
    const result = botAdminService.adminGrantBonusCredits({
      playerRef,
      amount,
      adminUserId: auth.adminUserId,
    });
    const statusCode = result.ok ? 200 : result.code === 'NOT_FOUND' ? 404 : 400;
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/players/restrict', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const playerRef =
      typeof req.body?.playerRef === 'string' ? req.body.playerRef.trim() : '';
    if (!/^P\d{1,12}$/.test(playerRef)) {
      res.status(400).json({ ok: false, error: 'Invalid playerRef.' });
      return;
    }
    const result = botAdminService.adminTogglePlayerRestriction({
      playerRef,
      adminUserId: auth.adminUserId,
    });
    const statusCode = result.ok ? 200 : result.code === 'NOT_FOUND' ? 404 : 400;
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/wallet-requests/decide', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const requestId =
      typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const decision = req.body?.decision;
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(requestId)) {
      res.status(400).json({ ok: false, error: 'Invalid requestId.' });
      return;
    }
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ ok: false, error: 'Decision must be APPROVED or REJECTED.' });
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
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/promo/create', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const result = botAdminService.createPromoCode({
      code: typeof req.body?.code === 'string' ? req.body.code : '',
      bonusAmount: Number(req.body?.bonusAmount),
      maxUses: req.body?.maxUses === undefined ? 100 : Number(req.body.maxUses),
      adminUserId: auth.adminUserId,
    });
    const statusCode = result.ok ? 200 : result.code === 'ACCESS_DENIED' ? 403 : 400;
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/promo/toggle', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const result = botAdminService.togglePromoCode({
      code: typeof req.body?.code === 'string' ? req.body.code : '',
      adminUserId: auth.adminUserId,
    });
    const statusCode = result.ok
      ? 200
      : result.code === 'ACCESS_DENIED'
        ? 403
        : result.code === 'NOT_FOUND'
          ? 404
          : 400;
    res.status(statusCode).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/settings', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const rawSettings =
      req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : req.body;
    const result = botAdminService.updateAppSettings({
      settings: rawSettings,
      adminUserId: auth.adminUserId,
    });
    if (result.ok && result.settings && wss) {
      broadcastPacket('SETTINGS_UPDATED', { appSettings: result.settings });
    }
    res.status(result.ok ? 200 : 400).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.post('/api/admin/fraud/clear', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const auth = authenticateAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const alertId = typeof req.body?.alertId === 'string' ? req.body.alertId.trim() : null;
    const playerRef = typeof req.body?.playerRef === 'string' ? req.body.playerRef.trim() : null;
    const result = botAdminService.clearFraudAlert({
      alertId,
      playerRef,
      adminUserId: auth.adminUserId,
    });
    res.status(result.ok ? 200 : 400).json({
      ...result,
      store: botAdminService.getStoreSnapshot(),
    });
  });

  app.options('/api/wallet/*', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.status(204).end();
  });

  app.use('/api/wallet', express.json({ limit: '16kb' }));

  app.get('/api/wallet/requests', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const queryPid = typeof req.query?.playerId === 'string' ? req.query.playerId : '';
    const identity = resolveWalletRequestIdentity(req, queryPid, 'Player');
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    res.json({
      ok: true,
      playerId: identity.playerId,
      hasApprovedFirstDeposit: botAdminService.hasPlayerApprovedFirstDeposit(identity.playerId),
      settings: botAdminService.getAppSettings(),
      requests: botAdminService.getPlayerWalletRequests(identity.playerId),
      pendingEffects: botAdminService.getPendingWalletEffectsForPlayer(identity.playerId),
    });
  });

  app.post('/api/wallet/requests', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const identity = resolveWalletRequestIdentity(
      req,
      req.body?.playerId,
      req.body?.playerName
    );
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    const result = botAdminService.createWalletTransferRequest({
      playerId: identity.playerId,
      telegramUserId: identity.telegramUserId,
      username: identity.username,
      displayName: identity.displayName,
      type: req.body?.type,
      amount: Number(req.body?.amount),
      paymentMethod: req.body?.paymentMethod,
      paymentMethodName: req.body?.paymentMethodName,
      accountNumber: req.body?.accountNumber,
      reference: req.body?.reference,
      availableWinBalance: Number(
        req.body?.availableWinBalance !== undefined
          ? req.body.availableWinBalance
          : req.body?.availableBalance
      ),
      availableBalance: Number(req.body?.availableBalance),
      idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '',
    });
    const statusCode = result.ok
      ? 201
      : result.code === 'RESTRICTED' || result.code === 'FIRST_DEPOSIT_REQUIRED'
        ? 403
        : 400;
    res.status(statusCode).json(result);
  });

  app.post('/api/wallet/transfer-to-play', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const identity = resolveWalletRequestIdentity(
      req,
      req.body?.playerId,
      req.body?.playerName
    );
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    const result = botAdminService.transferWinToPlay({
      playerId: identity.playerId,
      telegramUserId: identity.telegramUserId,
      username: identity.username,
      displayName: identity.displayName,
      amount: Number(req.body?.amount),
      idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '',
    });
    const statusCode = result.ok
      ? 200
      : result.code === 'RESTRICTED' || result.code === 'FIRST_DEPOSIT_REQUIRED'
        ? 403
        : 400;
    res.status(statusCode).json(result);
  });

  app.post('/api/wallet/effects/ack', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const identity = resolveWalletRequestIdentity(req, req.body?.playerId, 'Player');
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    const effectIds = Array.isArray(req.body?.effectIds)
      ? req.body.effectIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    if (effectIds.length > 0) {
      botAdminService.acknowledgeWalletEffectsForPlayer(identity.playerId, effectIds);
    }
    res.json({ ok: true });
  });

  app.post('/api/wallet/player/sync', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const identity = resolveWalletRequestIdentity(
      req,
      req.body?.playerId,
      req.body?.playerName
    );
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    const result = botAdminService.syncPlayerProfile({
      playerId: identity.playerId,
      telegramUserId: identity.telegramUserId,
      username: identity.username,
      displayName: identity.displayName,
      phoneNumber: typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '',
      language: typeof req.body?.language === 'string' ? req.body.language : null,
      referredBy: typeof req.body?.referredBy === 'string' ? req.body.referredBy : '',
    });
    const botUsername = botAdminService.getBotUsername();
    res.status(result.ok ? 200 : 400).json({
      ...result,
      botUsername,
      supportUrl: resolveSupportUrl(botUsername),
    });
  });

  app.post('/api/wallet/promo/redeem', (req, res) => {
    applyAdminCorsHeaders(req, res);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const identity = resolveWalletRequestIdentity(
      req,
      req.body?.playerId,
      req.body?.playerName
    );
    if (!identity.ok) {
      res.status(identity.status).json({ ok: false, error: identity.error });
      return;
    }
    const result = botAdminService.redeemPromoCode({
      playerId: identity.playerId,
      telegramUserId: identity.telegramUserId,
      username: identity.username,
      displayName: identity.displayName,
      code: typeof req.body?.code === 'string' ? req.body.code : '',
    });
    const statusCode = result.ok
      ? 200
      : result.code === 'RESTRICTED'
        ? 403
        : 400;
    res.status(statusCode).json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, servedPath) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (servedPath.endsWith('.html') || servedPath.endsWith('service-worker.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  const server = http.createServer(app);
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

  wss.on('connection', (ws: ExtendedWebSocket) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    sendPacket(ws, 'ROOM_SYNC', serializeRoomSyncPayload());

    ws.on('message', (data) => {
      handleClientMessage(ws, data.toString());
    });
  });

  // Authoritative 500ms room heartbeat (starts each intermission clean at 0 and claims gradually)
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
        Math.min(MAX_ROOM_PLAYERS, Number(appSettings?.botTargetCartellas ?? 55) || 0)
      );
      const currentBots = getBotEntries().length;

      let crowdChanged = false;
      if (
        remainingMs > 1000 &&
        now - room.lastCrowdTickAt >= 900 &&
        currentBots < targetBots &&
        getPlayersCount() < MAX_ROOM_PLAYERS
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

  // Keepalive WebSocket ping
  const wsKeepaliveInterval = setInterval(() => {
    for (const client of wss.clients) {
      const extClient = client as ExtendedWebSocket;
      if (extClient.isAlive === false) {
        extClient.terminate();
        continue;
      }
      extClient.isAlive = false;
      extClient.ping();
    }
  }, 30000);

  /* --------------------------------------------------------------------------
     Telegram Bot Launcher (Activated via TELEGRAM_BOT_TOKEN)
     -------------------------------------------------------------------------- */

  function startTelegramBotLauncher(): void {
    botAdminService.startTelegramBotPolling({
      resolveTelegramWebAppUrl,
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`DIL BINGO server listening on http://${HOST}:${PORT}`);
    logStartupDiagnostics();
    startTelegramBotLauncher();
  });

  let shuttingDown = false;
  const shutdownGracefully = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[DIL BINGO] Received ${signal}, shutting down cleanly...`);
    clearInterval(roomTickInterval);
    clearInterval(wsKeepaliveInterval);
    botAdminService.stopTelegramBotPolling?.();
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
  };

  process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
  process.on('SIGINT', () => shutdownGracefully('SIGINT'));
}

type HostMode = 'public-https' | 'preview-or-proxy' | 'local';
type RuntimePlatform = 'render' | 'railway' | 'koyeb' | 'cloud-run' | 'local';

interface RuntimeEnvironmentInfo {
  port: number;
  host: string;
  platform: RuntimePlatform;
  hostMode: HostMode;
  hasPublicHttpsUrl: boolean;
  publicUrl: string | null;
  telegramBotConfigured: boolean;
}

let discoveredForwardedWebAppUrl: string | null = null;
const lastSeenForwardedInfo: {
  proto: string | null;
  host: string | null;
  isPreviewProxy: boolean;
} = {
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

function isAuthenticatedPreviewHost(hostname: string): boolean {
  if (typeof hostname !== 'string') return false;
  return /^ais-dev-.*\.run\.app$/i.test(hostname.trim());
}

function isSafePublicTelegramHost(hostname: string): boolean {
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

function parseRawHttpUrl(rawUrl: string | undefined, defaultScheme = 'https'): URL | null {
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

function normalizePublicWebAppUrl(rawUrl: string | undefined, defaultScheme = 'https'): string | null {
  const parsed = parseRawHttpUrl(rawUrl, defaultScheme);
  if (!parsed || parsed.protocol !== 'https:') {
    return null;
  }
  if (!isSafePublicTelegramHost(parsed.hostname)) {
    return null;
  }
  return parsed.origin;
}

function captureWebAppUrlFromHeaders(headers: http.IncomingHttpHeaders): void {
  if (!headers) return;
  const rawProto =
    typeof headers['x-forwarded-proto'] === 'string'
      ? headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
      : '';
  const rawHostHeader = headers['x-forwarded-host'] || headers.host;
  const rawHost =
    typeof rawHostHeader === 'string' ? rawHostHeader.split(',')[0].trim() : '';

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
    botAdminService?.triggerMenuButtonSync?.();
  } catch {
    // Ignore malformed forwarded headers
  }
}

function getConfiguredAllowedCorsOrigins(): Set<string> {
  const rawList = [
    PUBLIC_HTTPS_URL,
    WEBAPP_URL,
    process.env.PUBLIC_HTTPS_URL,
    process.env.FRONTEND_URL,
    process.env.CORS_ORIGIN,
    process.env.WEBAPP_URL,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(',');

  const allowed = new Set<string>();
  for (const part of rawList.split(',')) {
    const parsed = parseRawHttpUrl(part, 'https');
    if (parsed) {
      allowed.add(parsed.origin.toLowerCase());
    }
  }
  return allowed;
}

function applyPublicCorsHeaders(req: express.Request, res: express.Response): void {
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

function applyAdminCorsHeaders(req: express.Request, res: express.Response): void {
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

const MAX_TELEGRAM_INIT_DATA_AGE_SEC = 86400;

function verifyTelegramWebAppInitData(
  initDataRaw: string,
  botToken: string
): { ok: true; user: Record<string, unknown> } | { ok: false; error: string } {
  if (typeof initDataRaw !== 'string' || !initDataRaw.trim() || initDataRaw.length > 8192) {
    return { ok: false, error: 'Missing Telegram initData.' };
  }
  if (typeof botToken !== 'string' || !botToken.trim()) {
    return { ok: false, error: 'Telegram bot token is not configured.' };
  }

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initDataRaw.trim());
  } catch {
    return { ok: false, error: 'Malformed Telegram initData.' };
  }

  const receivedHash = (params.get('hash') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) {
    return { ok: false, error: 'Missing or invalid Telegram signature.' };
  }

  const pairs: string[] = [];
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
  let userObj: Record<string, unknown>;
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

function extractTelegramInitDataFromRequest(req: http.IncomingMessage): string {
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

function authenticateAdminRequest(
  req: http.IncomingMessage
): { ok: true; adminUserId: string; user: Record<string, unknown> } | { ok: false; status: number; error: string } {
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
  if (!isAuthorizedSuperAdmin(rawUserId as string | number, verified.user)) {
    return { ok: false, status: 403, error: 'Access Denied.' };
  }
  return {
    ok: true,
    adminUserId: String(rawUserId),
    user: verified.user,
  };
}

function resolveWalletRequestIdentity(
  req: http.IncomingMessage,
  rawPlayerId: unknown,
  rawDisplayName: unknown
):
  | {
      ok: true;
      playerId: string;
      telegramUserId: string | null;
      username: string;
      displayName: string;
    }
  | { ok: false; status: number; error: string } {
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

function resolveTelegramWebAppUrl(): string | null {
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

function inspectRuntimeEnvironment(): RuntimeEnvironmentInfo {
  const platform: RuntimePlatform =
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

  const hostMode: HostMode = publicUrl
    ? 'public-https'
    : isAuthenticatedPreview || Boolean(lastSeenForwardedInfo.proto && lastSeenForwardedInfo.proto !== 'https')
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

function getRoomSecondsLeft(): number {
  const now = Date.now();
  if (room.phase === 'INTERMISSION') {
    return Math.max(0, Math.ceil((room.intermissionEndsAt - now) / 1000));
  }
  if (room.roundConcluded || room.nextDrawAt <= 0) {
    return 0;
  }
  return Math.max(0, Math.ceil((room.nextDrawAt - now) / 1000));
}

function resolveBotStateFilePath(): string {
  const customFile =
    typeof process.env.STATE_FILE_PATH === 'string' ? process.env.STATE_FILE_PATH.trim() : '';
  if (customFile) return path.resolve(customFile);
  const customDir = typeof process.env.DATA_DIR === 'string' ? process.env.DATA_DIR.trim() : '';
  if (customDir) return path.resolve(customDir, 'dil-bingo-bot-state.json');
  return path.resolve(process.cwd(), 'data', 'dil-bingo-bot-state.json');
}

function resolveSupportUrl(botUsername: string | null): string | null {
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
    maxPlayers: MAX_ROOM_PLAYERS,
    derash,
    derashPool: derash,
    appSettings:
      typeof botAdminService !== 'undefined' && typeof botAdminService.getAppSettings === 'function'
        ? botAdminService.getAppSettings()
        : undefined,
  };
}

function logStartupDiagnostics(): void {
  const diag = inspectRuntimeEnvironment();
  const storageOk =
    typeof botAdminService.verifyPersistence === 'function' ? botAdminService.verifyPersistence() : true;
  console.log(
    [
      '[DIL BINGO] Runtime Diagnostics:',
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

const botAdminService = createBotAdminService({
  stateFilePath: resolveBotStateFilePath(),
  getRoomSnapshot: () => {
    const envInfo = inspectRuntimeEnvironment();
    const secondsLeft = getRoomSecondsLeft();
    return {
      roomNumber: room.roomNumber,
      phase: room.phase,
      secondsLeft,
      playersCount: getPlayersCount(),
      humanPlayersCount: getRealHumanEntries().length,
      maxPlayers: MAX_ROOM_PLAYERS,
      derash: getServerDerashPool(),
      hostMode: envInfo.hostMode,
      platform: envInfo.platform,
      publicUrl: envInfo.publicUrl,
    };
  },
  getRoomStatusMessage: () => {
    const secondsLeft = getRoomSecondsLeft();
    const phaseLabel = room.phase === 'INTERMISSION' ? '45s Intermission' : 'Live Game';
    const playersCount = getPlayersCount();
    const derashPool = getServerDerashPool().toLocaleString('en-US');

    return [
      `DIL BINGO · Room #${room.roomNumber}`,
      `Phase: ${phaseLabel} (${room.phase})`,
      `Seconds Left: ${secondsLeft}s`,
      `Players: ${playersCount} / ${MAX_ROOM_PLAYERS}`,
      `DERASH Pool: ${derashPool} Virtual Credits`,
    ].join('\n');
  },
  pushPlayerCreditsWs: (playerId, grants) => {
    let sent = false;
    if (!wss) return false;
    for (const client of wss.clients) {
      const extClient = client as ExtendedWebSocket;
      if (extClient.playerId === playerId && extClient.readyState === WebSocket.OPEN) {
        sendPacket(extClient, 'VIRTUAL_CREDITS_GRANTED', { grants });
        sent = true;
      }
    }
    return sent;
  },
  pushPlayerWalletDecisionWs: (playerId, effects, playerRequests) => {
    let sent = false;
    if (!wss) return false;
    for (const client of wss.clients) {
      const extClient = client as ExtendedWebSocket;
      if (extClient.playerId === playerId && extClient.readyState === WebSocket.OPEN) {
        sendPacket(extClient, 'WALLET_REQUEST_DECIDED', {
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
      const extClient = client as ExtendedWebSocket;
      if (extClient.playerId === playerId && extClient.readyState === WebSocket.OPEN) {
        sendPacket(extClient, 'ACCOUNT_STATUS', { isRestricted });
      }
    }
  },
});

  restoreRoomStateIfValid();

  startServer().catch((err) => {
  console.error('Failed to start DIL BINGO server:', err);
  process.exit(1);
});
