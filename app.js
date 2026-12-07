/* ==========================================================================
   DIL BINGO — Vanilla JS Multiplayer Engine & UI Controller
   ========================================================================== */

'use strict';

const STORAGE_KEY = 'dil_bingo_state_v2';
const ROOM_SYNC_KEY = 'dil_bingo_shared_room_v2';
const ROOM_CHANNEL_NAME = 'dil_bingo_room_v2';
const INTERMISSION_SECONDS = 45;
const AUTO_DRAW_MS = 3500;
const TOTAL_CARTELLAS = 300;
const MAX_ROOM_PLAYERS = 300;
const MAX_CARTELLAS_PER_PLAYER = 3;
const DERASH_PAYOUT_RATE = 0.8; // 80% of total placed stakes (20% house fee)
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

// Edit accountHolderName and accountNumber below to change receiver deposit details per payment method.
const PAYMENT_METHODS = {
  telebirr: {
    id: 'telebirr',
    name: 'Telebirr',
    type: 'Mobile Wallet',
    kind: 'phone',
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0911002510',
    depositTitle: 'Send via Telebirr App or *127#',
    depositAccount: 'FOXBINGO Telebirr: 0911002510',
    depositNote: 'Transfer your chosen ETB amount to the account above, then enter your Telebirr number and transaction reference.',
    withdrawTitle: 'Withdraw to Telebirr Wallet',
    withdrawNote: 'Enter your registered Telebirr mobile number and full name to withdraw ETB.',
    accountLabelDeposit: 'Your Telebirr Phone Number',
    accountLabelWithdraw: 'Destination Telebirr Number',
    accountPlaceholder: 'e.g. 0912345678',
    refLabelDeposit: 'Telebirr Transaction Ref / Sender Name',
    refPlaceholderDeposit: 'e.g. TX26120984 or Abebe Kebede',
    refLabelWithdraw: 'Telebirr Account Holder Name',
    refPlaceholderWithdraw: 'e.g. Abebe Kebede',
  },
  cbe: {
    id: 'cbe',
    name: 'CBE',
    type: 'Bank Account',
    kind: 'account',
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '1000482910537',
    depositTitle: 'Transfer via Commercial Bank of Ethiopia (CBE)',
    depositAccount: 'CBE Account: 1000482910537 · FOXBINGO Official',
    depositNote: 'Send via CBE Mobile Banking or branch to the account above, then enter your CBE account and FT reference.',
    withdrawTitle: 'Withdraw to CBE Bank Account',
    withdrawNote: 'Enter your 13-digit CBE account number and account holder full name.',
    accountLabelDeposit: 'Your CBE Account Number',
    accountLabelWithdraw: 'Destination CBE Account Number',
    accountPlaceholder: 'e.g. 1000123456789',
    refLabelDeposit: 'CBE FT Reference / Sender Name',
    refPlaceholderDeposit: 'e.g. FT26120CBE45 or Sender Name',
    refLabelWithdraw: 'CBE Account Holder Full Name',
    refPlaceholderWithdraw: 'e.g. Abebe Kebede',
  },
  cbe_birr: {
    id: 'cbe_birr',
    name: 'CBE Birr',
    type: 'Mobile Money',
    kind: 'phone',
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0911008470',
    depositTitle: 'Send via CBE Birr App or *847#',
    depositAccount: 'FOXBINGO CBE Birr: 0911008470',
    depositNote: 'Pay with CBE Birr to the number above, then provide your CBE Birr mobile number and receipt reference.',
    withdrawTitle: 'Withdraw to CBE Birr Wallet',
    withdrawNote: 'Enter your CBE Birr mobile number and registered full name.',
    accountLabelDeposit: 'Your CBE Birr Phone Number',
    accountLabelWithdraw: 'Destination CBE Birr Number',
    accountPlaceholder: 'e.g. 0911223344',
    refLabelDeposit: 'CBE Birr Receipt Ref / Sender Name',
    refPlaceholderDeposit: 'e.g. CB8472910 or Sender Name',
    refLabelWithdraw: 'CBE Birr Account Holder Name',
    refPlaceholderWithdraw: 'e.g. Abebe Kebede',
  },
  awash: {
    id: 'awash',
    name: 'Awash Bank',
    type: 'Bank Account',
    kind: 'account',
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0132089145200',
    depositTitle: 'Transfer via Awash Bank (AwashBirr / Branch)',
    depositAccount: 'Awash Account: 0132089145200 · FOXBINGO Official',
    depositNote: 'Send ETB to the Awash account above, then enter your account number and reference.',
    withdrawTitle: 'Withdraw to Awash Bank Account',
    withdrawNote: 'Enter your Awash Bank account number and account holder full name.',
    accountLabelDeposit: 'Your Awash Bank Account Number',
    accountLabelWithdraw: 'Destination Awash Account Number',
    accountPlaceholder: 'e.g. 0132012345678',
    refLabelDeposit: 'Awash Reference ID / Sender Name',
    refPlaceholderDeposit: 'e.g. AW26120911 or Sender Name',
    refLabelWithdraw: 'Awash Account Holder Full Name',
    refPlaceholderWithdraw: 'e.g. Abebe Kebede',
  },
};

const PAYMENT_METHOD_SVGS = Object.freeze({
  telebirr: `<svg viewBox="0 0 40 40" class="pm-logo-svg" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#00AEEF"/><path d="M0 27 L40 16 L40 40 L0 40 Z" fill="#8DC63F"/><rect x="13" y="8" width="14" height="24" rx="3.5" fill="#FFFFFF"/><rect x="15.5" y="11" width="9" height="14.5" rx="1.5" fill="#0088CC"/><circle cx="20" cy="28.7" r="1.4" fill="#00AEEF"/><path d="M17.5 18.2 C19.5 16.4 21.8 16.4 22.8 18.2" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>`,
  cbe: `<svg viewBox="0 0 40 40" class="pm-logo-svg" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#6A1B9A"/><circle cx="20" cy="20" r="15" fill="#4A148C" stroke="#FFD700" stroke-width="1.8"/><path d="M20 9 L30 15.5 H10 Z" fill="#FFD700"/><rect x="12.5" y="17" width="3" height="9" rx="0.8" fill="#FFD700"/><rect x="18.5" y="17" width="3" height="9" rx="0.8" fill="#FFD700"/><rect x="24.5" y="17" width="3" height="9" rx="0.8" fill="#FFD700"/><rect x="10.5" y="27.2" width="19" height="2.4" rx="1" fill="#FFD700"/></svg>`,
  cbe_birr: `<svg viewBox="0 0 40 40" class="pm-logo-svg" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#7B1FA2"/><path d="M0 28 C14 23 26 32 40 24 L40 40 L0 40 Z" fill="#00C853"/><rect x="11" y="9" width="18" height="20" rx="4" fill="#FFFFFF"/><circle cx="20" cy="19" r="5.5" fill="#FFB300"/><text x="20" y="21.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="7.5" font-weight="800" fill="#4A148C">Br</text></svg>`,
  awash: `<svg viewBox="0 0 40 40" class="pm-logo-svg" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#0D47A1"/><path d="M20 7 L31 28 H25.2 L20 17.5 L14.8 28 H9 Z" fill="#FF8F00"/><path d="M7 29.5 C13 26.2 19 32.5 26 29.2 C29.5 27.6 32 28.2 34 29.5 L34 33 C30.5 31.2 27.5 31.4 24.5 32.8 C18.5 35.4 12.5 30 7 32.8 Z" fill="#FFB300"/></svg>`,
});

function normalizePaymentMethodKey(rawMethod) {
  if (typeof rawMethod !== 'string') return '';
  const clean = rawMethod.trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('telebirr') || clean === 'tb') return 'telebirr';
  if (clean.includes('cbe_birr') || clean.includes('cbe birr') || clean.includes('cbebirr')) {
    return 'cbe_birr';
  }
  if (clean.includes('awash')) return 'awash';
  if (clean === 'cbe' || clean.includes('commercial bank') || clean.includes('cbe (')) {
    return 'cbe';
  }
  return '';
}

function renderPaymentMethodBadge(methodOrText, sizeClass = '') {
  const key = normalizePaymentMethodKey(methodOrText);
  if (!key || !PAYMENT_METHOD_SVGS[key]) return '';
  const label = PAYMENT_METHODS[key] ? PAYMENT_METHODS[key].name : key;
  const cls = sizeClass ? `pm-inline-logo ${sizeClass}` : 'pm-inline-logo';
  return `<span class="${cls}" title="${escapeHtml(label)}">${PAYMENT_METHOD_SVGS[key]}</span>`;
}

function getPaymentMethodConfig(methodId) {
  const base = PAYMENT_METHODS[methodId] || PAYMENT_METHODS.telebirr;
  const overrides =
    typeof runtime !== 'undefined' &&
    runtime?.appSettings?.paymentAccounts &&
    typeof runtime.appSettings.paymentAccounts === 'object'
      ? runtime.appSettings.paymentAccounts[base.id]
      : null;
  if (!overrides || typeof overrides !== 'object') {
    return base;
  }
  const accountHolderName =
    typeof overrides.accountHolderName === 'string' && overrides.accountHolderName.trim()
      ? overrides.accountHolderName.trim()
      : base.accountHolderName;
  const accountNumber =
    typeof overrides.accountNumber === 'string' && overrides.accountNumber.trim()
      ? overrides.accountNumber.trim()
      : base.accountNumber;
  const depositNote =
    typeof overrides.instructions === 'string' && overrides.instructions.trim()
      ? overrides.instructions.trim()
      : base.depositNote;
  return {
    ...base,
    accountHolderName,
    accountNumber,
    depositAccount: `${base.name}: ${accountNumber} · ${accountHolderName}`,
    depositNote,
  };
}

function generateIdempotencyKey(prefix = 'idemp') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function inferPaymentMethodFromTx(tx) {
  if (!tx || typeof tx !== 'object') return '';
  if (tx.paymentMethod) {
    const direct = normalizePaymentMethodKey(String(tx.paymentMethod));
    if (direct) return direct;
  }
  return normalizePaymentMethodKey(String(tx.label || ''));
}

const TELEGRAM_THEME_COLOR = '#0b1120';

function getTelegramWebApp() {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram && window.Telegram.WebApp;
  if (!tg || typeof tg !== 'object') return null;
  return tg;
}

function normalizeLanguageCode(rawLang) {
  if (typeof rawLang !== 'string') return null;
  const clean = rawLang.trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'om' || clean.startsWith('om-') || clean.startsWith('om_') || clean === 'oromo') {
    return 'om';
  }
  if (clean === 'am' || clean.startsWith('am-') || clean.startsWith('am_') || clean === 'amharic') {
    return 'am';
  }
  if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_') || clean === 'english') {
    return 'en';
  }
  return null;
}

function getTelegramUserProfile(tg) {
  const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (!user || user.id === undefined || user.id === null) return null;
  const rawId = String(user.id).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!rawId) return null;

  const firstName = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  const lastName = typeof user.last_name === 'string' ? user.last_name.trim() : '';
  const username = typeof user.username === 'string' ? user.username.trim().replace(/^@+/, '') : '';
  const languageCode =
    typeof user.language_code === 'string' ? user.language_code.trim().toLowerCase() : '';
  const lastInitial = lastName ? ` ${lastName.charAt(0).toUpperCase()}.` : '';
  let displayName = `${firstName}${lastInitial}`.trim();
  if (!displayName && username) {
    displayName = username;
  }
  if (!displayName) {
    displayName = `Player ${rawId.slice(-4)}`;
  }

  return {
    telegramId: rawId,
    playerId: `tg_${rawId}`,
    username,
    languageCode,
    displayName: displayName.slice(0, 20),
  };
}

function parseLaunchParams() {
  const result = {
    tab: null,
    ref: null,
    lang: null,
    phone: '',
  };
  const allowedTabs = new Set(['game', 'scores', 'history', 'wallet', 'profile', 'admin']);

  if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string') {
    try {
      const qs = new URLSearchParams(window.location.search);
      const rawTab = (qs.get('tab') || '').trim().toLowerCase();
      if (allowedTabs.has(rawTab)) {
        result.tab = rawTab;
      }
      const rawLang = qs.get('lang');
      const parsedLang = normalizeLanguageCode(rawLang || '');
      if (parsedLang) {
        result.lang = parsedLang;
      }
      const rawRef = (qs.get('ref') || qs.get('start') || '').trim();
      if (rawRef && /^[a-zA-Z0-9_-]{3,80}$/.test(rawRef)) {
        result.ref = rawRef;
      }
      const rawPhone = (qs.get('phone') || '').trim();
      if (rawPhone) {
        const cleanPhone = rawPhone.replace(/[^\d+]/g, '').slice(0, 20);
        if (cleanPhone.length >= 7) {
          result.phone = cleanPhone;
        }
      }
    } catch {
      // Ignore malformed query parameters
    }
  }

  const tg = getTelegramWebApp();
  const startParam =
    tg && tg.initDataUnsafe && typeof tg.initDataUnsafe.start_param === 'string'
      ? tg.initDataUnsafe.start_param.trim()
      : '';
  if (startParam) {
    const tokens = startParam.split('__');
    for (const token of tokens) {
      const clean = token.trim();
      if (!clean) continue;
      if (clean.startsWith('tab_')) {
        const candidateTab = clean.slice(4).toLowerCase();
        if (allowedTabs.has(candidateTab) && !result.tab) {
          result.tab = candidateTab;
        }
      } else if (clean.startsWith('lang_')) {
        const candidateLang = normalizeLanguageCode(clean.slice(5));
        if (candidateLang && !result.lang) {
          result.lang = candidateLang;
        }
      } else if (clean.startsWith('ref_')) {
        const candidateRef = clean.slice(4);
        if (/^[a-zA-Z0-9_-]{3,80}$/.test(candidateRef) && !result.ref) {
          result.ref = candidateRef;
        }
      } else if (!result.ref && /^[a-zA-Z0-9_-]{4,80}$/.test(clean)) {
        result.ref = clean;
      }
    }
  }

  return result;
}

const telegramInitialProfile = getTelegramUserProfile(getTelegramWebApp());
const launchParams = parseLaunchParams();

function parseClientAdminTelegramIds() {
  const sources = [];
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (typeof import.meta.env.VITE_ADMIN_TELEGRAM_IDS === 'string') {
      sources.push(import.meta.env.VITE_ADMIN_TELEGRAM_IDS);
    }
    if (typeof import.meta.env.VITE_ADMIN_TELEGRAM_ID === 'string') {
      sources.push(import.meta.env.VITE_ADMIN_TELEGRAM_ID);
    }
  }
  if (typeof window !== 'undefined' && window.ADMIN_TELEGRAM_IDS !== undefined) {
    if (Array.isArray(window.ADMIN_TELEGRAM_IDS)) {
      sources.push(window.ADMIN_TELEGRAM_IDS.join(','));
    } else if (typeof window.ADMIN_TELEGRAM_IDS === 'string') {
      sources.push(window.ADMIN_TELEGRAM_IDS);
    }
  }
  const seen = new Set();
  for (const token of sources.join(',').split(/[\s,;]+/)) {
    const clean = token.trim();
    if (/^\d{4,20}$/.test(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

const CLIENT_ADMIN_TELEGRAM_IDS = parseClientAdminTelegramIds();

function getCurrentTelegramUserId() {
  const liveProfile = getTelegramUserProfile(getTelegramWebApp());
  if (liveProfile && /^\d{4,20}$/.test(liveProfile.telegramId)) {
    return liveProfile.telegramId;
  }
  if (
    state &&
    state.profile &&
    typeof state.profile.telegramId === 'string' &&
    /^\d{4,20}$/.test(state.profile.telegramId)
  ) {
    return state.profile.telegramId;
  }
  return null;
}

function getTelegramInitDataRaw() {
  const tg = getTelegramWebApp();
  return tg && typeof tg.initData === 'string' ? tg.initData.trim() : '';
}

const PEER_ID = telegramInitialProfile
  ? telegramInitialProfile.playerId
  : typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `peer-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;

/* --------------------------------------------------------------------------
   Deterministic Cartella Generator (1–300)
   -------------------------------------------------------------------------- */

const cartellaCache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCartellaGrid(id) {
  if (cartellaCache.has(id)) {
    return cartellaCache.get(id);
  }
  const rng = mulberry32(id * 2654435761 + 104729);
  const ranges = [
    [1, 15],
    [16, 30],
    [31, 45],
    [46, 60],
    [61, 75],
  ];

  // Build columns then transpose to rows [row][col]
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

function getBallLetter(num) {
  if (num <= 15) return 'B';
  if (num <= 30) return 'I';
  if (num <= 45) return 'N';
  if (num <= 60) return 'G';
  return 'O';
}

function formatBall(num) {
  return `${getBallLetter(num)}-${num}`;
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

/* --------------------------------------------------------------------------
   Winning Pattern Evaluation (Any Line, Four Corners, X-Pattern, Full House)
   -------------------------------------------------------------------------- */

const FREE_CELL_INDEX = 12; // Center FREE space (row 2, col 2) on a 0–24 5x5 grid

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

const TWO_LINES_DEF = {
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

const SINGLE_LINE_FALLBACK = {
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

function getMarkedCellIndices(grid, calledSet, markedSet = null, calledNumbersList = null) {
  const markedIndices = new Set();
  const hasCalledArray = Array.isArray(calledNumbersList);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c;
      const val = grid[r][c];
      if (idx === FREE_CELL_INDEX && val === 'FREE') {
        markedIndices.add(idx);
        continue;
      }
      const isCalled =
        typeof val === 'number' &&
        calledSet.has(val) &&
        (!hasCalledArray || calledNumbersList.includes(val));
      if (isCalled && (!markedSet || markedSet.has(val))) {
        markedIndices.add(idx);
      }
    }
  }
  return markedIndices;
}

function resolveVerifiedMarkedIndices(grid, calledSet, markedCells) {
  const calledIndices = getMarkedCellIndices(grid, calledSet, null, null);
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
   Web Audio API Synthesized Sound Effects
   -------------------------------------------------------------------------- */

let audioCtx = null;

function ensureAudioContext() {
  try {
    const AudioContextCtor =
      window.AudioContext || /** @type {typeof AudioContext | undefined} */ (window.webkitAudioContext);
    if (!AudioContextCtor) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextCtor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function unlockAudioContext() {
  ensureAudioContext();
}

function triggerTelegramHaptic(kind = 'light') {
  if (!state?.profile?.soundEnabled) return;
  try {
    const tg = getTelegramWebApp();
    const haptic = tg && tg.HapticFeedback;
    if (!haptic) return;
    if (kind === 'success' || kind === 'warning' || kind === 'error') {
      if (typeof haptic.notificationOccurred === 'function') {
        haptic.notificationOccurred(kind);
      }
    } else if (typeof haptic.impactOccurred === 'function') {
      haptic.impactOccurred(kind);
    }
  } catch {
    // Ignore haptic errors on unsupported Telegram clients
  }
}

function playSound(type) {
  if (!state.profile.soundEnabled) return;

  if (type === 'ball') triggerTelegramHaptic('light');
  else if (type === 'daub') triggerTelegramHaptic('light');
  else if (type === 'place') triggerTelegramHaptic('medium');
  else if (type === 'unlock') triggerTelegramHaptic('light');
  else if (type === 'one_away') triggerTelegramHaptic('warning');
  else if (type === 'win') triggerTelegramHaptic('success');
  else if (type === 'error') triggerTelegramHaptic('error');

  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const triggerNote = (
      freq,
      startOffset,
      duration,
      gainPeak = 0.08,
      wave = 'sine',
      endFreq = null
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (type === 'ball') {
      // Crisp ball-draw chime
      triggerNote(660, 0, 0.14, 0.07, 'triangle');
      triggerNote(880, 0.06, 0.18, 0.055, 'sine');
    } else if (type === 'daub') {
      // Soft tactile mark pop
      triggerNote(520, 0, 0.075, 0.045, 'sine', 640);
    } else if (type === 'place') {
      // Cartella lock confirmation
      triggerNote(440, 0, 0.12, 0.07, 'triangle');
      triggerNote(587.33, 0.08, 0.18, 0.08, 'triangle');
    } else if (type === 'unlock') {
      // Soft cartella unlock tone
      triggerNote(520, 0, 0.1, 0.055, 'triangle', 390);
    } else if (type === 'one_away') {
      // Subtle "1 away from BINGO" alert chime
      triggerNote(740, 0, 0.11, 0.065, 'triangle');
      triggerNote(987.77, 0.08, 0.17, 0.075, 'sine');
    } else if (type === 'win') {
      // Celebration BINGO fanfare
      triggerNote(523.25, 0, 0.2, 0.085, 'triangle');
      triggerNote(659.25, 0.09, 0.2, 0.085, 'triangle');
      triggerNote(783.99, 0.18, 0.22, 0.09, 'triangle');
      triggerNote(1046.5, 0.28, 0.48, 0.11, 'sine');
      triggerNote(523.25, 0.28, 0.45, 0.05, 'sine');
    } else if (type === 'error') {
      // Gentle alert double-tone on invalid action
      triggerNote(240, 0, 0.11, 0.055, 'triangle');
      triggerNote(180, 0.1, 0.14, 0.055, 'triangle');
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}

/* --------------------------------------------------------------------------
   Voice Ball Callout (Web Speech API)
   -------------------------------------------------------------------------- */

function cancelSpeechCallout() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }
}

function speakBallCallout(num) {
  if (!state.profile.voiceEnabled) return;
  if (runtime.activeTab !== 'game' || runtime.gameScreen !== 'room') return;
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const letter = getBallLetter(num);
    const utterance = new SpeechSynthesisUtterance(`${letter} ${num}`);
    utterance.lang = 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.volume = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors
  }
}

/* --------------------------------------------------------------------------
   Persisted State & Defaults
   -------------------------------------------------------------------------- */

function getAvatarGlyph(name, avatarIcon) {
  if (avatarIcon && avatarIcon !== 'initial') {
    return avatarIcon;
  }
  return (name || 'Y').trim().charAt(0).toUpperCase() || 'Y';
}

function normalizeWsEndpointUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  let candidate = rawUrl.trim();
  if (!candidate || candidate.startsWith('MY_')) return '';
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `wss://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') parsed.protocol = 'wss:';
    else if (parsed.protocol === 'http:') parsed.protocol = 'ws:';
    else if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') return '';

    const hostLower = parsed.hostname.toLowerCase();
    if (
      /^ais-dev-.*\.run\.app$/i.test(hostLower) ||
      hostLower.endsWith('.netlify.app') ||
      hostLower.endsWith('.netlify.com') ||
      hostLower.endsWith('.github.io')
    ) {
      return '';
    }
    if (
      import.meta.env?.PROD &&
      (hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0')
    ) {
      return '';
    }
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = '/ws';
    }
    return parsed.toString().replace(/\/+$/, '') === parsed.origin
      ? `${parsed.origin}/ws`
      : parsed.toString();
  } catch {
    return '';
  }
}

function getConfiguredBackendApiUrl() {
  const runtimeApi =
    typeof window !== 'undefined' && typeof window.DIL_BINGO_API_URL === 'string'
      ? window.DIL_BINGO_API_URL.trim()
      : '';
  const envApi =
    typeof import.meta.env?.VITE_API_URL === 'string' ? import.meta.env.VITE_API_URL.trim() : '';
  const candidate = runtimeApi || envApi;
  if (candidate && !candidate.startsWith('MY_')) {
    try {
      const normalized = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)
        ? candidate
        : `https://${candidate}`;
      const parsed = new URL(normalized);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed API URL
    }
  }
  const wsUrl = getDefaultWebSocketUrl();
  if (wsUrl) {
    try {
      const parsedWs = new URL(wsUrl);
      const httpProto = parsedWs.protocol === 'wss:' ? 'https:' : 'http:';
      return `${httpProto}//${parsedWs.host}`;
    } catch {
      // Ignore malformed WS URL
    }
  }
  return '';
}

function getDefaultWebSocketUrl() {
  const runtimeWs =
    typeof window !== 'undefined' && typeof window.DIL_BINGO_WS_URL === 'string'
      ? normalizeWsEndpointUrl(window.DIL_BINGO_WS_URL)
      : '';
  if (runtimeWs) return runtimeWs;

  const envWs =
    typeof import.meta.env?.VITE_WS_URL === 'string'
      ? normalizeWsEndpointUrl(import.meta.env.VITE_WS_URL)
      : '';
  if (envWs) return envWs;

  const runtimeApi =
    typeof window !== 'undefined' && typeof window.DIL_BINGO_API_URL === 'string'
      ? normalizeWsEndpointUrl(window.DIL_BINGO_API_URL)
      : '';
  if (runtimeApi) return runtimeApi;

  const envApi =
    typeof import.meta.env?.VITE_API_URL === 'string'
      ? normalizeWsEndpointUrl(import.meta.env.VITE_API_URL)
      : '';
  if (envApi) return envApi;

  if (
    typeof window !== 'undefined' &&
    window.location &&
    /^https?:/i.test(window.location.protocol)
  ) {
    const hostLower = (window.location.hostname || '').toLowerCase();
    // Static hosts (Netlify / GitHub Pages) do not host the Node.js WebSocket server
    if (
      hostLower.endsWith('.netlify.app') ||
      hostLower.endsWith('.netlify.com') ||
      hostLower.endsWith('.github.io')
    ) {
      return '';
    }
    return `${window.location.origin.replace(/^http/i, 'ws')}/ws`;
  }
  return '';
}

function isStaleOrInvalidWsUrlForOrigin(wsUrl) {
  if (!isValidWebSocketUrl(wsUrl)) return true;
  try {
    const parsed = new URL(wsUrl.trim());
    const hostLower = parsed.hostname.toLowerCase();
    if (
      /^ais-dev-.*\.run\.app$/i.test(hostLower) ||
      hostLower.endsWith('.netlify.app') ||
      hostLower.endsWith('.netlify.com') ||
      hostLower.endsWith('.github.io')
    ) {
      return true;
    }
    if (
      typeof window !== 'undefined' &&
      window.location &&
      window.location.protocol === 'https:'
    ) {
      if (parsed.protocol !== 'wss:') return true;
      if (
        hostLower === 'localhost' ||
        hostLower === '127.0.0.1' ||
        hostLower === '0.0.0.0' ||
        hostLower.endsWith('.local')
      ) {
        return true;
      }
    }
    const pageHost =
      typeof window !== 'undefined' && window.location
        ? (window.location.hostname || '').toLowerCase()
        : '';
    const isPageLocal = pageHost === 'localhost' || pageHost === '127.0.0.1';
    if (
      !isPageLocal &&
      (hostLower === 'localhost' || hostLower === '127.0.0.1' || hostLower === '0.0.0.0')
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

const DEFAULT_WELCOME_MESSAGE = [
  '🦊 Welcome to FOXBINGO!',
  '🎁 Register now and get {welcomeBonus}.00 ETB Welcome Bonus in your Play Wallet.',
  '🤝 Invite friends to earn +{inviteBonus} ETB per friend!',
].join('\n');

const DEFAULT_REG_COMPLETE_MESSAGE = [
  '✅ Registration Complete!',
  '🎉 Your {welcomeBonus}.00 ETB Welcome Bonus has been credited to your Play Wallet.',
  'Use the menu below to launch the game, check balance, or invite friends!',
].join('\n');

const DEFAULT_SHARE_DESCRIPTION =
  'Join me on FOXBINGO Live Multiplayer Arena! Lock up to 3 cartellas, enjoy fast 45s rounds, and earn welcome & referral rewards:';

const DEFAULT_PAYMENT_ACCOUNTS = Object.freeze({
  telebirr: Object.freeze({
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0911002510',
    instructions:
      'Transfer your chosen ETB amount to the Telebirr account above, then enter your Telebirr number and transaction reference.',
  }),
  cbe: Object.freeze({
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '1000482910537',
    instructions:
      'Send via CBE Mobile Banking or branch to the account above, then enter your CBE account and FT reference.',
  }),
  cbe_birr: Object.freeze({
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0911008470',
    instructions:
      'Pay with CBE Birr to the number above, then provide your CBE Birr mobile number and receipt reference.',
  }),
  awash: Object.freeze({
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '0132089145200',
    instructions:
      'Send ETB to the Awash Bank account above, then enter your account number and transaction reference.',
  }),
});

const DEFAULT_APP_SETTINGS = Object.freeze({
  registrationBonus: 20,
  inviteBonus: 10,
  firstDepositBonusPercent: 10,
  minDeposit: 50,
  maxDeposit: 10000,
  minWithdraw: 100,
  maxWithdraw: 20000,
  requireFirstApprovedDeposit: true,
  minWinToPlayTransfer: 10,
  botTargetCartellas: 55,
  welcomeMessage: DEFAULT_WELCOME_MESSAGE,
  registrationCompleteMessage: DEFAULT_REG_COMPLETE_MESSAGE,
  officialChannelUrl: '',
  supportUsername: '',
  shareDescription: DEFAULT_SHARE_DESCRIPTION,
  paymentAccounts: DEFAULT_PAYMENT_ACCOUNTS,
});

function sanitizeClientPaymentAccounts(raw, base = DEFAULT_PAYMENT_ACCOUNTS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const baseObj = base && typeof base === 'object' ? base : DEFAULT_PAYMENT_ACCOUNTS;
  const keys = ['telebirr', 'cbe', 'cbe_birr', 'awash'];
  const result = {};
  for (const k of keys) {
    const fb = baseObj[k] || DEFAULT_PAYMENT_ACCOUNTS[k];
    const item = src[k] && typeof src[k] === 'object' ? src[k] : {};
    const cleanField = (val, fallback, maxLen) => {
      if (typeof val !== 'string') return fallback;
      const trimmed = val.trim().slice(0, maxLen);
      return trimmed || fallback;
    };
    result[k] = {
      accountHolderName: cleanField(item.accountHolderName, fb.accountHolderName, 60),
      accountNumber: cleanField(item.accountNumber, fb.accountNumber, 40),
      instructions: cleanField(item.instructions, fb.instructions, 260),
    };
  }
  return result;
}

function sanitizeClientAppSettings(raw, base = DEFAULT_APP_SETTINGS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const toInt = (val, fallback, min, max) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };
  const cleanText = (val, fallback, maxLen = 1000) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
    return trimmed || fallback;
  };
  const cleanUrl = (val, fallback = '') => {
    if (typeof val !== 'string') return fallback;
    let trimmed = val.trim();
    if (!trimmed) return '';
    if (/^@[a-zA-Z0-9_]{3,32}$/.test(trimmed)) {
      trimmed = `https://t.me/${trimmed.slice(1)}`;
    } else if (/^t\.me\/[a-zA-Z0-9_+]{3,64}$/i.test(trimmed)) {
      trimmed = `https://${trimmed}`;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
      return parsed.toString().slice(0, 200);
    } catch {
      return fallback;
    }
  };
  const cleanSupport = (val, fallback = '') => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@+/, '');
    if (!trimmed) return '';
    const cleaned = trimmed.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
    return cleaned.length >= 3 ? `@${cleaned}` : fallback;
  };
  const minDeposit = toInt(src.minDeposit, base.minDeposit, 1, 100000);
  const maxDeposit = Math.max(minDeposit, toInt(src.maxDeposit, base.maxDeposit, 1, 1000000));
  const minWithdraw = toInt(src.minWithdraw, base.minWithdraw, 1, 100000);
  const maxWithdraw = Math.max(minWithdraw, toInt(src.maxWithdraw, base.maxWithdraw, 1, 1000000));
  return {
    registrationBonus: toInt(src.registrationBonus, base.registrationBonus, 0, 5000),
    inviteBonus: toInt(src.inviteBonus, base.inviteBonus, 0, 5000),
    firstDepositBonusPercent: toInt(
      src.firstDepositBonusPercent,
      base.firstDepositBonusPercent,
      0,
      200
    ),
    minDeposit,
    maxDeposit,
    minWithdraw,
    maxWithdraw,
    requireFirstApprovedDeposit:
      typeof src.requireFirstApprovedDeposit === 'boolean'
        ? src.requireFirstApprovedDeposit
        : typeof base.requireFirstApprovedDeposit === 'boolean'
          ? base.requireFirstApprovedDeposit
          : true,
    minWinToPlayTransfer: toInt(
      src.minWinToPlayTransfer,
      base.minWinToPlayTransfer ?? 10,
      1,
      10000
    ),
    botTargetCartellas: toInt(src.botTargetCartellas, base.botTargetCartellas ?? 55, 0, 250),
    welcomeMessage: cleanText(
      src.welcomeMessage,
      base.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
      1000
    ),
    registrationCompleteMessage: cleanText(
      src.registrationCompleteMessage,
      base.registrationCompleteMessage || DEFAULT_REG_COMPLETE_MESSAGE,
      1000
    ),
    officialChannelUrl:
      src.officialChannelUrl !== undefined
        ? cleanUrl(src.officialChannelUrl, base.officialChannelUrl || '')
        : base.officialChannelUrl || '',
    supportUsername:
      src.supportUsername !== undefined
        ? cleanSupport(src.supportUsername, base.supportUsername || '')
        : base.supportUsername || '',
    shareDescription: cleanText(
      src.shareDescription,
      base.shareDescription || DEFAULT_SHARE_DESCRIPTION,
      360
    ),
    paymentAccounts: sanitizeClientPaymentAccounts(
      src.paymentAccounts,
      base.paymentAccounts || DEFAULT_PAYMENT_ACCOUNTS
    ),
  };
}

function createDefaultPersistedState() {
  const defaultLang =
    launchParams.lang ||
    normalizeLanguageCode(telegramInitialProfile?.languageCode || '') ||
    'en';
  return {
    playBalance: 0,
    winBalance: 0,
    walletBalance: 0,
    hasApprovedFirstDeposit: false,
    selectedStake: 10,
    profile: {
      name: telegramInitialProfile ? telegramInitialProfile.displayName : 'You',
      playerId: PEER_ID,
      telegramId: telegramInitialProfile ? telegramInitialProfile.telegramId : null,
      username: telegramInitialProfile ? telegramInitialProfile.username : '',
      phoneNumber: launchParams.phone || '',
      lang: defaultLang,
      referredBy: launchParams.ref || null,
      referralsCount: 0,
      referralBonusEarned: 0,
      customNameEdited: false,
      avatarColor: '#10b981',
      avatarIcon: 'initial',
      createdAt: new Date().toISOString(),
      voiceEnabled: true,
      soundEnabled: true,
      autoDaubDefault: false,
      wsUrl: getDefaultWebSocketUrl(),
      wsCustomOverride: false,
      wsAutoConnect: true,
    },
    history: [],
    transactions: [],
    leaderboard: {
      You: { name: 'You', wins: 0, bestStreak: 0, currentStreak: 0, totalWon: 0 },
    },
    reservedWithdrawalBalance: 0,
    appliedGrantIds: [],
    appliedWalletEffectIds: [],
  };
}

function normalizeTransactionsList(rawList, fallbackBalance) {
  if (!Array.isArray(rawList) || rawList.length === 0) return null;
  return rawList.map((tx) => {
    const direction = tx.direction || (tx.type === 'debit' ? 'debit' : 'credit');
    let txType = tx.txType;
    if (!txType) {
      const lbl = String(tx.label || '').toLowerCase();
      if (lbl.includes('win -> play')) txType = 'TRANSFER';
      else if (lbl.includes('stake')) txType = 'STAKE';
      else if (lbl.includes('refund')) txType = 'REFUND';
      else if (lbl.includes('derash') || lbl.includes('win')) txType = 'DERASH_WIN';
      else if (lbl.includes('withdraw')) txType = 'WITHDRAW';
      else if (lbl.includes('deposit')) txType = 'DEPOSIT';
      else if (lbl.includes('bonus')) txType = 'BONUS';
      else txType = 'TOPUP';
    }
    return {
      id: tx.id || `tx-${Date.now()}`,
      txType,
      direction,
      label: tx.label || txType,
      amount: Number(tx.amount) || 0,
      paymentMethod: tx.paymentMethod || '',
      secondaryBalanceText: tx.secondaryBalanceText || '',
      balanceAfter:
        typeof tx.balanceAfter === 'number' ? tx.balanceAfter : fallbackBalance,
      timestamp: tx.timestamp || Date.now(),
    };
  });
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultPersistedState();
    const parsed = JSON.parse(raw);
    const defaults = createDefaultPersistedState();
    const hasDualFields =
      typeof parsed.playBalance === 'number' && typeof parsed.winBalance === 'number';
    const resolvedPlayBalance = hasDualFields
      ? Math.max(0, parsed.playBalance)
      : typeof parsed.walletBalance === 'number'
        ? Math.max(0, parsed.walletBalance)
        : defaults.playBalance;
    const resolvedWinBalance = hasDualFields ? Math.max(0, parsed.winBalance) : 0;
    const normalizedTx =
      normalizeTransactionsList(parsed.transactions, resolvedPlayBalance) ||
      normalizeTransactionsList(parsed.ledger, resolvedPlayBalance) ||
      defaults.transactions;

    const mergedProfile = { ...defaults.profile, ...(parsed.profile || {}) };
    const defaultWsUrl = getDefaultWebSocketUrl();
    const hasCustomOverride = parsed.profile?.wsCustomOverride === true;
    if (
      !mergedProfile.wsUrl ||
      !hasCustomOverride ||
      isStaleOrInvalidWsUrlForOrigin(mergedProfile.wsUrl)
    ) {
      mergedProfile.wsUrl = defaultWsUrl;
      mergedProfile.wsCustomOverride = false;
    } else {
      mergedProfile.wsCustomOverride = true;
    }
    mergedProfile.wsAutoConnect = true;
    if (telegramInitialProfile) {
      mergedProfile.playerId = telegramInitialProfile.playerId;
      const shouldAutoPopulate =
        !parsed.profile?.customNameEdited ||
        parsed.profile?.telegramId !== telegramInitialProfile.telegramId ||
        !mergedProfile.name ||
        mergedProfile.name === 'You';
      if (shouldAutoPopulate) {
        mergedProfile.name = telegramInitialProfile.displayName;
        mergedProfile.customNameEdited = false;
      }
      mergedProfile.telegramId = telegramInitialProfile.telegramId;
      if (telegramInitialProfile.username) {
        mergedProfile.username = telegramInitialProfile.username;
      }
    } else if (!mergedProfile.playerId) {
      mergedProfile.playerId = PEER_ID;
    }

    mergedProfile.lang =
      launchParams.lang ||
      normalizeLanguageCode(parsed.profile?.lang || '') ||
      normalizeLanguageCode(telegramInitialProfile?.languageCode || '') ||
      'en';
    if (launchParams.phone) {
      mergedProfile.phoneNumber = launchParams.phone;
    }
    if (launchParams.ref && !mergedProfile.referredBy) {
      mergedProfile.referredBy = launchParams.ref;
    }
    mergedProfile.referralsCount = Math.max(0, Number(mergedProfile.referralsCount) || 0);
    mergedProfile.referralBonusEarned = Math.max(
      0,
      Number(mergedProfile.referralBonusEarned) || 0
    );
    if (!mergedProfile.createdAt) {
      mergedProfile.createdAt = new Date().toISOString();
    }

    return {
      ...defaults,
      ...parsed,
      selectedStake: 10,
      playBalance: resolvedPlayBalance,
      winBalance: resolvedWinBalance,
      walletBalance: resolvedPlayBalance,
      hasApprovedFirstDeposit: Boolean(parsed.hasApprovedFirstDeposit),
      reservedWithdrawalBalance:
        typeof parsed.reservedWithdrawalBalance === 'number' &&
        parsed.reservedWithdrawalBalance >= 0
          ? parsed.reservedWithdrawalBalance
          : 0,
      transactions: normalizedTx,
      profile: mergedProfile,
      leaderboard: { ...defaults.leaderboard, ...(parsed.leaderboard || {}) },
      appliedGrantIds: Array.isArray(parsed.appliedGrantIds) ? parsed.appliedGrantIds : [],
      appliedWalletEffectIds: Array.isArray(parsed.appliedWalletEffectIds)
        ? parsed.appliedWalletEffectIds
        : [],
    };
  } catch {
    return createDefaultPersistedState();
  }
}

let state = loadState();

function syncPersistedStateFromStorage() {
  const latest = loadState();
  state.playBalance = latest.playBalance;
  state.winBalance = latest.winBalance;
  state.walletBalance = latest.playBalance;
  state.hasApprovedFirstDeposit = Boolean(latest.hasApprovedFirstDeposit);
  state.reservedWithdrawalBalance = latest.reservedWithdrawalBalance;
  state.history = latest.history;
  state.transactions = latest.transactions;
  state.leaderboard = latest.leaderboard;
  state.appliedGrantIds = latest.appliedGrantIds;
  state.appliedWalletEffectIds = latest.appliedWalletEffectIds;
}

function recordWalletTransaction({
  txType,
  direction,
  label,
  amount,
  balanceAfter,
  paymentMethod = '',
  secondaryBalanceText = '',
}) {
  state.transactions.unshift({
    id: `${String(txType).toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    txType,
    direction,
    label,
    amount,
    paymentMethod,
    secondaryBalanceText,
    balanceAfter,
    timestamp: Date.now(),
  });
  state.transactions = state.transactions.slice(0, 50);
}

function saveState() {
  try {
    state.playBalance = Math.max(0, Number(state.playBalance) || 0);
    state.winBalance = Math.max(0, Number(state.winBalance) || 0);
    state.walletBalance = state.playBalance;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable
  }
}

/* --------------------------------------------------------------------------
   Transient Runtime & Shared Multiplayer Room State
   -------------------------------------------------------------------------- */

const runtime = {
  activeTab: 'game', // 'game' | 'scores' | 'history' | 'wallet' | 'profile' | 'admin'
  gameScreen: 'landing', // 'landing' | 'room'
  inRoom: false,
  historyFilter: 'all',
  walletMode: 'deposit', // 'deposit' | 'withdraw'
  walletStep: 'methods', // 'methods' | 'form'
  paymentMethod: 'telebirr', // 'telebirr' | 'cbe' | 'cbe_birr' | 'awash'
  walletRequests: [],
  walletSubmitting: false,
  withdrawFirstDepositErrorVisible: false,
  promoRedeeming: false,
  claimingBingo: false,
  initialSyncSettled: false,
  lockingCartellaIds: new Set(),
  botUsername:
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_TELEGRAM_BOT_USERNAME === 'string'
      ? import.meta.env.VITE_TELEGRAM_BOT_USERNAME.trim().replace(/^@+/, '')
      : '',
  supportUrl: '',
  appSettings: sanitizeClientAppSettings(DEFAULT_APP_SETTINGS),
  winnerToastTimer: null,
  searchQuery: '',

  admin: {
    authorized: false,
    checking: false,
    telegramUserId: null,
    subtab: 'requests', // 'requests' | 'promos' | 'players' | 'settings' | 'stats' | 'history'
    store: null,
    room: null,
    error: null,
    busyKey: null,
    promoSaving: false,
  },

  leaderId: null,
  leaderHeartbeatAt: 0,
  lastLeaseSaveAt: 0,
  lastReactionAt: 0,

  room: {
    roomNumber: 104,
    phase: 'INTERMISSION', // 'INTERMISSION' | 'LIVE'
    intermissionRemaining: INTERMISSION_SECONDS,
    intermissionEndsAt: Date.now() + INTERMISSION_SECONDS * 1000,
    lastCrowdJoinAt: 0,
    previewCartellaId: null,
    userCartellas: [], // Array of { cartellaId, stake, marked: Set(['FREE']), winningLineCoords, oneAwayAlerted }
    activeLiveCartellaId: null,
    crowdTakenIds: new Set(), // Anonymous room occupancy (never wins)
    peerCards: new Map(), // peerId -> { cartellas?: Array<{cartellaId, stake}>, cartellaId, stake, name }
    takenCartellas: new Set(), // Union of crowdTakenIds + other peers' cards
    drawDeck: [],
    calledNumbers: [],
    calledSet: new Set(),
    autoDaub: state.profile.autoDaubDefault,
    nextDrawAt: 0,
    autoDrawSecondsLeft: '3.5',
    roundConcluded: false,
    lastWinner: null,
    serverPlayersCount: null,
    serverDerashPool: null,
    pendingLocks: new Map(), // cartellaId -> { roomNumber, cartellaId, stake, actionKey }
    pendingUnlocks: new Map(), // cartellaId -> { roomNumber, cartellaId, actionKey }
  },
};

function getUserLockedCartellas() {
  return Array.isArray(runtime.room.userCartellas) ? runtime.room.userCartellas : [];
}

function getUserLockedIds() {
  return getUserLockedCartellas().map((c) => c.cartellaId);
}

function hasUserLockedCartella(id) {
  return getUserLockedCartellas().some((c) => c.cartellaId === id);
}

function getUserLockedEntry(id) {
  return getUserLockedCartellas().find((c) => c.cartellaId === id) || null;
}

function getPrimaryUserCartella() {
  const cards = getUserLockedCartellas();
  if (cards.length === 0) return null;
  if (runtime.room.activeLiveCartellaId !== null) {
    const active = cards.find((c) => c.cartellaId === runtime.room.activeLiveCartellaId);
    if (active) return active;
  }
  return cards[0];
}

function getUserTotalStakePaid() {
  return getUserLockedCartellas().reduce((sum, c) => sum + (Number(c.stake) || 0), 0);
}

function syncUserPeerCardMap() {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (cards.length === 0) {
    r.peerCards.delete(PEER_ID);
    return;
  }
  r.peerCards.set(PEER_ID, {
    cartellaId: cards[0].cartellaId,
    stake: cards[0].stake,
    cartellas: cards.map((c) => ({ cartellaId: c.cartellaId, stake: c.stake })),
    name: state.profile.name,
  });
}

function getPendingWithdrawalHoldAmount() {
  const localHold = Math.max(0, Number(state.reservedWithdrawalBalance) || 0);
  const serverPendingList = Array.isArray(runtime.walletRequests)
    ? runtime.walletRequests.filter(
        (r) =>
          r &&
          String(r.type || '').toUpperCase() === 'WITHDRAWAL' &&
          String(r.status || '').toLowerCase() === 'pending'
      )
    : [];
  const serverHold = serverPendingList.reduce(
    (sum, r) => sum + Math.max(0, Number(r.amount) || 0),
    0
  );
  return Math.round(Math.max(localHold, serverHold) * 100) / 100;
}

function getAvailableWithdrawableWinBalance() {
  const rawLocalWin = Math.max(0, Number(state.winBalance) || 0);
  const localHold = Math.max(0, Number(state.reservedWithdrawalBalance) || 0);
  const serverHold = getPendingWithdrawalHoldAmount();
  const unaccountedHold = Math.max(0, serverHold - localHold);
  return Math.max(0, Math.round((rawLocalWin - unaccountedHold) * 100) / 100);
}

function getTotalPlayableBalance() {
  const playAvail = Math.max(0, Number(state.playBalance) || 0);
  const winAvail = getAvailableWithdrawableWinBalance();
  return Math.round((playAvail + winAvail) * 100) / 100;
}

function computePlayWinSplit(stake) {
  const numericStake = Math.max(0, Number(stake) || 0);
  const playAvail = Math.max(0, Number(state.playBalance) || 0);
  const winAvail = getAvailableWithdrawableWinBalance();
  const fromPlay = Math.min(playAvail, numericStake);
  const remainder = Math.max(0, Math.round((numericStake - fromPlay) * 100) / 100);
  const fromWin = Math.min(winAvail, remainder);
  return {
    fromPlay: Math.round(fromPlay * 100) / 100,
    fromWin: Math.round(fromWin * 100) / 100,
  };
}

function setUserLockedCartellasFromDetails(detailsList) {
  const r = runtime.room;
  const incoming = Array.isArray(detailsList) ? detailsList : [];
  const existingById = new Map(getUserLockedCartellas().map((c) => [c.cartellaId, c]));
  const next = [];
  const seen = new Set();

  for (const item of incoming) {
    const cid = Number(item?.cartellaId);
    if (!Number.isInteger(cid) || cid < 1 || cid > TOTAL_CARTELLAS || seen.has(cid)) continue;
    seen.add(cid);
    const prev = existingById.get(cid);
    const stake = Number(item?.stake) || prev?.stake || state.selectedStake;
    const fromPlay =
      typeof item?.stakeFromPlay === 'number'
        ? item.stakeFromPlay
        : typeof item?.fromPlay === 'number'
          ? item.fromPlay
          : typeof prev?.fromPlay === 'number'
            ? prev.fromPlay
            : stake;
    const fromWin =
      typeof item?.stakeFromWin === 'number'
        ? item.stakeFromWin
        : typeof item?.fromWin === 'number'
          ? item.fromWin
          : typeof prev?.fromWin === 'number'
            ? prev.fromWin
            : 0;
    next.push({
      cartellaId: cid,
      stake,
      fromPlay,
      fromWin,
      marked: prev?.marked instanceof Set ? prev.marked : new Set(['FREE']),
      winningLineCoords: prev?.winningLineCoords || null,
      oneAwayAlerted: Boolean(prev?.oneAwayAlerted),
    });
    if (next.length >= MAX_CARTELLAS_PER_PLAYER) break;
  }

  r.userCartellas = next;
  if (next.length === 0) {
    r.activeLiveCartellaId = null;
  } else if (!next.some((c) => c.cartellaId === r.activeLiveCartellaId)) {
    r.activeLiveCartellaId = next[0].cartellaId;
  }
  next.forEach((c) => r.crowdTakenIds.delete(c.cartellaId));
  syncUserPeerCardMap();
  rebuildTakenCartellas();
}

/* --------------------------------------------------------------------------
   DOM References
   -------------------------------------------------------------------------- */

const els = {
  brandHomeBtn: document.getElementById('brandHomeBtn'),
  installAppBtn: document.getElementById('installAppBtn'),
  headerMuteBtn: document.getElementById('headerMuteBtn'),
  headerMuteIcon: document.getElementById('headerMuteIcon'),
  headerMuteLabel: document.getElementById('headerMuteLabel'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  settingsVoiceToggle: document.getElementById('settingsVoiceToggle'),
  settingsSoundToggle: document.getElementById('settingsSoundToggle'),
  settingsAutoDaubToggle: document.getElementById('settingsAutoDaubToggle'),
  settingsInstallRow: document.getElementById('settingsInstallRow'),
  settingsInstallDesc: document.getElementById('settingsInstallDesc'),
  settingsInstallBtn: document.getElementById('settingsInstallBtn'),
  iosInstallModal: document.getElementById('iosInstallModal'),
  closeIosInstallBtn: document.getElementById('closeIosInstallBtn'),
  openRulesBtn: document.getElementById('openRulesBtn'),
  closeRulesBtn: document.getElementById('closeRulesBtn'),
  rulesModal: document.getElementById('rulesModal'),
  rulesPatternShapesStrip: document.getElementById('rulesPatternShapesStrip'),
  rulesSupportLink: document.getElementById('rulesSupportLink'),
  patternsModal: document.getElementById('patternsModal'),
  closePatternsModalBtn: document.getElementById('closePatternsModalBtn'),
  patternsModalShapesStrip: document.getElementById('patternsModalShapesStrip'),
  appLoadingSkeleton: document.getElementById('appLoadingSkeleton'),
  appLoadingSkeletonText: document.getElementById('appLoadingSkeletonText'),

  // Tabs
  bottomNav: document.getElementById('bottomNav'),
  adminNavTabBtn: document.getElementById('adminNavTabBtn'),
  navItems: Array.from(document.querySelectorAll('.bottom-nav-item')),
  tabPanels: {
    game: document.getElementById('panel-game'),
    scores: document.getElementById('panel-scores'),
    history: document.getElementById('panel-history'),
    wallet: document.getElementById('panel-wallet'),
    profile: document.getElementById('panel-profile'),
    admin: document.getElementById('panel-admin'),
  },

  // Lobby
  lobbyView: document.getElementById('lobbyView'),
  stakeChips: Array.from(document.querySelectorAll('.stake-chip')),
  playCtaBtn: document.getElementById('playCtaBtn'),
  lobbyWalletBalance: document.getElementById('lobbyWalletBalance'),

  // Room Shared Header
  roomView: document.getElementById('roomView'),
  backToLobbyBtn: document.getElementById('backToLobbyBtn'),
  roomPatternsBtn: document.getElementById('roomPatternsBtn'),
  refreshRoomBtn: document.getElementById('refreshRoomBtn'),
  roomConnectionPill: document.getElementById('roomConnectionPill'),
  roomStatStrip: document.getElementById('roomStatStrip'),
  roomPlayersStat: document.getElementById('roomPlayersStat'),
  roomDerashStat: document.getElementById('roomDerashStat'),
  roomStakeBadge: document.getElementById('roomStakeBadge'),
  roomWalletBadge: document.getElementById('roomWalletBadge'),
  roomPhaseIndicator: document.getElementById('roomPhaseIndicator'),
  roomPhaseLabel: document.getElementById('roomPhaseLabel'),
  roomTimerDisplay: document.getElementById('roomTimerDisplay'),

  // Intermission Arena
  intermissionArena: document.getElementById('intermissionArena'),
  pinnedCartellaPreviewBar: document.getElementById('pinnedCartellaPreviewBar'),
  pinnedMiniCardsRow: document.getElementById('pinnedMiniCardsRow'),
  pinnedPreviewHint: document.getElementById('pinnedPreviewHint'),
  pinnedStakeSummary: document.getElementById('pinnedStakeSummary'),
  myLockedCartellasStrip: document.getElementById('myLockedCartellasStrip'),
  lockedStripCount: document.getElementById('lockedStripCount'),
  lockedStripChips: document.getElementById('lockedStripChips'),
  cartellaSearchInput: document.getElementById('cartellaSearchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  randomPreviewBtn: document.getElementById('randomPreviewBtn'),
  cartellaNumberGrid: document.getElementById('cartellaNumberGrid'),
  previewCartellaId: document.getElementById('previewCartellaId'),
  previewStatusText: document.getElementById('previewStatusText'),
  previewBingoGrid: document.getElementById('previewBingoGrid'),
  placeCartellaBtn: document.getElementById('placeCartellaBtn'),
  inlineTopUpBtn: document.getElementById('inlineTopUpBtn'),
  lockedRoundNotice: document.getElementById('lockedRoundNotice'),

  // Live Arena & Quick Reactions
  liveArena: document.getElementById('liveArena'),
  liveMasterBoard: document.getElementById('liveMasterBoard'),
  masterCalledCount: document.getElementById('masterCalledCount'),
  recentCalledBallsStrip: document.getElementById('recentCalledBallsStrip'),
  latestBallVisual: document.getElementById('latestBallVisual'),
  latestBallLetter: document.getElementById('latestBallLetter'),
  latestBallNumber: document.getElementById('latestBallNumber'),
  latestBallLabel: document.getElementById('latestBallLabel'),
  ballsDrawnCount: document.getElementById('ballsDrawnCount'),
  nextDrawCountdown: document.getElementById('nextDrawCountdown'),
  activeCardHeader: document.getElementById('activeCardHeader'),
  liveCartellaId: document.getElementById('liveCartellaId'),
  liveCardSubtitle: document.getElementById('liveCardSubtitle'),
  liveAutoDaubBtn: document.getElementById('liveAutoDaubBtn'),
  liveCardTabs: document.getElementById('liveCardTabs'),
  oneAwayBanner: document.getElementById('oneAwayBanner'),
  oneAwayBannerText: document.getElementById('oneAwayBannerText'),
  spectatorBanner: document.getElementById('spectatorBanner'),
  liveBingoGrid: document.getElementById('liveBingoGrid'),
  liveClaimBar: document.getElementById('liveClaimBar'),
  claimBingoBtn: document.getElementById('claimBingoBtn'),
  reactionBtns: Array.from(document.querySelectorAll('[data-reaction]')),
  reactionStage: document.getElementById('reactionStage'),

  // Floating Winner Toast
  winnerToastOverlay: document.getElementById('winnerToastOverlay'),
  winnerKicker: document.getElementById('winnerKicker'),
  winnerModalTitle: document.getElementById('winnerModalTitle'),
  winnerSubtitle: document.getElementById('winnerSubtitle'),
  winnerPrizeValue: document.getElementById('winnerPrizeValue'),
  closeWinnerToastBtn: document.getElementById('closeWinnerToastBtn'),

  // Secondary Tabs & Wallet 4-Subtabs
  userScoreSummary: document.getElementById('userScoreSummary'),
  scoresTableBody: document.getElementById('scoresTableBody'),
  historyFilterBtns: Array.from(document.querySelectorAll('[data-history-filter]')),
  historyList: document.getElementById('historyList'),
  historyLedgerList: document.getElementById('historyLedgerList'),
  walletSubtabBtns: Array.from(document.querySelectorAll('[data-wallet-subtab]')),
  walletSubpanelOverview: document.getElementById('walletSubpanelOverview'),
  walletSubpanelTransfer: document.getElementById('walletSubpanelTransfer'),
  walletSubpanelHistory: document.getElementById('walletSubpanelHistory'),
  walletSummaryPlayerId: document.getElementById('walletSummaryPlayerId'),
  walletSummaryWithdrawable: document.getElementById('walletSummaryWithdrawable'),
  walletSummaryFirstDepositStatus: document.getElementById('walletSummaryFirstDepositStatus'),
  walletPlayBalance: document.getElementById('walletPlayBalance'),
  walletWinBalance: document.getElementById('walletWinBalance'),
  walletLimitsHint: document.getElementById('walletLimitsHint'),
  walletPendingHoldBadge: document.getElementById('walletPendingHoldBadge'),
  walletPendingRequestsCard: document.getElementById('walletPendingRequestsCard'),
  walletRequestsList: document.getElementById('walletRequestsList'),
  walletTransferModal: document.getElementById('walletTransferModal'),
  walletTransferMethodsView: document.getElementById('walletTransferMethodsView'),
  walletTransferFormView: document.getElementById('walletTransferFormView'),
  paymentOptionsList: document.getElementById('paymentOptionsList'),
  transferBackToMethodsBtn: document.getElementById('transferBackToMethodsBtn'),
  closeWalletModalBtn: document.getElementById('closeWalletModalBtn'),
  walletSosBtn: document.getElementById('walletSosBtn'),
  walletShortcutBtns: Array.from(document.querySelectorAll('[data-wallet-shortcut]')),
  walletGotoBtns: Array.from(document.querySelectorAll('[data-wallet-goto]')),
  transferModeBtns: Array.from(document.querySelectorAll('[data-transfer-mode]')),
  paymentMethodBtns: Array.from(document.querySelectorAll('[data-payment-method]')),
  paymentMethodSubLabels: Array.from(document.querySelectorAll('[data-pm-sub]')),
  transferMethodGuide: document.getElementById('transferMethodGuide'),
  withdrawDepositRequiredBanner: document.getElementById('withdrawDepositRequiredBanner'),
  withdrawLockTitle: document.getElementById('withdrawLockTitle'),
  withdrawLockDesc: document.getElementById('withdrawLockDesc'),
  withdrawGoDepositBtn: document.getElementById('withdrawGoDepositBtn'),
  walletTransferForm: document.getElementById('walletTransferForm'),
  amountPresetBtns: Array.from(document.querySelectorAll('[data-transfer-amount]')),
  transferAmountInput: document.getElementById('transferAmountInput'),
  transferAccountLabel: document.getElementById('transferAccountLabel'),
  transferAccountInput: document.getElementById('transferAccountInput'),
  transferReferenceLabel: document.getElementById('transferReferenceLabel'),
  transferReferenceInput: document.getElementById('transferReferenceInput'),
  submitTransferBtn: document.getElementById('submitTransferBtn'),
  promoCodeForm: document.getElementById('promoCodeForm'),
  promoCodeInput: document.getElementById('promoCodeInput'),
  redeemPromoBtn: document.getElementById('redeemPromoBtn'),
  walletLedgerList: document.getElementById('walletLedgerList'),
  walletFullLedgerList: document.getElementById('walletFullLedgerList'),
  walletHistoryCountPill: document.getElementById('walletHistoryCountPill'),
  profileAvatarPreview: document.getElementById('profileAvatarPreview'),
  profileNameHeading: document.getElementById('profileNameHeading'),
  profileTierBadge: document.getElementById('profileTierBadge'),
  profileUsernameBadge: document.getElementById('profileUsernameBadge'),
  profilePhoneStatus: document.getElementById('profilePhoneStatus'),
  profilePhoneDot: document.getElementById('profilePhoneDot'),
  profilePhoneStatusText: document.getElementById('profilePhoneStatusText'),
  profileInviteBonusBadge: document.getElementById('profileInviteBonusBadge'),
  profileReferralInput: document.getElementById('profileReferralInput'),
  profileTotalFriendsCount: document.getElementById('profileTotalFriendsCount'),
  profileGamesPlayed: document.getElementById('profileGamesPlayed'),
  profileBingoWins: document.getElementById('profileBingoWins'),
  profileRegistrationDate: document.getElementById('profileRegistrationDate'),
  profileForm: document.getElementById('profileForm'),
  playerNameInput: document.getElementById('playerNameInput'),
  languageSwitcherBtns: Array.from(document.querySelectorAll('#languageSwitcher .lang-btn')),
  avatarIconBtns: Array.from(document.querySelectorAll('#avatarIconPicker .avatar-icon-btn')),
  avatarColorDots: Array.from(document.querySelectorAll('#avatarColorPicker .color-dot')),
  profileCareerStats: document.getElementById('profileCareerStats'),
  referralCountStat: document.getElementById('referralCountStat'),
  referralBonusEarnedStat: document.getElementById('referralBonusEarnedStat'),
  referralLinkDisplay: document.getElementById('referralLinkDisplay'),
  copyReferralLinkBtn: document.getElementById('copyReferralLinkBtn'),
  shareReferralLinkBtn: document.getElementById('shareReferralLinkBtn'),

  // Admin Panel (Restricted to Authorized Admins Only)
  adminIdentityBadge: document.getElementById('adminIdentityBadge'),
  adminRefreshBtn: document.getElementById('adminRefreshBtn'),
  adminSummaryGrid: document.getElementById('adminSummaryGrid'),
  adminSubtabBtns: Array.from(document.querySelectorAll('[data-admin-subtab]')),
  adminSectionPanels: Array.from(document.querySelectorAll('[data-admin-section]')),
  adminFraudAlertsCard: document.getElementById('adminFraudAlertsCard'),
  adminFraudAlertsList: document.getElementById('adminFraudAlertsList'),
  adminPendingDepositsList: document.getElementById('adminPendingDepositsList'),
  adminPendingWithdrawalsList: document.getElementById('adminPendingWithdrawalsList'),
  adminPendingList: document.getElementById('adminPendingList'),
  adminPromoForm: document.getElementById('adminPromoForm'),
  adminPromoCodeInput: document.getElementById('adminPromoCodeInput'),
  adminPromoBonusInput: document.getElementById('adminPromoBonusInput'),
  adminPromoMaxUsesInput: document.getElementById('adminPromoMaxUsesInput'),
  adminPromoCreateBtn: document.getElementById('adminPromoCreateBtn'),
  adminPromoList: document.getElementById('adminPromoList'),
  adminPlayersList: document.getElementById('adminPlayersList'),
  adminSettingsForm: document.getElementById('adminSettingsForm'),
  adminCfgBotTarget: document.getElementById('adminCfgBotTarget'),
  adminCfgRegBonus: document.getElementById('adminCfgRegBonus'),
  adminCfgInviteBonus: document.getElementById('adminCfgInviteBonus'),
  adminCfgFirstDepositPct: document.getElementById('adminCfgFirstDepositPct'),
  adminCfgMinDeposit: document.getElementById('adminCfgMinDeposit'),
  adminCfgMaxDeposit: document.getElementById('adminCfgMaxDeposit'),
  adminCfgMinWithdraw: document.getElementById('adminCfgMinWithdraw'),
  adminCfgMaxWithdraw: document.getElementById('adminCfgMaxWithdraw'),
  adminCfgRequireFirstDeposit: document.getElementById('adminCfgRequireFirstDeposit'),
  adminSettingsSaveBtn: document.getElementById('adminSettingsSaveBtn'),
  adminBotMessagesForm: document.getElementById('adminBotMessagesForm'),
  adminCfgChannelUrl: document.getElementById('adminCfgChannelUrl'),
  adminCfgSupportUser: document.getElementById('adminCfgSupportUser'),
  adminCfgWelcomeMsg: document.getElementById('adminCfgWelcomeMsg'),
  adminCfgRegCompleteMsg: document.getElementById('adminCfgRegCompleteMsg'),
  adminBotMessagesSaveBtn: document.getElementById('adminBotMessagesSaveBtn'),
  adminPaymentAccountsForm: document.getElementById('adminPaymentAccountsForm'),
  adminPayTelebirrHolder: document.getElementById('adminPayTelebirrHolder'),
  adminPayTelebirrNumber: document.getElementById('adminPayTelebirrNumber'),
  adminPayTelebirrInstructions: document.getElementById('adminPayTelebirrInstructions'),
  adminPayCbeHolder: document.getElementById('adminPayCbeHolder'),
  adminPayCbeNumber: document.getElementById('adminPayCbeNumber'),
  adminPayCbeInstructions: document.getElementById('adminPayCbeInstructions'),
  adminPayCbeBirrHolder: document.getElementById('adminPayCbeBirrHolder'),
  adminPayCbeBirrNumber: document.getElementById('adminPayCbeBirrNumber'),
  adminPayCbeBirrInstructions: document.getElementById('adminPayCbeBirrInstructions'),
  adminPayAwashHolder: document.getElementById('adminPayAwashHolder'),
  adminPayAwashNumber: document.getElementById('adminPayAwashNumber'),
  adminPayAwashInstructions: document.getElementById('adminPayAwashInstructions'),
  adminCfgShareDesc: document.getElementById('adminCfgShareDesc'),
  adminPaymentAccountsSaveBtn: document.getElementById('adminPaymentAccountsSaveBtn'),
  adminStatsGrid: document.getElementById('adminStatsGrid'),
  adminRecentWinnersList: document.getElementById('adminRecentWinnersList'),
  adminHistoryList: document.getElementById('adminHistoryList'),

  offlineBanner: document.getElementById('offlineBanner'),
  toastRegion: document.getElementById('toastRegion'),
};

/* --------------------------------------------------------------------------
   Toast Feedback
   -------------------------------------------------------------------------- */

function showToast(message, variant = 'info') {
  const item = document.createElement('div');
  item.className = `toast-item${variant === 'error' ? ' is-error' : variant === 'success' ? ' is-success' : ''}`;
  item.textContent = message;
  els.toastRegion.appendChild(item);
  setTimeout(() => {
    item.remove();
  }, 2800);
}

/* --------------------------------------------------------------------------
   Live Quick Reactions (Anonymous Floating Bubbles)
   -------------------------------------------------------------------------- */

function spawnReactionBubble(reaction) {
  if (!els.reactionStage || !reaction) return;
  if (runtime.activeTab !== 'game' || runtime.gameScreen !== 'room') return;

  // Keep active floating bubble count bounded
  while (els.reactionStage.children.length >= 12) {
    els.reactionStage.firstElementChild?.remove();
  }

  const bubble = document.createElement('div');
  bubble.className = 'floating-reaction';
  bubble.textContent = String(reaction).slice(0, 24);
  const leftPercent = 18 + Math.random() * 64;
  bubble.style.left = `${leftPercent.toFixed(1)}%`;
  els.reactionStage.appendChild(bubble);

  setTimeout(() => {
    bubble.remove();
  }, 1750);
}

function sendQuickReaction(reaction) {
  const now = Date.now();
  if (now - runtime.lastReactionAt < 350) return;
  runtime.lastReactionAt = now;

  spawnReactionBubble(reaction);
  playSound('daub');
  roomTransport.send('REACTION', {
    roomNumber: runtime.room.roomNumber,
    reaction,
  });
}

/* --------------------------------------------------------------------------
   Real-Time Multiplayer Room Transport (WebSocket + BroadcastChannel)
   -------------------------------------------------------------------------- */

function isValidWebSocketUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^wss?:\/\/[^\s/$.?#].[^\s]*$/i.test(url.trim());
}

class MultiplayerTransport {
  constructor({ channelName, wsUrl = '', onMessage = null, onStatusChange = null }) {
    this.channelName = channelName;
    this.wsUrl = typeof wsUrl === 'string' ? wsUrl.trim() : '';
    this.onMessage = onMessage;
    this.onStatusChange = onStatusChange;

    this.handlers = new Map();
    this.channel = null;
    this.socket = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.manuallyClosed = false;
    this.status = 'local'; // 'local' | 'connecting' | 'connected' | 'reconnecting'
    this.msgSeq = 0;
    this.pendingQueue = [];
    this.seenMessageIds = new Set();
  }

  on(eventType, handler) {
    if (eventType && typeof handler === 'function') {
      this.handlers.set(eventType, handler);
    }
    return this;
  }

  registerHandlers(handlerMap) {
    if (!handlerMap || typeof handlerMap !== 'object') return this;
    Object.entries(handlerMap).forEach(([eventType, handler]) => {
      this.on(eventType, handler);
    });
    return this;
  }

  _setStatus(nextStatus) {
    if (this.status === nextStatus) return;
    this.status = nextStatus;
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange(nextStatus);
    }
  }

  _handleIncoming(msg) {
    if (!msg || msg.senderId === PEER_ID) return;
    if (msg.msgId) {
      if (this.seenMessageIds.has(msg.msgId)) return;
      this.seenMessageIds.add(msg.msgId);
      if (this.seenMessageIds.size > 400) {
        const firstKey = this.seenMessageIds.values().next().value;
        if (firstKey !== undefined) this.seenMessageIds.delete(firstKey);
      }
    }
    const handler = this.handlers.get(msg.type);
    if (handler) {
      handler(msg.payload, msg);
      return;
    }
    if (typeof this.onMessage === 'function') {
      this.onMessage(msg);
    }
  }

  _clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _closeSocketOnly() {
    this._clearReconnectTimer();
    if (this.socket) {
      try {
        this.socket.onopen = null;
        this.socket.onmessage = null;
        this.socket.onerror = null;
        this.socket.onclose = null;
        this.socket.close();
      } catch {
        // Ignore close error
      }
      this.socket = null;
    }
  }

  _scheduleReconnect() {
    if (this.manuallyClosed || !isValidWebSocketUrl(this.wsUrl)) {
      this._setStatus('local');
      return;
    }
    this._clearReconnectTimer();
    const delay = Math.min(15000, Math.round(1500 * Math.pow(1.6, this.reconnectAttempts)));
    this.reconnectAttempts += 1;
    this._setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this._connectWebSocket();
    }, delay);
  }

  _flushPendingQueue() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    while (this.pendingQueue.length > 0) {
      const serialized = this.pendingQueue.shift();
      try {
        this.socket.send(serialized);
      } catch {
        break;
      }
    }
  }

  _connectWebSocket() {
    this._closeSocketOnly();
    if (!isValidWebSocketUrl(this.wsUrl) || typeof WebSocket === 'undefined') {
      this._setStatus('local');
      return;
    }

    this._setStatus('connecting');
    try {
      const ws = new WebSocket(this.wsUrl);
      this.socket = ws;

      ws.onopen = () => {
        if (this.socket !== ws) return;
        this.reconnectAttempts = 0;
        this._setStatus('connected');
        this._flushPendingQueue();
        this.send('HELLO', {
          playerId: PEER_ID,
          playerName: typeof state !== 'undefined' && state?.profile?.name ? state.profile.name : 'Player',
          username: telegramInitialProfile?.username || '',
        });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this._handleIncoming(msg);
        } catch {
          // Ignore malformed socket message
        }
      };

      ws.onerror = () => {
        // Error handler delegates cleanup/backoff to onclose
      };

      ws.onclose = () => {
        if (this.socket !== ws) return;
        this.socket = null;
        this._scheduleReconnect();
      };
    } catch {
      this.socket = null;
      this._scheduleReconnect();
    }
  }

  connect() {
    this.manuallyClosed = false;
    if (!this.channel && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(this.channelName);
      this.channel.onmessage = (event) => {
        if (this.status === 'connected') return;
        this._handleIncoming(event.data);
      };
    }
    this._connectWebSocket();
  }

  setWsUrl(nextUrl) {
    const cleaned = typeof nextUrl === 'string' ? nextUrl.trim() : '';
    this.wsUrl = cleaned;
    this.reconnectAttempts = 0;
    this.pendingQueue = [];
    if (!cleaned) {
      this.manuallyClosed = true;
      this._closeSocketOnly();
      this._setStatus('local');
      return;
    }
    this.manuallyClosed = false;
    this._connectWebSocket();
  }

  getStatus() {
    return this.status;
  }

  send(type, payload = {}) {
    this.msgSeq += 1;
    const packet = {
      type,
      payload,
      senderId: PEER_ID,
      msgId: `${PEER_ID}-${this.msgSeq}-${Date.now()}`,
      sentAt: Date.now(),
    };

    if (this.channel && this.status !== 'connected') {
      try {
        this.channel.postMessage(packet);
      } catch {
        // Ignore closed channel
      }
    }

    if (isValidWebSocketUrl(this.wsUrl)) {
      const serialized = JSON.stringify(packet);
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        try {
          this.socket.send(serialized);
        } catch {
          // Queue fallback handled below on disconnect
        }
      } else if (this.status === 'connecting' || this.status === 'reconnecting') {
        this.pendingQueue.push(serialized);
        if (this.pendingQueue.length > 25) {
          this.pendingQueue.shift();
        }
      }
    }
  }

  disconnect() {
    this.manuallyClosed = true;
    this._closeSocketOnly();
    this.pendingQueue = [];
    if (this.channel) {
      this.channel.close();
      this.channel = null;
    }
    this._setStatus('local');
  }
}

const initialWsUrl =
  state.profile.wsAutoConnect === false
    ? ''
    : state.profile.wsUrl || getDefaultWebSocketUrl();

function isAuthoritativeServerMode() {
  return roomTransport.getStatus() === 'connected';
}

function ensureLocalFallbackDeck() {
  const r = runtime.room;
  if (r.phase !== 'LIVE' || r.drawDeck.length > 0) return;
  const remaining = [];
  for (let n = 1; n <= 75; n++) {
    if (!r.calledSet.has(n)) remaining.push(n);
  }
  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
  }
  r.drawDeck = remaining;
  if (!r.nextDrawAt || r.nextDrawAt < Date.now()) {
    r.nextDrawAt = Date.now() + AUTO_DRAW_MS;
  }
}

const roomTransport = new MultiplayerTransport({
  channelName: ROOM_CHANNEL_NAME,
  wsUrl: initialWsUrl,
  onStatusChange: (nextStatus) => {
    if (nextStatus !== 'connected') {
      runtime.room.serverPlayersCount = null;
      runtime.room.serverDerashPool = null;
      ensureLocalFallbackDeck();
    }
    updateConnectionStatusUI();
    if (runtime.inRoom) {
      renderRoomTopbar();
    } else {
      renderLobby();
    }
  },
});

/* --------------------------------------------------------------------------
   Room Cycle, Crowd Occupancy & Multi-Tab Synchronization
   -------------------------------------------------------------------------- */

function rebuildTakenCartellas() {
  const r = runtime.room;
  const next = new Set(r.crowdTakenIds);
  r.peerCards.forEach((info, peerId) => {
    if (peerId === PEER_ID || !info) return;
    if (Array.isArray(info.cartellas)) {
      info.cartellas.forEach((entry) => {
        const cid = Number(entry?.cartellaId);
        if (Number.isInteger(cid) && cid >= 1 && cid <= TOTAL_CARTELLAS) {
          next.add(cid);
        }
      });
    } else if (info.cartellaId) {
      next.add(info.cartellaId);
    }
  });
  getUserLockedCartellas().forEach((c) => next.delete(c.cartellaId));
  r.takenCartellas = next;
}

function getTotalRoomPlayers() {
  const r = runtime.room;
  if (isAuthoritativeServerMode() && typeof r.serverPlayersCount === 'number') {
    return Math.min(MAX_ROOM_PLAYERS, Math.max(0, r.serverPlayersCount));
  }
  let peerCardCount = 0;
  r.peerCards.forEach((info) => {
    if (!info) return;
    if (Array.isArray(info.cartellas)) {
      peerCardCount += info.cartellas.length;
    } else if (info.cartellaId) {
      peerCardCount += 1;
    }
  });
  const localCardsCount = r.peerCards.has(PEER_ID) ? 0 : getUserLockedCartellas().length;
  return Math.min(MAX_ROOM_PLAYERS, r.crowdTakenIds.size + peerCardCount + localCardsCount);
}

function hasRealHumanPlayerInRound() {
  const r = runtime.room;
  if (getUserLockedCartellas().length > 0) return true;
  for (const info of r.peerCards.values()) {
    if (!info) continue;
    if (Array.isArray(info.cartellas) && info.cartellas.length > 0) return true;
    if (info.cartellaId) return true;
  }
  return false;
}

function getRoomPot(stakeOverride = null) {
  const totalPlayers = getTotalRoomPlayers();
  const primary = getPrimaryUserCartella();
  const stake =
    stakeOverride !== null
      ? stakeOverride
      : primary
        ? primary.stake
        : state.selectedStake;
  return totalPlayers * stake;
}

function getDerashAmount(stakeOverride = null) {
  const r = runtime.room;
  if (isAuthoritativeServerMode() && typeof r.serverDerashPool === 'number') {
    return Math.max(0, Math.round(r.serverDerashPool));
  }
  return Math.round(getRoomPot(stakeOverride) * DERASH_PAYOUT_RATE);
}

function formatDerash(amount) {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')} ETB`;
}

function pickAvailableCartellaId() {
  const r = runtime.room;
  for (let attempt = 0; attempt < 150; attempt++) {
    const candidate = Math.floor(Math.random() * TOTAL_CARTELLAS) + 1;
    if (!hasUserLockedCartella(candidate) && !r.takenCartellas.has(candidate)) {
      return candidate;
    }
  }
  for (let id = 1; id <= TOTAL_CARTELLAS; id++) {
    if (!hasUserLockedCartella(id) && !r.takenCartellas.has(id)) {
      return id;
    }
  }
  return 1;
}

function addAnonymousCrowdCard(silent = false) {
  const r = runtime.room;
  if (getTotalRoomPlayers() >= MAX_ROOM_PLAYERS) return null;

  const cartellaId = pickAvailableCartellaId();
  if (hasUserLockedCartella(cartellaId) || r.takenCartellas.has(cartellaId)) {
    return null;
  }

  r.crowdTakenIds.add(cartellaId);
  rebuildTakenCartellas();

  if (
    !silent &&
    runtime.inRoom &&
    r.phase === 'INTERMISSION' &&
    r.previewCartellaId !== null &&
    r.previewCartellaId === cartellaId &&
    !hasUserLockedCartella(cartellaId)
  ) {
    showToast(`Cartella #${cartellaId} was just taken for this round.`);
  }

  return cartellaId;
}

function serializeRoomSnapshot() {
  const r = runtime.room;
  return {
    leaderId: runtime.leaderId,
    leaderHeartbeatAt: runtime.leaderHeartbeatAt,
    roomNumber: r.roomNumber,
    phase: r.phase,
    intermissionEndsAt: r.intermissionEndsAt,
    nextDrawAt: r.nextDrawAt,
    crowdTakenIds: Array.from(r.crowdTakenIds),
    peerCards: Array.from(r.peerCards.entries()),
    drawDeck: r.drawDeck,
    calledNumbers: r.calledNumbers,
    roundConcluded: r.roundConcluded,
    lastWinner: r.lastWinner,
  };
}

function writeSharedRoomSnapshot(claimLeadership = false) {
  const now = Date.now();
  if (claimLeadership) {
    runtime.leaderId = PEER_ID;
    runtime.leaderHeartbeatAt = now;
  }
  runtime.lastLeaseSaveAt = now;
  try {
    localStorage.setItem(ROOM_SYNC_KEY, JSON.stringify(serializeRoomSnapshot()));
  } catch {
    // Ignore storage quota issues
  }
}

function readSharedRoomSnapshot() {
  try {
    const raw = localStorage.getItem(ROOM_SYNC_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isRoomLeader() {
  return runtime.leaderId === PEER_ID;
}

function evaluateOneAwayStatus(cartellaId, calledSet) {
  if (!cartellaId || !calledSet || calledSet.size === 0) {
    return { isOneAway: false, missingNum: null, patternName: null, readyToClaim: false };
  }
  const grid = getCartellaGrid(cartellaId);

  let completedLineCount = 0;
  let oneAwayCandidate = null;

  for (let i = 0; i < WINNING_LINES.length; i++) {
    const line = WINNING_LINES[i];
    const missing = [];
    for (let k = 0; k < line.coords.length; k++) {
      const [row, col] = line.coords[k];
      const val = grid[row][col];
      if (val !== 'FREE' && !calledSet.has(val)) {
        missing.push(val);
      }
    }
    if (missing.length === 0) {
      completedLineCount += 1;
    } else if (missing.length === 1 && !oneAwayCandidate) {
      oneAwayCandidate = {
        isOneAway: true,
        missingNum: missing[0],
        patternName: line.label || line.patternName,
        readyToClaim: false,
      };
    }
  }

  const checkCustom = (patternDef) => {
    const missing = [];
    for (let k = 0; k < patternDef.coords.length; k++) {
      const [row, col] = patternDef.coords[k];
      const val = grid[row][col];
      if (val !== 'FREE' && !calledSet.has(val)) {
        missing.push(val);
      }
    }
    return { missing, patternName: patternDef.patternName || patternDef.label };
  };

  const corners = checkCustom(FOUR_CORNERS_DEF);
  const xPat = checkCustom(X_PATTERN_DEF);
  const fullHouse = checkCustom(FULL_HOUSE_DEF);

  const hasWin =
    completedLineCount >= 1 ||
    corners.missing.length === 0 ||
    xPat.missing.length === 0 ||
    fullHouse.missing.length === 0;

  if (hasWin) {
    return { isOneAway: false, missingNum: null, patternName: null, readyToClaim: true };
  }
  if (oneAwayCandidate) return oneAwayCandidate;
  if (corners.missing.length === 1) {
    return {
      isOneAway: true,
      missingNum: corners.missing[0],
      patternName: corners.patternName,
      readyToClaim: false,
    };
  }
  if (xPat.missing.length === 1) {
    return {
      isOneAway: true,
      missingNum: xPat.missing[0],
      patternName: xPat.patternName,
      readyToClaim: false,
    };
  }
  if (fullHouse.missing.length === 1) {
    return {
      isOneAway: true,
      missingNum: fullHouse.missing[0],
      patternName: fullHouse.patternName,
      readyToClaim: false,
    };
  }
  return { isOneAway: false, missingNum: null, patternName: null, readyToClaim: false };
}

function updateOneAwayAlerts({ notifyNew = true } = {}) {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (r.phase !== 'LIVE' || r.roundConcluded || cards.length === 0) {
    cards.forEach((c) => {
      c.isOneAway = false;
      c.oneAwayMissingNum = null;
      c.oneAwayPattern = null;
      c.readyToClaim = false;
    });
    return;
  }

  let triggeredCard = null;
  cards.forEach((card) => {
    const status = evaluateOneAwayStatus(card.cartellaId, r.calledSet);
    card.isOneAway = status.isOneAway;
    card.oneAwayMissingNum = status.missingNum;
    card.oneAwayPattern = status.patternName;
    card.readyToClaim = status.readyToClaim;
    if (status.isOneAway && !card.oneAwayAlerted) {
      card.oneAwayAlerted = true;
      if (notifyNew && !triggeredCard) {
        triggeredCard = card;
      }
    } else if (!status.isOneAway) {
      card.oneAwayAlerted = false;
    }
  });

  if (triggeredCard && notifyNew && runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
    playSound('one_away');
    const needLabel =
      typeof triggeredCard.oneAwayMissingNum === 'number'
        ? ` · Need ${formatBall(triggeredCard.oneAwayMissingNum)}`
        : '';
    showToast(`🔥 1 away from BINGO on Cartella #${triggeredCard.cartellaId}${needLabel}!`, 'info');
  }
}

function applySharedRoomSnapshot(snap) {
  if (!snap) return;
  const r = runtime.room;
  const prevPhase = r.phase;
  const prevRound = r.roomNumber;

  runtime.leaderId = snap.leaderId || runtime.leaderId;
  runtime.leaderHeartbeatAt = snap.leaderHeartbeatAt || Date.now();

  if (snap.roomNumber !== prevRound || (prevPhase === 'LIVE' && snap.phase === 'INTERMISSION')) {
    r.previewCartellaId = null;
    r.userCartellas = [];
    r.activeLiveCartellaId = null;
    r.pendingLocks = new Map();
    r.pendingUnlocks = new Map();
    runtime.lockingCartellaIds.clear();
    runtime.claimingBingo = false;
    r.crowdTakenIds = new Set();
    r.takenCartellas = new Set();
    r.autoDaub = state.profile.autoDaubDefault;
    runtime.searchQuery = '';
    if (els.cartellaSearchInput) els.cartellaSearchInput.value = '';
    if (els.clearSearchBtn) els.clearSearchBtn.classList.add('hidden');
  }

  r.roomNumber = snap.roomNumber;
  r.phase = snap.phase;
  r.intermissionEndsAt = snap.intermissionEndsAt;
  r.intermissionRemaining = Math.max(0, Math.ceil((snap.intermissionEndsAt - Date.now()) / 1000));
  r.nextDrawAt = snap.nextDrawAt || 0;
  r.crowdTakenIds = new Set(Array.isArray(snap.crowdTakenIds) ? snap.crowdTakenIds : []);
  r.peerCards = new Map(Array.isArray(snap.peerCards) ? snap.peerCards : []);
  r.drawDeck = Array.isArray(snap.drawDeck) ? [...snap.drawDeck] : [];
  r.calledNumbers = Array.isArray(snap.calledNumbers) ? [...snap.calledNumbers] : [];
  r.calledSet = new Set(r.calledNumbers);
  r.roundConcluded = Boolean(snap.roundConcluded);
  r.lastWinner = snap.lastWinner || null;

  // Restore local user cards if present in peerCards
  const ownCard = r.peerCards.get(PEER_ID);
  if (ownCard) {
    if (Array.isArray(ownCard.cartellas) && ownCard.cartellas.length > 0) {
      setUserLockedCartellasFromDetails(ownCard.cartellas);
    } else if (ownCard.cartellaId) {
      setUserLockedCartellasFromDetails([{ cartellaId: ownCard.cartellaId, stake: ownCard.stake }]);
    }
  }

  rebuildTakenCartellas();

  if (prevPhase !== r.phase || snap.roomNumber !== prevRound) {
    renderAll();
  }
}

function applyServerRoomSync(payload) {
  if (!payload || typeof payload !== 'object') return;
  const r = runtime.room;
  const prevPhase = r.phase;
  const prevRound = r.roomNumber;

  const isNewRound = typeof payload.roomNumber === 'number' && payload.roomNumber !== prevRound;
  const isReturningToIntermission = prevPhase === 'LIVE' && payload.phase === 'INTERMISSION';

  if (isNewRound || isReturningToIntermission) {
    r.previewCartellaId = null;
    r.userCartellas = [];
    r.activeLiveCartellaId = null;
    r.pendingLocks = new Map();
    r.pendingUnlocks = new Map();
    runtime.lockingCartellaIds.clear();
    runtime.claimingBingo = false;
    r.crowdTakenIds = new Set();
    r.takenCartellas = new Set();
    r.autoDaub = state.profile.autoDaubDefault;
    r.peerCards = new Map();
    runtime.searchQuery = '';
    if (els.cartellaSearchInput) els.cartellaSearchInput.value = '';
    if (els.clearSearchBtn) els.clearSearchBtn.classList.add('hidden');
  }

  if (typeof payload.roomNumber === 'number') {
    r.roomNumber = payload.roomNumber;
  }
  if (payload.phase === 'INTERMISSION' || payload.phase === 'LIVE') {
    r.phase = payload.phase;
  }

  const now = Date.now();
  if (typeof payload.intermissionEndsAt === 'number') {
    r.intermissionEndsAt = payload.intermissionEndsAt;
  } else if (typeof payload.remainingSeconds === 'number') {
    r.intermissionEndsAt = now + payload.remainingSeconds * 1000;
  }
  r.intermissionRemaining =
    typeof payload.remainingSeconds === 'number'
      ? Math.max(0, payload.remainingSeconds)
      : Math.max(0, Math.ceil((r.intermissionEndsAt - now) / 1000));

  r.nextDrawAt = typeof payload.nextDrawAt === 'number' ? payload.nextDrawAt : 0;
  r.autoDrawSecondsLeft =
    r.phase === 'LIVE' && r.nextDrawAt > 0
      ? (Math.max(0, r.nextDrawAt - now) / 1000).toFixed(1)
      : '3.5';

  r.serverPlayersCount =
    typeof payload.playersCount === 'number' ? payload.playersCount : r.serverPlayersCount;
  r.serverDerashPool =
    typeof payload.derashPool === 'number' ? payload.derashPool : r.serverDerashPool;

  if (Array.isArray(payload.myCartellas)) {
    const mergedDetails = [...payload.myCartellas];
    if (r.phase === 'INTERMISSION' && r.pendingLocks instanceof Map) {
      r.pendingLocks.forEach((pending) => {
        if (
          pending &&
          pending.roomNumber === r.roomNumber &&
          !mergedDetails.some((d) => Number(d?.cartellaId) === pending.cartellaId)
        ) {
          mergedDetails.push({ cartellaId: pending.cartellaId, stake: pending.stake });
        }
      });
    }
    setUserLockedCartellasFromDetails(mergedDetails);
  }

  const takenList = Array.isArray(payload.takenCartellas) ? payload.takenCartellas : [];
  r.crowdTakenIds = new Set(takenList.filter((id) => !hasUserLockedCartella(id)));
  syncUserPeerCardMap();

  r.calledNumbers = Array.isArray(payload.calledNumbers) ? [...payload.calledNumbers] : [];
  r.calledSet = new Set(r.calledNumbers);
  r.drawDeck = [];
  r.roundConcluded = Boolean(payload.roundConcluded);

  if (payload.lastWinner) {
    const sameRoundAsExisting =
      r.lastWinner && r.lastWinner.roundNumber === payload.lastWinner.roundNumber;
    r.lastWinner = {
      ...payload.lastWinner,
      isUserWinner: sameRoundAsExisting ? Boolean(r.lastWinner.isUserWinner) : false,
    };
  }

  if (payload.appSettings && typeof payload.appSettings === 'object') {
    runtime.appSettings = sanitizeClientAppSettings(payload.appSettings, runtime.appSettings);
  }

  rebuildTakenCartellas();

  if (prevPhase !== r.phase && r.phase === 'LIVE') {
    getUserLockedCartellas().forEach((c) => {
      c.marked = new Set(['FREE']);
      c.winningLineCoords = null;
      c.oneAwayAlerted = false;
    });
    hideWinnerToastOverlay();
    if (runtime.inRoom) {
      const ownedCount = getUserLockedIds().length;
      showToast(
        ownedCount > 0
          ? `Live Game started (${ownedCount} ${ownedCount === 1 ? 'card' : 'cards'} active · ${getTotalRoomPlayers()} / 300)`
          : `Live Game started (${getTotalRoomPlayers()} / 300 players · Spectator Mode)`,
        'success'
      );
    }
  }

  if (r.phase === 'LIVE' && r.calledNumbers.length > 0 && getUserLockedCartellas().length > 0) {
    if (r.autoDaub) {
      getUserLockedCartellas().forEach((card) => {
        const grid = getCartellaGrid(card.cartellaId);
        for (let row = 0; row < 5; row++) {
          for (let col = 0; col < 5; col++) {
            const val = grid[row][col];
            if (val !== 'FREE' && r.calledSet.has(val)) {
              card.marked.add(val);
            }
          }
        }
      });
    }
    updateOneAwayAlerts({ notifyNew: false });
  }

  renderAll();
}

function handlePeerLockCartella(payload, msg) {
  if ((msg && msg.senderId === 'server') || isAuthoritativeServerMode()) return;
  const r = runtime.room;
  if (!payload || payload.roomNumber !== r.roomNumber || payload.peerId === PEER_ID) return;

  const existing = r.peerCards.get(payload.peerId);
  const nextCards = Array.isArray(payload.cartellas)
    ? payload.cartellas
    : existing && Array.isArray(existing.cartellas)
      ? [...existing.cartellas.filter((c) => c.cartellaId !== payload.cartellaId), { cartellaId: payload.cartellaId, stake: payload.stake }]
      : [{ cartellaId: payload.cartellaId, stake: payload.stake }];

  r.peerCards.set(payload.peerId, {
    cartellaId: payload.cartellaId,
    stake: payload.stake,
    cartellas: nextCards,
    name: payload.playerName || 'Remote Player',
  });
  r.crowdTakenIds.delete(payload.cartellaId);
  rebuildTakenCartellas();

  if (r.previewCartellaId === payload.cartellaId && !hasUserLockedCartella(payload.cartellaId)) {
    if (runtime.inRoom && r.phase === 'INTERMISSION') {
      showToast(`Cartella #${payload.cartellaId} was just taken for this round.`);
    }
  }
  if (isRoomLeader()) {
    writeSharedRoomSnapshot(true);
  }
  renderAll();
}

function handlePeerClaimBingo(payload, msg) {
  if ((msg && msg.senderId === 'server') || isAuthoritativeServerMode()) return;
  const r = runtime.room;
  if (
    !payload ||
    payload.roomNumber !== r.roomNumber ||
    r.phase !== 'LIVE' ||
    r.roundConcluded ||
    payload.winnerPeerId === PEER_ID
  ) {
    return;
  }

  // Strictly verify peer card ownership and active pattern against called numbers
  const registeredPeer = r.peerCards.get(payload.winnerPeerId);
  const peerOwnsCard =
    registeredPeer &&
    (registeredPeer.cartellaId === payload.cartellaId ||
      (Array.isArray(registeredPeer.cartellas) &&
        registeredPeer.cartellas.some((c) => Number(c.cartellaId) === payload.cartellaId)));
  if (!peerOwnsCard) return;

  const markedPayload = Array.isArray(payload.markedIndices)
    ? payload.markedIndices
    : Array.isArray(payload.markedCells)
      ? payload.markedCells
      : null;

  const verification = validateBingoClaim({
    cartellaId: payload.cartellaId,
    markedCells: markedPayload,
    calledNumbers: r.calledNumbers,
    isBot: false,
  });
  if (!verification.valid || !verification.winningLine) return;

  concludeRoundWithWinner({
    winnerPeerId: payload.winnerPeerId,
    winnerName: payload.winnerName,
    isUserWinner: false,
    cartellaId: payload.cartellaId,
    winningLine: verification.winningLine,
    explicitDerash: payload.derashPrize,
    nextIntermissionEndsAt: payload.nextIntermissionEndsAt,
  });
}

function handleRoundWinnerEvent(payload) {
  const r = runtime.room;
  if (!payload || payload.roomNumber !== r.roomNumber || r.roundConcluded) return;

  const isBot = payload.winnerPeerId === 'bot';
  if (isBot && hasRealHumanPlayerInRound()) return;

  const verification = validateBingoClaim({
    cartellaId: payload.cartellaId,
    markedCells: null,
    calledNumbers: r.calledNumbers,
    isBot,
  });
  const verifiedLine =
    (verification.valid && verification.winningLine) ||
    payload.winningLine ||
    (isBot ? TWO_LINES_DEF : SINGLE_LINE_FALLBACK);

  concludeRoundWithWinner({
    winnerPeerId: payload.winnerPeerId,
    winnerName: payload.winnerName,
    isUserWinner: payload.winnerPeerId === PEER_ID || hasUserLockedCartella(payload.cartellaId),
    cartellaId: payload.cartellaId,
    winningLine: verifiedLine,
    explicitDerash: payload.derashPrize,
    nextIntermissionEndsAt: payload.nextIntermissionEndsAt,
  });
}

const roomProtocolHandlers = {
  HELLO: () => {
    if (!isAuthoritativeServerMode() && isRoomLeader()) {
      roomTransport.send('ROOM_SYNC', serializeRoomSnapshot());
    }
  },
  ROOM_SYNC: (payload, msg) => {
    if (msg && msg.senderId === 'server') {
      applyServerRoomSync(payload);
      return;
    }
    if (isAuthoritativeServerMode()) return;
    const r = runtime.room;
    if (
      payload &&
      (payload.roomNumber > r.roomNumber ||
        (payload.roomNumber === r.roomNumber &&
          (payload.calledNumbers?.length || 0) >= r.calledNumbers.length))
    ) {
      applySharedRoomSnapshot(payload);
      renderAll();
    }
  },
  LOCK_CONFIRMED: (payload) => {
    const r = runtime.room;
    if (!payload || payload.roomNumber !== r.roomNumber) return;
    const cid = Number(payload.cartellaId);
    r.pendingLocks.delete(cid);
    runtime.lockingCartellaIds.delete(cid);

    if (Array.isArray(payload.myCartellas)) {
      setUserLockedCartellasFromDetails(payload.myCartellas);
    } else if (Number.isInteger(cid) && cid >= 1 && !hasUserLockedCartella(cid)) {
      const merged = [
        ...getUserLockedCartellas().map((c) => ({
          cartellaId: c.cartellaId,
          stake: c.stake,
          fromPlay: c.fromPlay,
          fromWin: c.fromWin,
        })),
        {
          cartellaId: cid,
          stake: payload.stake || state.selectedStake,
          fromPlay:
            typeof payload.stakeFromPlay === 'number'
              ? payload.stakeFromPlay
              : payload.stake || state.selectedStake,
          fromWin: typeof payload.stakeFromWin === 'number' ? payload.stakeFromWin : 0,
        },
      ];
      setUserLockedCartellasFromDetails(merged);
    }
    if (Number.isInteger(cid) && cid >= 1) {
      r.previewCartellaId = cid;
    }
    playSound('place');
    const count = getUserLockedIds().length;
    showToast(
      `Cartella #${cid} locked (${count}/${MAX_CARTELLAS_PER_PLAYER})! Tap again to unlock.`,
      'success'
    );
    renderAll();
  },
  LOCK_REJECTED: (payload) => {
    const r = runtime.room;
    const rejectedCardId = Number(payload?.cartellaId);
    const pending = Number.isInteger(rejectedCardId) ? r.pendingLocks.get(rejectedCardId) : null;
    if (Number.isInteger(rejectedCardId)) {
      r.pendingLocks.delete(rejectedCardId);
      runtime.lockingCartellaIds.delete(rejectedCardId);
    } else {
      r.pendingLocks.clear();
      runtime.lockingCartellaIds.clear();
    }

    if (pending && pending.roomNumber === r.roomNumber) {
      const refundAmount = Number(pending.stake || payload?.stake) || 0;
      const refundPlay =
        typeof pending.fromPlay === 'number' ? Math.max(0, pending.fromPlay) : refundAmount;
      const refundWin =
        typeof pending.fromWin === 'number' ? Math.max(0, pending.fromWin) : 0;
      if (refundPlay + refundWin > 0) {
        syncPersistedStateFromStorage();
        state.playBalance = Math.round((state.playBalance + refundPlay) * 100) / 100;
        state.winBalance = Math.round((state.winBalance + refundWin) * 100) / 100;
        recordWalletTransaction({
          txType: 'REFUND',
          direction: 'credit',
          label: `Cartella Lock Refund · Room #${r.roomNumber} (#${rejectedCardId || ''})`,
          amount: Math.round((refundPlay + refundWin) * 100) / 100,
          balanceAfter: state.playBalance,
          secondaryBalanceText: `Play: ${state.playBalance} · Win: ${state.winBalance} ETB`,
        });
        saveState();
      }
    }

    if (Array.isArray(payload?.myCartellas)) {
      setUserLockedCartellasFromDetails(payload.myCartellas);
    } else if (Number.isInteger(rejectedCardId)) {
      const remaining = getUserLockedCartellas()
        .filter((c) => c.cartellaId !== rejectedCardId)
        .map((c) => ({
          cartellaId: c.cartellaId,
          stake: c.stake,
          fromPlay: c.fromPlay,
          fromWin: c.fromWin,
        }));
      setUserLockedCartellasFromDetails(remaining);
    }

    playSound('error');
    showToast(payload?.reason || 'Could not lock cartella for this round.', 'error');
    renderAll();
  },
  UNLOCK_CONFIRMED: (payload) => {
    const r = runtime.room;
    if (!payload || payload.roomNumber !== r.roomNumber) return;
    const cid = Number(payload.cartellaId);
    const pendingUnlock = Number.isInteger(cid) ? r.pendingUnlocks.get(cid) : null;
    if (Number.isInteger(cid)) {
      r.pendingUnlocks.delete(cid);
      runtime.lockingCartellaIds.delete(cid);
    }

    if (!pendingUnlock || !pendingUnlock.refunded) {
      const refundAmount = Number(payload.stake) || 0;
      const refundPlay =
        typeof payload.stakeFromPlay === 'number' ? Math.max(0, payload.stakeFromPlay) : refundAmount;
      const refundWin =
        typeof payload.stakeFromWin === 'number' ? Math.max(0, payload.stakeFromWin) : 0;
      if (refundPlay + refundWin > 0) {
        syncPersistedStateFromStorage();
        state.playBalance = Math.round((state.playBalance + refundPlay) * 100) / 100;
        state.winBalance = Math.round((state.winBalance + refundWin) * 100) / 100;
        recordWalletTransaction({
          txType: 'REFUND',
          direction: 'credit',
          label: `Cartella Unlocked · Room #${r.roomNumber} (#${cid})`,
          amount: Math.round((refundPlay + refundWin) * 100) / 100,
          balanceAfter: state.playBalance,
          secondaryBalanceText: `Play: ${state.playBalance} · Win: ${state.winBalance} ETB`,
        });
        saveState();
      }
    }

    if (Array.isArray(payload.myCartellas)) {
      setUserLockedCartellasFromDetails(payload.myCartellas);
    } else if (Number.isInteger(cid)) {
      const remaining = getUserLockedCartellas()
        .filter((c) => c.cartellaId !== cid)
        .map((c) => ({
          cartellaId: c.cartellaId,
          stake: c.stake,
          fromPlay: c.fromPlay,
          fromWin: c.fromWin,
        }));
      setUserLockedCartellasFromDetails(remaining);
    }

    playSound('unlock');
    showToast(`Cartella #${cid} unlocked and stake refunded.`, 'info');
    renderAll();
  },
  UNLOCK_REJECTED: (payload) => {
    const r = runtime.room;
    const cid = Number(payload?.cartellaId);
    const pendingUnlock = Number.isInteger(cid) ? r.pendingUnlocks.get(cid) : null;
    if (Number.isInteger(cid)) {
      r.pendingUnlocks.delete(cid);
      runtime.lockingCartellaIds.delete(cid);
    }

    if (Array.isArray(payload?.myCartellas)) {
      if (pendingUnlock && pendingUnlock.refunded && pendingUnlock.stake > 0) {
        const stillOwned = payload.myCartellas.some((c) => Number(c?.cartellaId) === cid);
        if (stillOwned) {
          syncPersistedStateFromStorage();
          const takePlay =
            typeof pendingUnlock.fromPlay === 'number'
              ? pendingUnlock.fromPlay
              : pendingUnlock.stake;
          const takeWin = typeof pendingUnlock.fromWin === 'number' ? pendingUnlock.fromWin : 0;
          state.playBalance = Math.max(0, Math.round((state.playBalance - takePlay) * 100) / 100);
          state.winBalance = Math.max(0, Math.round((state.winBalance - takeWin) * 100) / 100);
          saveState();
        }
      }
      setUserLockedCartellasFromDetails(payload.myCartellas);
    }

    playSound('error');
    showToast(payload?.reason || 'Could not unlock cartella.', 'error');
    renderAll();
  },
  CLAIM_REJECTED: (payload) => {
    runtime.claimingBingo = false;
    playSound('error');
    showToast(payload?.reason || 'BINGO claim could not be verified.', 'error');
    if (runtime.inRoom && runtime.room.phase === 'LIVE') {
      renderLiveArena();
    }
  },
  CROWD_UPDATE: (payload) => {
    if (isAuthoritativeServerMode()) return;
    const r = runtime.room;
    if (payload && payload.roomNumber === r.roomNumber && r.phase === 'INTERMISSION') {
      r.crowdTakenIds = new Set(payload.crowdTakenIds || []);
      if (Array.isArray(payload.peerCards)) {
        r.peerCards = new Map(payload.peerCards);
      }
      rebuildTakenCartellas();
      if (runtime.inRoom) {
        renderLockedCartellasStrip();
        renderCartellaNumberGrid();
        renderPreviewPanel();
        renderRoomTopbar();
      } else {
        renderLobby();
      }
    }
  },
  LOCK_CARTELLA: handlePeerLockCartella,
  CARD_PLACED: handlePeerLockCartella,
  PHASE_LIVE: (payload) => {
    if (isAuthoritativeServerMode()) return;
    const r = runtime.room;
    if (payload && payload.roomNumber === r.roomNumber && r.phase !== 'LIVE') {
      r.phase = 'LIVE';
      r.drawDeck = Array.isArray(payload.drawDeck) ? [...payload.drawDeck] : [];
      r.calledNumbers = [];
      r.calledSet = new Set();
      getUserLockedCartellas().forEach((c) => {
        c.marked = new Set(['FREE']);
        c.winningLineCoords = null;
        c.oneAwayAlerted = false;
      });
      r.nextDrawAt = payload.nextDrawAt || Date.now() + AUTO_DRAW_MS;
      r.autoDrawSecondsLeft = '3.5';
      r.roundConcluded = false;
      if (Array.isArray(payload.crowdTakenIds)) {
        r.crowdTakenIds = new Set(payload.crowdTakenIds);
      }
      if (Array.isArray(payload.peerCards)) {
        r.peerCards = new Map(payload.peerCards);
      }
      rebuildTakenCartellas();
      if (runtime.inRoom) {
        const ownedCount = getUserLockedIds().length;
        showToast(
          ownedCount > 0
            ? `Live Game started (${ownedCount} ${ownedCount === 1 ? 'card' : 'cards'} active · ${getTotalRoomPlayers()} / 300)`
            : `Live Game started (${getTotalRoomPlayers()} / 300 players · Spectator Mode)`,
          'success'
        );
      }
      renderAll();
    }
  },
  BALL_DRAWN: (payload) => {
    const r = runtime.room;
    if (payload && payload.roomNumber === r.roomNumber && r.phase === 'LIVE' && !r.roundConcluded) {
      const nextNum = payload.num;
      if (!r.calledSet.has(nextNum)) {
        r.calledNumbers = Array.isArray(payload.calledNumbers)
          ? [...payload.calledNumbers]
          : [...r.calledNumbers, nextNum];
        r.calledSet = new Set(r.calledNumbers);
        r.drawDeck = Array.isArray(payload.drawDeck) ? [...payload.drawDeck] : r.drawDeck;
        r.nextDrawAt = payload.nextDrawAt || Date.now() + AUTO_DRAW_MS;
        r.autoDrawSecondsLeft = '3.5';

        if (runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
          playSound('ball');
          speakBallCallout(nextNum);
        }

        const autoClaimed = applyAutoMarkForBall(nextNum);
        if (!autoClaimed && !r.roundConcluded) {
          updateOneAwayAlerts({ notifyNew: true });
          renderLiveArena();
          popLatestBallVisual();
        }
      }
    }
  },
  CLAIM_BINGO: handlePeerClaimBingo,
  BINGO_CLAIMED: handlePeerClaimBingo,
  ROUND_WINNER: handleRoundWinnerEvent,
  BOT_BINGO_WIN: (payload) =>
    handleRoundWinnerEvent(payload ? { ...payload, winnerPeerId: 'bot' } : null),
  GUARANTEED_WINNER: handleRoundWinnerEvent,
  REACTION: (payload) => {
    if (payload && payload.roomNumber === runtime.room.roomNumber && payload.reaction) {
      spawnReactionBubble(payload.reaction);
    }
  },
  PEER_LEAVE: (payload) => {
    if (payload && payload.peerId === runtime.leaderId) {
      runtime.leaderHeartbeatAt = 0;
    }
  },
  VIRTUAL_CREDITS_GRANTED: (payload) => {
    const grants = Array.isArray(payload?.grants) ? payload.grants : [];
    applyAuthoritativeGrants(grants);
  },
  SETTINGS_UPDATED: (payload) => {
    if (payload && payload.appSettings && typeof payload.appSettings === 'object') {
      runtime.appSettings = sanitizeClientAppSettings(payload.appSettings, runtime.appSettings);
      if (runtime.activeTab === 'wallet') {
        renderWalletTab();
      } else if (runtime.activeTab === 'admin' && isAdminAccessAllowed()) {
        renderAdminTab();
      }
    }
  },
  WALLET_REQUEST_DECIDED: (payload) => {
    applyWalletDecisionEffects(payload?.effects, payload?.requests);
  },
  ACCOUNT_STATUS: (payload) => {
    if (payload && payload.isRestricted) {
      showToast('Your account is currently restricted by the Super Admin.', 'error');
    } else if (payload && payload.isRestricted === false) {
      showToast('Your account access has been restored by the Super Admin.', 'success');
    }
  },
};

roomTransport.registerHandlers(roomProtocolHandlers);

function startNewIntermission(incrementRound = true, broadcast = false, fixedEndsAt = null) {
  const r = runtime.room;
  const authoritative = isAuthoritativeServerMode();

  if (incrementRound) {
    r.roomNumber += 1;
  }

  r.phase = 'INTERMISSION';
  r.intermissionEndsAt = fixedEndsAt || Date.now() + INTERMISSION_SECONDS * 1000;
  r.intermissionRemaining = Math.max(0, Math.ceil((r.intermissionEndsAt - Date.now()) / 1000));
  r.lastCrowdJoinAt = Date.now();
  r.previewCartellaId = null;
  r.userCartellas = [];
  r.activeLiveCartellaId = null;
  r.pendingLocks = new Map();
  r.pendingUnlocks = new Map();
  runtime.lockingCartellaIds.clear();
  runtime.claimingBingo = false;
  r.crowdTakenIds = new Set();
  r.peerCards = new Map();
  r.takenCartellas = new Set();
  r.drawDeck = [];
  r.calledNumbers = [];
  r.calledSet = new Set();
  r.autoDaub = state.profile.autoDaubDefault;
  r.nextDrawAt = 0;
  r.autoDrawSecondsLeft = '3.5';
  r.roundConcluded = false;
  runtime.searchQuery = '';
  if (els.cartellaSearchInput) els.cartellaSearchInput.value = '';
  if (els.clearSearchBtn) els.clearSearchBtn.classList.add('hidden');

  if (!authoritative) {
    if (broadcast || isRoomLeader()) {
      writeSharedRoomSnapshot(true);
      roomTransport.send('ROOM_SYNC', serializeRoomSnapshot());
    }
  } else {
    r.serverPlayersCount = 0;
    r.serverDerashPool = 0;
  }

  renderAll();
}

function createClientShuffledDeck() {
  const deck = Array.from({ length: 75 }, (_, i) => i + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

const CLIENT_LINE_MASKS = WINNING_LINES.map((line) =>
  line.indices.reduce((mask, idx) => mask | (1 << idx), 0)
);

function countClientLineMasks(mask) {
  let count = 0;
  for (let i = 0; i < CLIENT_LINE_MASKS.length; i++) {
    if ((mask & CLIENT_LINE_MASKS[i]) === CLIENT_LINE_MASKS[i]) count += 1;
  }
  return count;
}

function buildClientNumberBitLookup(cartellaIds) {
  return cartellaIds.map((id) => {
    const grid = getCartellaGrid(id);
    const map = new Map();
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const val = grid[r][c];
        if (typeof val === 'number') map.set(val, 1 << (r * 5 + c));
      }
    }
    return map;
  });
}

function evaluateClientDeckCompletion(deck, humanLookups, botLookups) {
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
          if (countClientLineMasks(humanMasks[i]) >= 1) {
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
          const lines = countClientLineMasks(botMasks[j]);
          if (lines >= 1 && firstBotSingleLineIdx === 75) firstBotSingleLineIdx = step;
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

function buildFairClientLiveDeck(humanIds, botIds) {
  if (humanIds.length === 0) return createClientShuffledDeck();
  const humanLookups = buildClientNumberBitLookup(humanIds);
  const botLookups = buildClientNumberBitLookup(botIds);
  let bestSafe = null;
  for (let attempt = 0; attempt < 36; attempt++) {
    const candidate = createClientShuffledDeck();
    const ev = evaluateClientDeckCompletion(candidate, humanLookups, botLookups);
    if (ev.firstHumanWinIdx < ev.firstBotSingleLineIdx) return candidate;
    if (ev.firstHumanWinIdx < ev.firstBotWinIdx && !bestSafe) bestSafe = candidate;
  }
  if (bestSafe) return bestSafe;

  const chosenHumanId = humanIds[Math.floor(Math.random() * humanIds.length)];
  const chosenGrid = getCartellaGrid(chosenHumanId);
  const chosenLine = WINNING_LINES[Math.floor(Math.random() * WINNING_LINES.length)];
  const winNums = new Set();
  for (const [r, c] of chosenLine.coords) {
    const val = chosenGrid[r][c];
    if (typeof val === 'number') winNums.add(val);
  }
  const deck = createClientShuffledDeck();
  const winArr = Array.from(winNums);
  const pool = Array.from({ length: 16 }, (_, idx) => idx);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const targetSlots = pool.slice(0, winArr.length).sort((a, b) => a - b);
  for (let i = 0; i < winArr.length; i++) {
    const curIdx = deck.indexOf(winArr[i]);
    const tIdx = targetSlots[i];
    if (curIdx !== -1 && curIdx !== tIdx) {
      [deck[tIdx], deck[curIdx]] = [deck[curIdx], deck[tIdx]];
    }
  }
  for (let guard = 0; guard < 60; guard++) {
    const ev = evaluateClientDeckCompletion(deck, humanLookups, botLookups);
    if (ev.firstHumanWinIdx < ev.firstBotWinIdx) break;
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

function transitionToLiveGame(broadcast = true) {
  const r = runtime.room;
  if (r.phase === 'LIVE') return;

  r.phase = 'LIVE';
  r.calledNumbers = [];
  r.calledSet = new Set();
  getUserLockedCartellas().forEach((c) => {
    c.marked = new Set(['FREE']);
    c.winningLineCoords = null;
    c.oneAwayAlerted = false;
  });
  r.nextDrawAt = Date.now() + AUTO_DRAW_MS;
  r.autoDrawSecondsLeft = '3.5';
  r.roundConcluded = false;

  const humanIds = [...getUserLockedIds()];
  r.peerCards.forEach((info, peerId) => {
    if (peerId === PEER_ID || !info) return;
    if (Array.isArray(info.cartellas)) {
      info.cartellas.forEach((c) => {
        if (c && c.cartellaId) humanIds.push(c.cartellaId);
      });
    } else if (info.cartellaId) {
      humanIds.push(info.cartellaId);
    }
  });
  const botIds = Array.from(r.crowdTakenIds);
  r.drawDeck = buildFairClientLiveDeck(humanIds, botIds);

  if (broadcast && isRoomLeader()) {
    writeSharedRoomSnapshot(true);
    roomTransport.send('PHASE_LIVE', {
      roomNumber: r.roomNumber,
      drawDeck: r.drawDeck,
      nextDrawAt: r.nextDrawAt,
      crowdTakenIds: Array.from(r.crowdTakenIds),
      peerCards: Array.from(r.peerCards.entries()),
    });
  }

  if (runtime.inRoom) {
    const ownedCount = getUserLockedIds().length;
    showToast(
      ownedCount > 0
        ? `Live Game started (${ownedCount} ${ownedCount === 1 ? 'card' : 'cards'} active · ${getTotalRoomPlayers()} / 300)`
        : `Live Game started (${getTotalRoomPlayers()} / 300 players · Spectator Mode)`,
      'success'
    );
  }

  renderAll();
}

function drawNextBall() {
  const r = runtime.room;
  if (r.phase !== 'LIVE' || r.roundConcluded) return;

  if (r.drawDeck.length === 0) {
    resolveGuaranteedRoundWinner(true);
    return;
  }

  const nextNum = r.drawDeck.shift();
  r.calledNumbers.push(nextNum);
  r.calledSet.add(nextNum);
  r.nextDrawAt = Date.now() + AUTO_DRAW_MS;
  r.autoDrawSecondsLeft = '3.5';

  if (runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
    playSound('ball');
    speakBallCallout(nextNum);
  }

  if (isRoomLeader()) {
    writeSharedRoomSnapshot(true);
    roomTransport.send('BALL_DRAWN', {
      roomNumber: r.roomNumber,
      num: nextNum,
      calledNumbers: r.calledNumbers,
      drawDeck: r.drawDeck,
      nextDrawAt: r.nextDrawAt,
    });
  }

  // Auto-Mark matching cell and automatically claim BINGO if a winning pattern completes
  const autoClaimed = applyAutoMarkForBall(nextNum);
  if (autoClaimed || r.roundConcluded) {
    return;
  }

  updateOneAwayAlerts({ notifyNew: true });
  renderLiveArena();
  popLatestBallVisual();

  // Conditional Winner Priority:
  // - If >= 1 real human player placed a card, bots NEVER win (only real players can claim BINGO).
  // - If 0 real human players are in the round, a bot ONLY qualifies upon completing TWO LINES.
  if (isRoomLeader() && !hasRealHumanPlayerInRound() && r.calledNumbers.length >= 8) {
    const botIds = Array.from(r.crowdTakenIds);
    for (let i = 0; i < botIds.length; i++) {
      const botCardId = botIds[i];
      const botValidation = validateBingoClaim({
        cartellaId: botCardId,
        markedCells: null,
        calledNumbers: r.calledNumbers,
        isBot: true,
      });
      if (botValidation.valid && botValidation.winningLine) {
        const botName = BOT_WINNER_NAMES[botCardId % BOT_WINNER_NAMES.length];
        const derashPrize = getDerashAmount(state.selectedStake);
        const nextEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;

        roomTransport.send('ROUND_WINNER', {
          roomNumber: r.roomNumber,
          patternName: botValidation.patternName,
          winnerPeerId: 'bot',
          winnerName: botName,
          cartellaId: botCardId,
          winningLine: botValidation.winningLine,
          derashPrize,
          nextIntermissionEndsAt: nextEndsAt,
        });

        concludeRoundWithWinner({
          winnerPeerId: 'bot',
          winnerName: botName,
          isUserWinner: false,
          cartellaId: botCardId,
          winningLine: botValidation.winningLine,
          explicitDerash: derashPrize,
          nextIntermissionEndsAt: nextEndsAt,
        });
        return;
      }
    }
  }

  // If all 75 balls have been drawn, guarantee a round winner (never end without a winner)
  if (r.drawDeck.length === 0) {
    setTimeout(() => {
      if (runtime.room.phase === 'LIVE' && !runtime.room.roundConcluded && isRoomLeader()) {
        resolveGuaranteedRoundWinner(true);
      }
    }, 1500);
  }
}

function concludeRoundWithWinner({
  winnerPeerId = PEER_ID,
  winnerName,
  isUserWinner,
  cartellaId,
  winningLine,
  explicitDerash = null,
  nextIntermissionEndsAt = null,
}) {
  const r = runtime.room;
  if (r.roundConcluded) return;
  r.roundConcluded = true;
  runtime.claimingBingo = false;

  syncPersistedStateFromStorage();

  const userCards = getUserLockedCartellas();
  const totalUserStakePaid = getUserTotalStakePaid();
  const primaryCard = getPrimaryUserCartella();
  const stakeUsed = primaryCard ? primaryCard.stake : state.selectedStake;
  const derashPrize =
    explicitDerash !== null
      ? explicitDerash
      : Math.max(Math.round(stakeUsed * DERASH_PAYOUT_RATE), getDerashAmount(stakeUsed));
  const ballsCount = r.calledNumbers.length;
  const hadUserPlaced = userCards.length > 0;

  const resolvedWinnerName = isUserWinner
    ? state.profile.name
    : winnerName === 'You'
      ? 'Remote Player'
      : winnerName;

  if (isUserWinner) {
    state.winBalance += derashPrize;
    recordWalletTransaction({
      txType: 'DERASH_WIN',
      direction: 'credit',
      label: `BINGO Derash Win · Room #${r.roomNumber} (#${cartellaId})`,
      amount: derashPrize,
      balanceAfter: state.winBalance,
    });
    playSound('win');
  }

  cancelSpeechCallout();

  const resolvedPatternName = winningLine
    ? winningLine.patternName || winningLine.label
    : 'Single Line';

  r.lastWinner = {
    roundNumber: r.roomNumber,
    winnerPeerId,
    winnerName: resolvedWinnerName,
    cartellaId,
    pot: derashPrize,
    lineLabel: winningLine ? winningLine.label : resolvedPatternName,
    patternName: resolvedPatternName,
    isUserWinner,
  };

  // Update leaderboard stats
  const lb = state.leaderboard;
  const lbKey = isUserWinner ? 'You' : resolvedWinnerName;
  if (!lb[lbKey]) {
    lb[lbKey] = {
      name: lbKey,
      wins: 0,
      bestStreak: 0,
      currentStreak: 0,
      totalWon: 0,
    };
  }
  Object.keys(lb).forEach((nameKey) => {
    if (nameKey === lbKey) {
      lb[nameKey].wins += 1;
      lb[nameKey].currentStreak += 1;
      lb[nameKey].bestStreak = Math.max(lb[nameKey].bestStreak, lb[nameKey].currentStreak);
      lb[nameKey].totalWon += derashPrize;
    } else {
      lb[nameKey].currentStreak = 0;
    }
  });

  // Record history entry
  state.history.unshift({
    roundNumber: r.roomNumber,
    patternName: resolvedPatternName,
    timestamp: Date.now(),
    stake: hadUserPlaced ? totalUserStakePaid : 0,
    cartellaId: hadUserPlaced ? (isUserWinner ? cartellaId : userCards[0].cartellaId) : null,
    winnerName: resolvedWinnerName,
    winnerCartellaId: cartellaId,
    isUserWinner,
    hadUserPlaced,
    payout: isUserWinner ? derashPrize : hadUserPlaced ? -totalUserStakePaid : 0,
    ballsDrawn: ballsCount,
  });

  state.history = state.history.slice(0, 50);
  saveState();

  // Show compact non-blocking floating winner announcement while smoothly entering next intermission
  if (runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
    showWinnerToastOverlay({
      winnerName: resolvedWinnerName,
      isUserWinner,
      cartellaId,
      winningLine,
      pot: derashPrize,
    });
  } else {
    showToast(
      `Room #${r.roomNumber} won by ${resolvedWinnerName} · ${resolvedPatternName} · Derash ${formatDerash(derashPrize)}`
    );
  }

  // Transition immediately to the next shared 45-second intermission
  const nextEndsAt = nextIntermissionEndsAt || Date.now() + INTERMISSION_SECONDS * 1000;
  startNewIntermission(
    true,
    !isAuthoritativeServerMode() && (isUserWinner || isRoomLeader()),
    nextEndsAt
  );
}

function resolveGuaranteedRoundWinner(broadcast = true) {
  const r = runtime.room;
  if (r.roundConcluded) return;

  const nextEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;

  // Priority 1: If at least one real human player is in the round, a real player MUST win
  if (hasRealHumanPlayerInRound()) {
    const candidates = [];

    getUserLockedCartellas().forEach((card) => {
      const grid = getCartellaGrid(card.cartellaId);
      const markedProgress = getMarkedCellIndices(grid, r.calledSet, card.marked).size;
      const calledProgress = getMarkedCellIndices(grid, r.calledSet, null).size;
      const markedValidation = validateBingoClaim({
        cartellaId: card.cartellaId,
        markedCells: card.marked,
        calledNumbers: r.calledNumbers,
        isBot: false,
      });
      const calledValidation = validateBingoClaim({
        cartellaId: card.cartellaId,
        markedCells: null,
        calledNumbers: r.calledNumbers,
        isBot: false,
      });
      const bestClaim = markedValidation.valid
        ? markedValidation
        : calledValidation.valid
          ? calledValidation
          : null;
      candidates.push({
        peerId: PEER_ID,
        name: state.profile.name,
        cartellaId: card.cartellaId,
        stake: card.stake || state.selectedStake,
        completedLinesCount: bestClaim
          ? bestClaim.completedLinesCount
          : calledValidation.completedLinesCount,
        markedProgress,
        calledProgress,
        hasWinningPattern: Boolean(bestClaim),
        winningLine: (bestClaim && bestClaim.winningLine) || SINGLE_LINE_FALLBACK,
        isLocal: true,
        localCardRef: card,
      });
    });

    r.peerCards.forEach((info, peerId) => {
      if (peerId === PEER_ID || !info) return;
      const peerCardEntries = Array.isArray(info.cartellas)
        ? info.cartellas
        : info.cartellaId
          ? [{ cartellaId: info.cartellaId, stake: info.stake }]
          : [];
      peerCardEntries.forEach((entry) => {
        const cid = Number(entry?.cartellaId);
        if (!Number.isInteger(cid)) return;
        const grid = getCartellaGrid(cid);
        const progress = getMarkedCellIndices(grid, r.calledSet, null).size;
        const validation = validateBingoClaim({
          cartellaId: cid,
          markedCells: null,
          calledNumbers: r.calledNumbers,
          isBot: false,
        });
        candidates.push({
          peerId,
          name: info.name || 'Remote Player',
          cartellaId: cid,
          stake: Number(entry?.stake) || info.stake || state.selectedStake,
          completedLinesCount: validation.completedLinesCount,
          markedProgress: progress,
          calledProgress: progress,
          hasWinningPattern: validation.valid,
          winningLine: (validation.valid && validation.winningLine) || SINGLE_LINE_FALLBACK,
          isLocal: false,
        });
      });
    });

    candidates.sort(
      (a, b) =>
        Number(b.hasWinningPattern) - Number(a.hasWinningPattern) ||
        b.completedLinesCount - a.completedLinesCount ||
        b.markedProgress - a.markedProgress ||
        b.calledProgress - a.calledProgress ||
        Number(b.isLocal) - Number(a.isLocal)
    );

    const winner = candidates[0];
    if (winner) {
      const derashPrize = Math.max(
        Math.round(winner.stake * DERASH_PAYOUT_RATE),
        getDerashAmount(winner.stake)
      );

      if (winner.isLocal && winner.localCardRef) {
        winner.localCardRef.winningLineCoords = winner.winningLine.coords;
        r.activeLiveCartellaId = winner.cartellaId;
        renderLiveArena();
      }

      if (broadcast) {
        roomTransport.send('ROUND_WINNER', {
          roomNumber: r.roomNumber,
          patternName: winner.winningLine.patternName || winner.winningLine.label,
          winnerPeerId: winner.peerId,
          winnerName: winner.name,
          cartellaId: winner.cartellaId,
          winningLine: winner.winningLine,
          derashPrize,
          nextIntermissionEndsAt: nextEndsAt,
        });
      }

      concludeRoundWithWinner({
        winnerPeerId: winner.peerId,
        winnerName: winner.name,
        isUserWinner: winner.isLocal,
        cartellaId: winner.cartellaId,
        winningLine: winner.winningLine,
        explicitDerash: derashPrize,
        nextIntermissionEndsAt: nextEndsAt,
      });
      return;
    }
  }

  // Priority 2: Zero real players in the round -> bot may ONLY win with Two Lines (TWO_LINES)
  const botIds = r.crowdTakenIds.size > 0 ? Array.from(r.crowdTakenIds) : [1];
  let bestBotId = botIds[0];
  let bestLinesCount = -1;
  let bestProgress = -1;
  let bestLine = null;

  for (let i = 0; i < botIds.length; i++) {
    const id = botIds[i];
    const grid = getCartellaGrid(id);
    const botValidation = validateBingoClaim({
      cartellaId: id,
      markedCells: null,
      calledNumbers: r.calledNumbers,
      isBot: true,
    });
    const progress = getMarkedCellIndices(grid, r.calledSet, null).size;
    const linesCount = botValidation.completedLinesCount;

    if (botValidation.valid && botValidation.winningLine) {
      if (
        !bestLine ||
        linesCount > bestLinesCount ||
        (linesCount === bestLinesCount && progress > bestProgress)
      ) {
        bestBotId = id;
        bestLinesCount = linesCount;
        bestProgress = progress;
        bestLine = botValidation.winningLine;
      }
    } else if (
      !bestLine &&
      (linesCount > bestLinesCount || (linesCount === bestLinesCount && progress > bestProgress))
    ) {
      bestBotId = id;
      bestLinesCount = linesCount;
      bestProgress = progress;
    }
  }

  const winningLine = bestLine || TWO_LINES_DEF;
  const botName = BOT_WINNER_NAMES[bestBotId % BOT_WINNER_NAMES.length];
  const derashPrize = getDerashAmount(state.selectedStake);

  if (broadcast) {
    roomTransport.send('ROUND_WINNER', {
      roomNumber: r.roomNumber,
      patternName: winningLine.patternName || 'Two Lines',
      winnerPeerId: 'bot',
      winnerName: botName,
      cartellaId: bestBotId,
      winningLine,
      derashPrize,
      nextIntermissionEndsAt: nextEndsAt,
    });
  }

  concludeRoundWithWinner({
    winnerPeerId: 'bot',
    winnerName: botName,
    isUserWinner: false,
    cartellaId: bestBotId,
    winningLine,
    explicitDerash: derashPrize,
    nextIntermissionEndsAt: nextEndsAt,
  });
}

/* --------------------------------------------------------------------------
   Global System Heartbeat (Strict 45s Intermission + 3.5s Automated Caller)
   -------------------------------------------------------------------------- */

function startRoomHeartbeat() {
  setInterval(() => {
    const r = runtime.room;
    const now = Date.now();

    if (isAuthoritativeServerMode()) {
      if (r.phase === 'INTERMISSION') {
        const remainingMs = Math.max(0, r.intermissionEndsAt - now);
        r.intermissionRemaining = Math.ceil(remainingMs / 1000);
      } else if (r.phase === 'LIVE') {
        const msLeft = r.nextDrawAt > 0 ? Math.max(0, r.nextDrawAt - now) : 0;
        r.autoDrawSecondsLeft = (msLeft / 1000).toFixed(1);
      }
      updateTimersOnly();
      return;
    }

    // Leader lease check & seamless failover across open tabs (LOCAL MODE)
    const latestSnap = readSharedRoomSnapshot();
    if (latestSnap) {
      runtime.leaderId = latestSnap.leaderId;
      runtime.leaderHeartbeatAt = latestSnap.leaderHeartbeatAt;
    }

    if (!runtime.leaderId || now - runtime.leaderHeartbeatAt > 2500) {
      writeSharedRoomSnapshot(true);
    }

    if (isRoomLeader() && now - runtime.lastLeaseSaveAt >= 1000) {
      writeSharedRoomSnapshot(true);
    }

    if (r.phase === 'INTERMISSION') {
      const remainingMs = Math.max(0, r.intermissionEndsAt - now);
      r.intermissionRemaining = Math.ceil(remainingMs / 1000);

      // Leader simulates gradual background room occupancy over the intermission window
      const targetBots = Math.max(
        0,
        Math.min(
          MAX_ROOM_PLAYERS,
          Number((runtime.appSettings || DEFAULT_APP_SETTINGS).botTargetCartellas ?? 55) || 0
        )
      );
      if (
        isRoomLeader() &&
        remainingMs > 900 &&
        now - r.lastCrowdJoinAt >= 900 &&
        r.crowdTakenIds.size < targetBots &&
        getTotalRoomPlayers() < MAX_ROOM_PLAYERS
      ) {
        r.lastCrowdJoinAt = now;
        const elapsedSec = Math.max(0, INTERMISSION_SECONDS - remainingMs / 1000);
        const curveProgress = Math.min(1, elapsedSec / Math.max(1, INTERMISSION_SECONDS - 2));
        const expectedBots = Math.min(targetBots, Math.ceil(curveProgress * targetBots));
        const deficit = expectedBots - r.crowdTakenIds.size;
        const burst =
          deficit > 0 ? Math.min(targetBots - r.crowdTakenIds.size, Math.max(1, Math.min(4, deficit))) : 0;
        let added = false;
        for (let i = 0; i < burst; i++) {
          if (addAnonymousCrowdCard(i > 0)) {
            added = true;
          }
        }
        if (added) {
          writeSharedRoomSnapshot(true);
          roomTransport.send('CROWD_UPDATE', {
            roomNumber: r.roomNumber,
            crowdTakenIds: Array.from(r.crowdTakenIds),
            peerCards: Array.from(r.peerCards.entries()),
          });
          if (runtime.inRoom) {
            renderCartellaNumberGrid();
            renderPreviewPanel();
            renderRoomTopbar();
          } else {
            renderLobby();
          }
        }
      }

      if (remainingMs <= 0) {
        if (isRoomLeader()) {
          transitionToLiveGame(true);
        } else {
          updateTimersOnly();
        }
      } else {
        updateTimersOnly();
      }
    } else if (r.phase === 'LIVE') {
      ensureLocalFallbackDeck();
      const msLeft = Math.max(0, r.nextDrawAt - now);
      r.autoDrawSecondsLeft = (msLeft / 1000).toFixed(1);
      if (msLeft <= 0) {
        if (isRoomLeader()) {
          drawNextBall();
        } else {
          updateTimersOnly();
        }
      } else {
        updateTimersOnly();
      }
    }
  }, 500);
}

function updateTimersOnly() {
  const r = runtime.room;
  if (r.phase === 'INTERMISSION') {
    const formatted = formatTimer(r.intermissionRemaining);
    if (els.roomTimerDisplay) {
      els.roomTimerDisplay.textContent = formatted;
    }
  } else {
    if (els.roomTimerDisplay) {
      els.roomTimerDisplay.textContent = `${r.calledNumbers.length}/75`;
    }
    if (els.nextDrawCountdown) {
      els.nextDrawCountdown.textContent = `Next ball in ${r.autoDrawSecondsLeft}s`;
    }
  }
}

/* --------------------------------------------------------------------------
   Navigation & Modal Helpers
   -------------------------------------------------------------------------- */

function setGameScreen(screen) {
  const nextScreen = screen === 'room' ? 'room' : 'landing';
  const changed = runtime.gameScreen !== nextScreen;
  runtime.gameScreen = nextScreen;
  runtime.inRoom = runtime.gameScreen === 'room';
  if (!runtime.inRoom) {
    cancelSpeechCallout();
    hideWinnerToastOverlay();
  }
  if (changed && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function isAdminAccessAllowed() {
  if (!runtime.admin.authorized) return false;
  const tgId = getCurrentTelegramUserId() || runtime.admin.telegramUserId;
  if (!tgId) return false;
  if (CLIENT_ADMIN_TELEGRAM_IDS.length > 0 && !CLIENT_ADMIN_TELEGRAM_IDS.includes(tgId)) {
    return false;
  }
  return true;
}

function clearAdminPanelContent() {
  if (els.adminSummaryGrid) els.adminSummaryGrid.innerHTML = '';
  if (els.adminFraudAlertsList) els.adminFraudAlertsList.innerHTML = '';
  if (els.adminFraudAlertsCard) els.adminFraudAlertsCard.classList.add('hidden');
  if (els.adminPendingDepositsList) els.adminPendingDepositsList.innerHTML = '';
  if (els.adminPendingWithdrawalsList) els.adminPendingWithdrawalsList.innerHTML = '';
  if (els.adminPendingList) els.adminPendingList.innerHTML = '';
  if (els.adminPromoList) els.adminPromoList.innerHTML = '';
  if (els.adminPlayersList) els.adminPlayersList.innerHTML = '';
  if (els.adminStatsGrid) els.adminStatsGrid.innerHTML = '';
  if (els.adminRecentWinnersList) els.adminRecentWinnersList.innerHTML = '';
  if (els.adminHistoryList) els.adminHistoryList.innerHTML = '';
}

function syncAdminAccessUI() {
  const allowed = isAdminAccessAllowed();
  if (els.bottomNav) {
    els.bottomNav.classList.toggle('has-admin-tab', allowed);
  }
  if (els.adminNavTabBtn) {
    els.adminNavTabBtn.classList.toggle('hidden', !allowed);
    els.adminNavTabBtn.hidden = !allowed;
    els.adminNavTabBtn.setAttribute('aria-hidden', String(!allowed));
  }
  if (els.tabPanels.admin) {
    if (!allowed) {
      els.tabPanels.admin.classList.add('hidden');
      els.tabPanels.admin.classList.remove('active');
      els.tabPanels.admin.hidden = true;
      els.tabPanels.admin.setAttribute('aria-hidden', 'true');
      clearAdminPanelContent();
    } else {
      els.tabPanels.admin.classList.remove('hidden');
      els.tabPanels.admin.setAttribute('aria-hidden', String(runtime.activeTab !== 'admin'));
    }
  }
  if (!allowed && runtime.activeTab === 'admin') {
    switchTab('game');
  }
}

function switchTab(tabName) {
  const normalizedTab = Object.prototype.hasOwnProperty.call(els.tabPanels, tabName)
    ? tabName
    : 'game';
  if (normalizedTab === 'admin' && !isAdminAccessAllowed()) {
    syncAdminAccessUI();
    if (runtime.activeTab === 'admin') {
      switchTab('game');
    }
    return;
  }

  const changed = runtime.activeTab !== normalizedTab;
  runtime.activeTab = normalizedTab;
  if (normalizedTab !== 'game') {
    cancelSpeechCallout();
  }

  els.navItems.forEach((btn) => {
    const isAdminItem = btn.dataset.tab === 'admin';
    if (isAdminItem && !isAdminAccessAllowed()) {
      btn.classList.remove('active');
      btn.removeAttribute('aria-current');
      return;
    }
    const isActive = btn.dataset.tab === normalizedTab;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  Object.entries(els.tabPanels).forEach(([key, panel]) => {
    if (!panel) return;
    if (key === 'admin' && !isAdminAccessAllowed()) {
      panel.hidden = true;
      panel.classList.add('hidden');
      panel.classList.remove('active');
      panel.setAttribute('aria-hidden', 'true');
      return;
    }
    const active = key === normalizedTab;
    panel.hidden = !active;
    panel.classList.toggle('active', active);
    if (key === 'admin') {
      panel.classList.remove('hidden');
      panel.setAttribute('aria-hidden', String(!active));
    }
  });

  if (changed && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  if (normalizedTab === 'scores') renderScoresTab();
  if (normalizedTab === 'history') renderHistoryTab();
  if (normalizedTab === 'wallet') {
    renderWalletTab();
    syncPlayerWalletRequests();
  }
  if (normalizedTab === 'profile') renderProfileTab();
  if (normalizedTab === 'admin') {
    renderAdminTab();
    if (!runtime.admin.store) {
      fetchAdminOverview();
    }
  }
}

function updateConnectionStatusUI() {
  const status = roomTransport.getStatus();
  const isOnline = status === 'connected';

  if (els.roomConnectionPill) {
    els.roomConnectionPill.textContent = isOnline ? 'ONLINE LIVE' : 'LOCAL MODE';
    els.roomConnectionPill.classList.toggle('is-online', isOnline);
    els.roomConnectionPill.classList.toggle('is-local', !isOnline);
  }
}

function renderMuteToggleUI() {
  const isMuted = !state.profile.soundEnabled;
  if (els.headerMuteBtn) {
    els.headerMuteBtn.classList.toggle('is-muted', isMuted);
    els.headerMuteBtn.setAttribute('aria-pressed', String(isMuted));
    els.headerMuteBtn.title = isMuted ? 'Sound Muted' : 'Sound On';
  }
  if (els.headerMuteIcon) {
    els.headerMuteIcon.textContent = isMuted ? '🔇' : '🔊';
  }
  if (els.headerMuteLabel) {
    els.headerMuteLabel.textContent = isMuted ? t('header.soundOff') : t('header.soundOn');
  }
}

function dismissInitialSkeleton() {
  runtime.initialSyncSettled = true;
  if (els.appLoadingSkeleton) {
    els.appLoadingSkeleton.classList.add('hidden');
  }
}

function renderSettingsModal() {
  els.settingsVoiceToggle.classList.toggle('active', state.profile.voiceEnabled);
  els.settingsVoiceToggle.setAttribute('aria-pressed', String(state.profile.voiceEnabled));
  els.settingsVoiceToggle.textContent = state.profile.voiceEnabled ? 'On' : 'Off';

  els.settingsSoundToggle.classList.toggle('active', state.profile.soundEnabled);
  els.settingsSoundToggle.setAttribute('aria-pressed', String(state.profile.soundEnabled));
  els.settingsSoundToggle.textContent = state.profile.soundEnabled ? 'On' : 'Off';

  els.settingsAutoDaubToggle.classList.toggle('active', state.profile.autoDaubDefault);
  els.settingsAutoDaubToggle.setAttribute('aria-pressed', String(state.profile.autoDaubDefault));
  els.settingsAutoDaubToggle.textContent = state.profile.autoDaubDefault ? 'On' : 'Off';

  renderMuteToggleUI();
  updateConnectionStatusUI();
}

function openSettingsModal() {
  renderSettingsModal();
  updatePWAInstallUI();
  els.settingsModal.classList.remove('hidden');
  els.closeSettingsBtn.focus();
}

function closeSettingsModal() {
  els.settingsModal.classList.add('hidden');
}

function openIosInstallModal() {
  els.iosInstallModal.classList.remove('hidden');
  els.closeIosInstallBtn.focus();
}

function closeIosInstallModal() {
  els.iosInstallModal.classList.add('hidden');
}

function openRulesModal() {
  els.rulesModal.classList.remove('hidden');
  els.closeRulesBtn.focus();
}

function closeRulesModal() {
  els.rulesModal.classList.add('hidden');
}

function openPatternsModal() {
  if (!els.patternsModal) return;
  els.patternsModal.classList.remove('hidden');
  if (els.closePatternsModalBtn) {
    els.closePatternsModalBtn.focus();
  }
}

function closePatternsModal() {
  if (!els.patternsModal) return;
  els.patternsModal.classList.add('hidden');
}

function showWinnerToastOverlay({ winnerName, isUserWinner, cartellaId, winningLine, pot }) {
  if (!els.winnerToastOverlay) return;
  if (runtime.winnerToastTimer) {
    clearTimeout(runtime.winnerToastTimer);
    runtime.winnerToastTimer = null;
  }
  if (els.winnerKicker) {
    els.winnerKicker.textContent = isUserWinner ? 'YOU WON THE ROUND' : 'BINGO VERIFIED';
  }
  if (els.winnerModalTitle) {
    els.winnerModalTitle.textContent = isUserWinner
      ? `${state.profile.name} Won!`
      : `${winnerName} Won!`;
  }
  const patternDisplay = winningLine
    ? winningLine.label || winningLine.patternName
    : 'Single Line';
  if (els.winnerSubtitle) {
    els.winnerSubtitle.textContent = `Cartella #${cartellaId} · ${patternDisplay}`;
  }
  if (els.winnerPrizeValue) {
    els.winnerPrizeValue.textContent = `+${formatDerash(pot)}`;
  }

  els.winnerToastOverlay.classList.remove('hidden');
  runtime.winnerToastTimer = setTimeout(() => {
    hideWinnerToastOverlay();
  }, 4800);
}

function hideWinnerToastOverlay() {
  if (runtime.winnerToastTimer) {
    clearTimeout(runtime.winnerToastTimer);
    runtime.winnerToastTimer = null;
  }
  if (els.winnerToastOverlay) {
    els.winnerToastOverlay.classList.add('hidden');
  }
}

/* --------------------------------------------------------------------------
   Render Functions
   -------------------------------------------------------------------------- */

const I18N = {
  en: {
    'header.install': 'Install',
    'header.settings': 'Settings',
    'header.rules': 'Rules',
    'common.close': 'Close',
    'lobby.welcome': 'Welcome to',
    'lobby.chooseStake': 'CHOOSE YOUR STAKE',
    'lobby.credits': 'Credits',
    'lobby.play': 'PLAY',
    'lobby.walletBalance': 'WALLET BALANCE',
    'room.back': '← Back',
    'room.patterns': 'Patterns',
    'room.refresh': '↻ Refresh',
    'room.players': 'PLAYERS',
    'room.derash': 'DERASH',
    'room.wallet': 'WALLET',
    'room.stake': 'STAKE',
    'room.timer': 'TIMER',
    'nav.game': 'GAME',
    'nav.scores': 'SCORES',
    'nav.history': 'HISTORY',
    'nav.wallet': 'WALLET',
    'nav.profile': 'PROFILE',
    'nav.admin': 'ADMIN',
    'wallet.title': 'Wallet',
    'wallet.desc': 'Deposit or withdraw ETB using Telebirr, CBE, CBE Birr, or Awash Bank.',
    'wallet.playBalance': 'Play Balance',
    'wallet.playSub': 'For playing games & bonuses',
    'wallet.winBalance': 'Win Balance',
    'wallet.winSub': 'Withdrawable winnings',
    'wallet.depositShort': '+ Deposit',
    'wallet.withdraw': 'Withdraw',
    'wallet.transferTitle': 'Deposit & Withdraw',
    'wallet.transferSub': 'Choose your transaction type and payment provider.',
    'wallet.paymentMethod': 'Payment Method',
    'wallet.deposit': 'Deposit',
    'wallet.makeDepositCta': 'Make a Deposit',
    'wallet.firstDepositLockTitle': 'First Approved Deposit Required',
    'wallet.firstDepositWithdrawNotice':
      'Complete your first deposit and have it approved by Admin before requesting a withdrawal.',
    'wallet.pendingRequests': 'Pending & Recent Requests',
    'wallet.recentTx': 'Recent Transactions',
    'promo.title': 'Promo Code',
    'promo.desc': 'Enter an official FOXBINGO promo code to claim bonus credits.',
    'promo.redeem': 'Redeem',
    'profile.title': 'Player Profile',
    'profile.desc': 'Customize your table identity, language, and invite rewards.',
    'profile.displayName': 'Display Name',
    'profile.language': 'Language',
    'profile.avatarBadge': 'Avatar Badge',
    'profile.avatarColor': 'Avatar Color',
    'profile.save': 'Save Profile',
    'profile.careerStats': 'Personal Career Stats',
    'profile.uniqueInvite': 'Unique Invitation Link',
    'profile.copy': 'COPY',
    'profile.totalFriendsInvited': 'Total Friends Invited:',
    'profile.gamesPlayed': 'Games Played',
    'profile.bingoWins': 'Bingo Wins',
    'profile.registered': 'Registered:',
    'profile.phoneShared': 'Phone shared',
    'profile.phoneNotShared': 'Phone not shared',
    'profile.tierStandard': 'Standard',
    'profile.tierVip': 'VIP',
    'profile.tierAdmin': 'Admin',
    'referral.title': 'Invite & Earn',
    'referral.desc': 'Share your personal FOXBINGO bot link with friends to grow your network.',
    'referral.copy': 'Copy Link',
    'referral.share': 'Share in Telegram',
    'referral.countSuffix': 'Referrals',
    'referral.earnedSuffix': 'ETB Earned',
    'rules.title': 'FOXBINGO Rules & Support',
    'rules.step1Title': 'Room Cycle (45s & 3.5s)',
    'rules.step1Desc':
      'Pick a stake (10 Credits) in the lobby and tap PLAY. Lock any Cartella from 1–300 during the shared 45-second intermission. At 00:00, the automated caller draws balls from 1–75 every 3.5 seconds across B (1–15), I (16–30), N (31–45 + ★), G (46–60), and O (61–75).',
    'rules.step2Title': 'Official Winning Patterns (★ FREE)',
    'rules.step2Desc':
      'Complete any of these 5 patterns on called numbers — the center star (★) counts as FREE automatically:',
    'rules.step3Title': 'Fair Play & Derash Prize Pool',
    'rules.step3Desc':
      'Up to 300 players can compete per round. The dynamic DERASH prize pool equals 80% of all placed stakes (20% house fee), with a guaranteed winner every round.',
    'rules.step4Title': 'Marking & BINGO Claim',
    'rules.step4Desc':
      'Tap called numbers manually or toggle Auto-Mark On to daub automatically and submit a verified BINGO claim the instant a winning pattern completes.',
    'rules.step5Title': 'Help & Support',
    'rules.step5Desc':
      'Need help with deposits, withdrawals, promo codes, or account sync? Reach our official Telegram support desk anytime.',
    'rules.supportCta': 'Contact FOXBINGO Support →',
    'header.soundOn': 'Sound',
    'header.soundOff': 'Muted',
    'common.loadingSync': 'Syncing wallet & live room...',
    'common.responsibleGamingNotice':
      '🔞 18+ Only · Play Responsibly. Set personal limits and enjoy FOXBINGO responsibly.',
    'room.myLockedTitle': 'My Locked Cartellas',
    'room.oneTapHint': 'Tap a number to lock · Tap yours to unlock',
    'room.masterBoard': 'Called 1–75',
    'room.recentBalls': 'Recent',
    'rules.step6Title': 'FOXBINGO Agent Program',
    'rules.step6Desc':
      'Become an authorized local Agent to onboard players with your referral link, assist community deposits/withdrawals, and earn commission rewards. Contact Support to apply.',
    'rules.step7Title': '18+ Only & Responsible Gaming',
    'rules.step7Desc':
      'FOXBINGO is strictly for adults aged 18+. Play responsibly within your personal budget, take regular breaks, and never chase losses.',
  },
  om: {
    'header.install': 'Fe’i',
    'header.settings': 'Qindaa’ina',
    'header.rules': 'Seera',
    'common.close': 'Cufi',
    'lobby.welcome': 'Baga nagaan dhuftan gara',
    'lobby.chooseStake': 'HAMMA QABXII FILADHU',
    'lobby.credits': 'Qabxii',
    'lobby.play': 'TAPHADHU',
    'lobby.walletBalance': 'BAALANSII WAAQEE',
    'room.back': '← Duuba',
    'room.patterns': 'Akkaataa',
    'room.refresh': '↻ Haaromsi',
    'room.players': 'TAPHATTOOTA',
    'room.derash': 'BADHAASA',
    'room.wallet': 'WAAQEE',
    'room.stake': 'QABXII',
    'room.timer': 'SA’AATII',
    'nav.game': 'TAPHA',
    'nav.scores': 'QABXII',
    'nav.history': 'SEENAA',
    'nav.wallet': 'WAAQEE',
    'nav.profile': 'PROOFAALII',
    'nav.admin': 'ADMIN',
    'wallet.title': 'Waaqee (Wallet)',
    'wallet.desc': 'Telebirr, CBE, CBE Birr ykn Awash Bank fayyadamuun qarshii galchi ykn baasi.',
    'wallet.playBalance': 'Baalansii Taphaa',
    'wallet.playSub': 'Taphaa fi boonasii qofaaf',
    'wallet.winBalance': 'Baalansii Injifannoo',
    'wallet.winSub': 'Badhaasa baafachuu danda’amu',
    'wallet.depositShort': '+ Galchi',
    'wallet.withdraw': 'Baasi',
    'wallet.transferTitle': 'Galchuu & Baasuu',
    'wallet.transferSub': 'Gosa tajaajilaa fi karaa kaffaltii filadhu.',
    'wallet.paymentMethod': 'Karaa Kaffaltii',
    'wallet.deposit': 'Galchi',
    'wallet.makeDepositCta': 'Qarshii Galchi',
    'wallet.firstDepositLockTitle': 'Galmeen Qarshii Jalqabaa Mirkaa’uu Qaba',
    'wallet.firstDepositWithdrawNotice':
      'Baasuu gaafachuun dura qarshii jalqabaa galchii Adminiin akka mirkanaa’u godhi.',
    'wallet.pendingRequests': 'Gaaffiiwwan Eegamaa Jiran',
    'wallet.recentTx': 'Sochiiwwan Dhihoo',
    'promo.title': 'Koodii Piroomoo',
    'promo.desc': 'Koodii piroomoo FOXBINGO galchuun badhaasa qabxii argadhu.',
    'promo.redeem': 'Fudhadhu',
    'profile.title': 'Proofaalii Taphataa',
    'profile.desc': 'Maqaa taphaa, afaan, fi liinkii afeerraa kee qindeessi.',
    'profile.displayName': 'Maqaa Mul’atu',
    'profile.language': 'Afaan',
    'profile.avatarBadge': 'Mallattoo',
    'profile.avatarColor': 'Halluu',
    'profile.save': 'Proofaalii Olkaa’i',
    'profile.careerStats': 'Seenaa Taphaa Kee',
    'profile.uniqueInvite': 'Liinkii Afeerraa Addaa',
    'profile.copy': 'KOPPII',
    'profile.totalFriendsInvited': 'Waliigala Hiriyoota Afeeraman:',
    'profile.gamesPlayed': 'Taphoota Taphataman',
    'profile.bingoWins': 'Mo’attoota Bingo',
    'profile.registered': 'Galmaa’e:',
    'profile.phoneShared': 'Lakkoofsi bilbilaa qoodameera',
    'profile.phoneNotShared': 'Lakkoofsi bilbilaa hin qoodamne',
    'profile.tierStandard': 'Waliigalaa',
    'profile.tierVip': 'VIP',
    'profile.tierAdmin': 'Admin',
    'referral.title': 'Afeerii Badhaafami',
    'referral.desc': 'Liinkii bot FOXBINGO keetii hiriyoota keetiif qoodi.',
    'referral.copy': 'Liinkii Koppii Godhi',
    'referral.share': 'Telegram irratti Qoodi',
    'referral.countSuffix': 'Afeerraa',
    'referral.earnedSuffix': 'ETB Argatte',
    'rules.title': 'Seera FOXBINGO fi Deeggarsa',
    'rules.step1Title': 'Marsaa Kutaa (45s & 3.5s)',
    'rules.step1Desc':
      'Qabxii (10 Credits) filadhuutii TAPHADHU tuqi. Yeroo boqonnaa sekondii 45 keessatti Kaarteellaa 1–300 filadhuu cufi. Sa’aatiin yoo xumuramu, lakkoofsota 1–75 sekondii 3.5 keessatti ni waamamu.',
    'rules.step2Title': 'Akkaataawwan Injifannoo (★ FREE)',
    'rules.step2Desc':
      'Lakkoofsota waamaman irratti akaakuu 5 keessaa tokko guuti — urjiin gidduu (★) bilisaan lakkaa’ama:',
    'rules.step3Title': 'Tapha Haqaa fi Badhaasa Derash',
    'rules.step3Desc':
      'Marsaa tokko irratti hanga taphattoota 300 ni hirmaatu. Badhaasni DERASH %80 qabxii walitti qabameeti.',
    'rules.step4Title': 'Mallatteessuu fi BINGO Gaafachuu',
    'rules.step4Desc':
      'Lakkoofsota waamaman harkaan tuqi ykn Auto-Mark banaa godhi; sararri yoo guutamu BINGO tuqi.',
    'rules.step5Title': 'Gargaarsa & Deeggarsa',
    'rules.step5Desc':
      'Galchuu, baasuu, ykn koodii piroomoo irratti gargaarsa barbaaddaa? Deeggarsa Telegram keenya qunnami.',
    'rules.supportCta': 'Deeggarsa FOXBINGO Qunnami →',
    'header.soundOn': 'Sagalee',
    'header.soundOff': 'Callisa',
    'common.loadingSync': 'Waaqee fi kutaa taphaa walqabsiisaa jira...',
    'common.responsibleGamingNotice':
      '🔞 Umurii 18+ Qofaaf · Itti Gaafatamummaan Taphadhu. Daangaa dhuunfaa kee eegi.',
    'room.myLockedTitle': 'Kaarteellaawwan Koo Cufaman',
    'room.oneTapHint': 'Cufuuf lakkoofsa tuqi · Banuuf kan kee irra deebi’ii tuqi',
    'room.masterBoard': 'Waamame 1–75',
    'room.recentBalls': 'Dhihoo',
    'rules.step6Title': 'Sagantaa Eejantii FOXBINGO',
    'rules.step6Desc':
      'Liinkii afeerraa keetiin taphattoota haaraa galmeessuu fi qarshii gargaaruun komishinii argadhu. Galmaa’uuf deeggarsa qunnami.',
    'rules.step7Title': 'Umurii 18+ Qofa & Tapha Itti Gaafatamummaa',
    'rules.step7Desc':
      'FOXBINGO namoota umurii 18+ qofaaf kan qophaa’edha. Baajata kee keessatti itti gaafatamummaan taphadhu.',
  },
  am: {
    'header.install': 'ጫን',
    'header.settings': 'ቅንብሮች',
    'header.rules': 'ደንቦች',
    'common.close': 'ዝጋ',
    'lobby.welcome': 'እንኳን በደህና መጡ ወደ',
    'lobby.chooseStake': 'መደብዎን ይምረጡ',
    'lobby.credits': 'ክሬዲት',
    'lobby.play': 'ተጫወት',
    'lobby.walletBalance': 'የኪስ ቦርሳ ቀሪ ሂሳብ',
    'room.back': '← ተመለስ',
    'room.patterns': 'ቅርጾች',
    'room.refresh': '↻ አድስ',
    'room.players': 'ተጫዋቾች',
    'room.derash': 'ደራሽ',
    'room.wallet': 'ቦርሳ',
    'room.stake': 'መደብ',
    'room.timer': 'ሰዓት',
    'nav.game': 'ጨዋታ',
    'nav.scores': 'ውጤቶች',
    'nav.history': 'ታሪክ',
    'nav.wallet': 'ቦርሳ',
    'nav.profile': 'መገለጫ',
    'nav.admin': 'አስተዳዳሪ',
    'wallet.title': 'የኪስ ቦርሳ',
    'wallet.desc': 'በቴሌብር፣ CBE፣ CBE ብር ወይም አዋሽ ባንክ ብር ያስገቡ ወይም ያውጡ።',
    'wallet.playBalance': 'የመጫወቻ ቀሪ ሂሳብ',
    'wallet.playSub': 'ለጨዋታ እና ለቦነስ',
    'wallet.winBalance': 'የማሸነፊያ ቀሪ ሂሳብ',
    'wallet.winSub': 'ማውጣት የሚቻል ሽልማት',
    'wallet.depositShort': '+ አስገባ',
    'wallet.withdraw': 'አውጣ',
    'wallet.transferTitle': 'ገንዘብ ማስገባት እና ማውጣት',
    'wallet.transferSub': 'የግብይት አይነት እና የክፍያ ዘዴ ይምረጡ።',
    'wallet.paymentMethod': 'የክፍያ ዘዴ',
    'wallet.deposit': 'አስገባ',
    'wallet.makeDepositCta': 'ገንዘብ አስገባ',
    'wallet.firstDepositLockTitle': 'የመጀመሪያ ተቀማጭ ገንዘብ መጽደቅ አለበት',
    'wallet.firstDepositWithdrawNotice':
      'ገንዘብ ከማውጣትዎ በፊት የመጀመሪያ ተቀማጭ ገንዘብዎን ያስገቡ እና በአስተዳዳሪ ይጽደቅ።',
    'wallet.pendingRequests': 'በመጠባበቅ ላይ ያሉ ጥያቄዎች',
    'wallet.recentTx': 'የቅርብ ጊዜ ግብይቶች',
    'promo.title': 'ፕሮሞ ኮድ',
    'promo.desc': 'ተጨማሪ ቦነስ ክሬዲት ለማግኘት የFOXBINGO ፕሮሞ ኮድ ያስገቡ።',
    'promo.redeem': 'ተጠቀም',
    'profile.title': 'የተጫዋች መገለጫ',
    'profile.desc': 'ስምዎን፣ ቋንቋዎን እና የግብዣ ማስፈንጠሪያዎን ያስተካክሉ።',
    'profile.displayName': 'የመጫወቻ ስም',
    'profile.language': 'ቋንቋ',
    'profile.avatarBadge': 'ምልክት',
    'profile.avatarColor': 'ቀለም',
    'profile.save': 'መገለጫ አስቀምጥ',
    'profile.careerStats': 'የጨዋታ ስታቲስቲክስ',
    'profile.uniqueInvite': 'ልዩ የግብዣ ማስፈንጠሪያ',
    'profile.copy': 'ቅዳ',
    'profile.totalFriendsInvited': 'በጠቅላላ የተጋበዙ ጓደኞች:',
    'profile.gamesPlayed': 'የተጫወቷቸው ጨዋታዎች',
    'profile.bingoWins': 'የቢንጎ አሸናፊነቶች',
    'profile.registered': 'የተመዘገበበት ቀን:',
    'profile.phoneShared': 'ስልክ ቁጥር ተጋርቷል',
    'profile.phoneNotShared': 'ስልክ ቁጥር አልተጋራም',
    'profile.tierStandard': 'መደበኛ',
    'profile.tierVip': 'ቪአይፒ',
    'profile.tierAdmin': 'አስተዳዳሪ',
    'referral.title': 'ይጋብዙ እና ያግኙ',
    'referral.desc': 'የግልዎን የFOXBINGO ቦት ማስፈንጠሪያ ለጓደኞችዎ ያጋሩ።',
    'referral.copy': 'ማስፈንጠሪያ ቅዳ',
    'referral.share': 'በቴሌግራም አጋራ',
    'referral.countSuffix': 'ግብዣዎች',
    'referral.earnedSuffix': 'ብር አግኝተዋል',
    'rules.title': 'የFOXBINGO ደንቦች እና ድጋፍ',
    'rules.step1Title': 'የጨዋታ ዑደት (45ሰ እና 3.5ሰ)',
    'rules.step1Desc':
      'መደብዎን (10 ክሬዲት) ይምረጡ እና ተጫወት ይንኩ። በ45 ሰከንድ እረፍት ውስጥ ከ1–300 ካርቴላ ይምረጡ። በ00:00 ቁጥሮች ከ1–75 በየ3.5 ሰከንዱ ይጠራሉ።',
    'rules.step2Title': 'የማሸነፊያ ቅርጾች (★ FREE)',
    'rules.step2Desc':
      'ከ5ቱ የማሸነፊያ ቅርጾች አንዱን ይሙሉ — መሃል ያለው ኮከብ (★) በነጻ ይቆጠራል:',
    'rules.step3Title': 'ፍትሃዊ ጨዋታ እና የደራሽ ሽልማት',
    'rules.step3Desc':
      'በአንድ ዙር እስከ 300 ተጫዋቾች ይወዳደራሉ። የደራሽ ሽልማቱ ከጠቅላላ መደቡ 80% ነው።',
    'rules.step4Title': 'ምልክት ማድረግ እና BINGO ማለት',
    'rules.step4Desc':
      'የተጠሩ ቁጥሮችን በእጅ ይንኩ ወይም Auto-Mark ያብሩ፤ ቅርጹ ሲሞላ BINGO ይንኩ።',
    'rules.step5Title': 'እርዳታ እና ድጋፍ',
    'rules.step5Desc':
      'በገንዘብ ማስገባት፣ ማውጣት ወይም ፕሮሞ ኮድ እርዳታ ይፈልጋሉ? የቴሌግራም ድጋፍ ቡድናችንን ያግኙ።',
    'rules.supportCta': 'የFOXBINGO ድጋፍን ያግኙ →',
    'header.soundOn': 'ድምጽ',
    'header.soundOff': 'ድምጽ ዝግ',
    'common.loadingSync': 'ቦርሳ እና የጨዋታ ክፍል በማመሳሰል ላይ...',
    'common.responsibleGamingNotice':
      '🔞 ለ18+ ዓመት እና በላይ ብቻ · በኃላፊነት ይጫወቱ። የግል በጀትዎን ይጠብቁ።',
    'room.myLockedTitle': 'የተቆለፉ ካርቴላዎቼ',
    'room.oneTapHint': 'ለመቆለፍ ቁጥር ይንኩ · ለመክፈት የእርስዎን ይንኩ',
    'room.masterBoard': 'የተጠሩ 1–75',
    'room.recentBalls': 'የቅርብ 5',
    'rules.step6Title': 'የFOXBINGO ወኪል (Agent) ፕሮግራም',
    'rules.step6Desc':
      'በግብዣ ማስፈንጠሪያዎ ተጫዋቾችን በመመዝገብ እና የክፍያ አገልግሎት በመስጠት ኮሚሽን ያግኙ። ለመመዝገብ ድጋፍን ያግኙ።',
    'rules.step7Title': 'ለ18+ ብቻ እና በኃላፊነት መጫወት',
    'rules.step7Desc':
      'FOXBINGO ለ18 ዓመት እና ከዚያ በላይ ለሆኑ አዋቂዎች ብቻ የተዘጋጀ ነው። ከአቅምዎ በላይ አይወዳደሩ።',
  },
};

function getActiveLanguage() {
  return normalizeLanguageCode(state?.profile?.lang || '') || 'en';
}

function t(key) {
  const lang = getActiveLanguage();
  return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
}

function applyTranslations() {
  const lang = getActiveLanguage();
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      const translated = t(key);
      if (translated) {
        el.textContent = translated;
      }
    });
  }
  if (Array.isArray(els.languageSwitcherBtns)) {
    els.languageSwitcherBtns.forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  if (els.playCtaBtn) {
    els.playCtaBtn.textContent = `▶ ${t('lobby.play')} ${state.selectedStake}`;
  }
  renderMuteToggleUI();
}

function getSupportUrl() {
  const settingsSupport = runtime.appSettings?.supportUsername;
  if (typeof settingsSupport === 'string' && settingsSupport.trim()) {
    const clean = settingsSupport.trim().replace(/^@+/, '');
    if (clean.length >= 3) return `https://t.me/${clean}`;
  }
  if (runtime.supportUrl) return runtime.supportUrl;
  const botUser = (runtime.botUsername || 'FOXBINGO_bot').replace(/^@+/, '');
  return `https://t.me/${botUser}`;
}

function updateSupportLinkUI() {
  if (els.rulesSupportLink) {
    els.rulesSupportLink.href = getSupportUrl();
  }
}

function getReferralLink() {
  const botUser = (runtime.botUsername || 'FOXBINGO_bot').replace(/^@+/, '');
  const refId = getCurrentTelegramUserId() || state.profile.playerId || PEER_ID;
  return `https://t.me/${botUser}?start=${encodeURIComponent(refId)}`;
}

function getFormattedShareMessage() {
  const desc = (
    runtime.appSettings?.shareDescription || DEFAULT_SHARE_DESCRIPTION
  ).trim();
  return `${desc}\n\n${getReferralLink()}`;
}

function renderAll() {
  syncAdminAccessUI();
  applyTranslations();
  updateSupportLinkUI();
  renderLobby();
  renderRoomView();
  renderSettingsModal();
  if (runtime.activeTab === 'scores') renderScoresTab();
  if (runtime.activeTab === 'history') renderHistoryTab();
  if (runtime.activeTab === 'wallet') renderWalletTab();
  if (runtime.activeTab === 'profile') renderProfileTab();
  if (runtime.activeTab === 'admin' && isAdminAccessAllowed()) renderAdminTab();
}

function renderLobby() {
  if (els.lobbyView) {
    els.lobbyView.classList.toggle('hidden', runtime.inRoom);
  }
  if (els.roomView) {
    els.roomView.classList.toggle('hidden', !runtime.inRoom);
  }

  els.stakeChips.forEach((chip) => {
    const val = Number(chip.dataset.stake);
    const active = val === state.selectedStake;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-checked', String(active));
  });

  if (els.playCtaBtn) {
    els.playCtaBtn.textContent = `▶ ${t('lobby.play')} ${state.selectedStake}`;
  }
  if (els.lobbyWalletBalance) {
    els.lobbyWalletBalance.textContent = String(getTotalPlayableBalance());
  }
}

const LIVE_ELIGIBLE_PATTERNS_TEXT =
  'PATTERNS: ANY LINE • 2 LINES • 4 CORNERS • X • FULL HOUSE';

const PATTERN_SHAPE_LEGEND_ITEMS = [
  {
    name: 'Single Line',
    hits: [5, 6, 7, 8, 9, 12],
  },
  {
    name: 'Two Lines',
    hits: [5, 6, 7, 8, 9, 3, 13, 18, 23, 12],
  },
  {
    name: 'Four Corners',
    hits: [0, 4, 12, 20, 24],
  },
  {
    name: 'X-Pattern',
    hits: [0, 4, 6, 8, 12, 16, 18, 20, 24],
  },
  {
    name: 'Full House',
    hits: Array.from({ length: 25 }, (_, i) => i),
  },
];

function renderPatternShapeCards(container) {
  if (!container) return;
  container.innerHTML = '';
  PATTERN_SHAPE_LEGEND_ITEMS.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'pattern-shape-card';

    const title = document.createElement('div');
    title.className = 'pattern-shape-title';
    title.textContent = item.name;
    card.appendChild(title);

    const gridEl = document.createElement('div');
    gridEl.className = 'pattern-shape-grid';
    gridEl.setAttribute('aria-hidden', 'true');
    const hitSet = new Set(item.hits);

    for (let idx = 0; idx < 25; idx++) {
      const cell = document.createElement('span');
      const isFree = idx === FREE_CELL_INDEX;
      const isHit = hitSet.has(idx);
      cell.className = `pattern-shape-cell${isHit ? ' is-hit' : ''}${isFree ? ' is-free' : ''}`;
      if (isFree) cell.textContent = '★';
      gridEl.appendChild(cell);
    }

    card.appendChild(gridEl);
    container.appendChild(card);
  });
}

function renderRoomView() {
  if (!runtime.inRoom) return;

  renderRoomTopbar();

  const isIntermission = runtime.room.phase === 'INTERMISSION';

  els.intermissionArena.classList.toggle('hidden', !isIntermission);
  els.liveArena.classList.toggle('hidden', isIntermission);

  if (isIntermission) {
    renderLockedCartellasStrip();
    renderCartellaNumberGrid();
    renderPreviewPanel();
  } else {
    renderLiveArena();
  }
}

function renderRoomTopbar() {
  const r = runtime.room;
  const primaryCard = getPrimaryUserCartella();
  const activeStake = primaryCard ? primaryCard.stake : state.selectedStake;
  const totalPlayers = getTotalRoomPlayers();
  const derash = getDerashAmount(activeStake);

  els.roomPlayersStat.textContent = `${totalPlayers}/${MAX_ROOM_PLAYERS}`;
  els.roomDerashStat.textContent = formatDerash(derash);
  els.roomWalletBadge.textContent = String(getTotalPlayableBalance());
  els.roomStakeBadge.textContent = String(activeStake);

  const isLive = r.phase === 'LIVE';

  if (els.roomPhaseIndicator) {
    els.roomPhaseIndicator.classList.toggle('is-live', isLive);
    els.roomPhaseIndicator.classList.toggle('hidden', isLive);
  }
  if (els.roomStatStrip) {
    els.roomStatStrip.classList.toggle('is-live-mode', isLive);
  }
  if (els.roomPatternsBtn) {
    els.roomPatternsBtn.classList.toggle('hidden', !isLive);
  }
  if (els.roomPhaseLabel) {
    els.roomPhaseLabel.textContent = isLive ? 'LIVE' : 'TIMER';
  }
  if (els.roomTimerDisplay) {
    els.roomTimerDisplay.textContent = isLive
      ? `${r.calledNumbers.length}/75`
      : formatTimer(r.intermissionRemaining);
  }
}

function renderLockedCartellasStrip() {
  if (!els.myLockedCartellasStrip || !els.lockedStripChips) return;
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (els.lockedStripCount) {
    els.lockedStripCount.textContent = `${cards.length}/${MAX_CARTELLAS_PER_PLAYER}`;
  }
  if (cards.length === 0) {
    els.lockedStripChips.innerHTML =
      '<span class="locked-strip-empty">None locked yet — tap any open number below to lock immediately (max 3).</span>';
    return;
  }

  const isIntermission = r.phase === 'INTERMISSION' && !r.roundConcluded;
  els.lockedStripChips.innerHTML = cards
    .map((card) => {
      const pending = runtime.lockingCartellaIds.has(card.cartellaId);
      const isPreviewActive = r.previewCartellaId === card.cartellaId;
      return `
        <div class="locked-card-chip${isPreviewActive ? ' is-active' : ''}">
          <button
            type="button"
            class="locked-chip-label tabular"
            data-preview-card="${card.cartellaId}"
            aria-label="Preview locked Cartella ${card.cartellaId}"
          >#${card.cartellaId}</button>
          <button
            type="button"
            class="locked-chip-unlock"
            data-unlock-card="${card.cartellaId}"
            aria-label="Unlock Cartella ${card.cartellaId}"
            title="Unlock Cartella #${card.cartellaId}"
            ${pending || !isIntermission ? 'disabled' : ''}
          >&times;</button>
        </div>
      `;
    })
    .join('');
}

function renderCartellaNumberGrid() {
  const r = runtime.room;
  const query = runtime.searchQuery.trim();
  const fragment = document.createDocumentFragment();

  let matchCount = 0;
  for (let id = 1; id <= TOTAL_CARTELLAS; id++) {
    if (query && !String(id).includes(query)) continue;
    matchCount++;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cartella-num-btn';
    btn.dataset.cartellaId = String(id);
    btn.textContent = String(id);

    const isPlaced = hasUserLockedCartella(id);
    const isPending = runtime.lockingCartellaIds.has(id);
    const isTaken = !isPlaced && r.takenCartellas.has(id);
    const isPreviewing = r.previewCartellaId !== null && r.previewCartellaId === id;

    if (isPending) {
      btn.classList.add('is-pending');
      btn.disabled = true;
    }
    if (isPlaced) {
      btn.classList.add('is-placed');
      btn.setAttribute('aria-label', `Cartella ${id}, Locked by you. Tap to unlock.`);
    } else if (isTaken) {
      btn.classList.add('is-taken');
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-label', `Cartella ${id}, Locked by another player`);
    } else if (isPreviewing) {
      btn.classList.add('is-previewing');
      btn.setAttribute('aria-label', `Cartella ${id}, Previewing`);
    } else {
      btn.setAttribute('aria-label', `Cartella ${id}, Available. Tap to lock.`);
    }

    fragment.appendChild(btn);
  }

  els.cartellaNumberGrid.innerHTML = '';
  if (matchCount === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-inline';
    empty.textContent = 'No cartellas match that number (enter 1–300).';
    els.cartellaNumberGrid.appendChild(empty);
  } else {
    els.cartellaNumberGrid.appendChild(fragment);
  }
}

function renderBingoBoard(container, grid, options = {}) {
  const { interactive = false, markedSet = null, calledSet = null, winningCoords = null, disabled = false } = options;
  const winSet = new Set((winningCoords || []).map(([r, c]) => `${r}-${c}`));

  container.innerHTML = '';

  // Header B-I-N-G-O
  BINGO_LETTERS.forEach((letter, colIdx) => {
    const head = document.createElement('div');
    head.className = 'bingo-col-head';
    head.dataset.col = String(colIdx);
    head.textContent = letter;
    container.appendChild(head);
  });

  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const val = grid[row][col];
      const cellEl = document.createElement(interactive ? 'button' : 'div');
      if (interactive) cellEl.type = 'button';

      cellEl.className = 'bingo-cell';
      if (val === 'FREE') {
        cellEl.classList.add('is-free');
        if (interactive) cellEl.classList.add('is-marked');
        cellEl.textContent = '★';
        cellEl.setAttribute('aria-label', 'Free space');
      } else {
        cellEl.textContent = String(val);
        if (interactive) {
          cellEl.dataset.val = String(val);
          if (disabled) {
            cellEl.classList.add('is-disabled');
            cellEl.disabled = true;
          } else {
            if (calledSet && calledSet.has(val)) {
              cellEl.classList.add('is-called-hint');
            }
            if (markedSet && markedSet.has(val)) {
              cellEl.classList.add('is-marked');
            }
          }
        }
      }

      if (winSet.has(`${row}-${col}`)) {
        cellEl.classList.add('is-winning-cell');
      }

      container.appendChild(cellEl);
    }
  }
}

function renderPreviewPanel() {
  const r = runtime.room;
  const userCards = getUserLockedCartellas();
  const userCount = userCards.length;
  const maxReached = userCount >= MAX_CARTELLAS_PER_PLAYER;
  const fallbackId = userCards.length > 0 ? userCards[userCards.length - 1].cartellaId : null;
  const id = r.previewCartellaId || fallbackId;
  const totalPlayable = getTotalPlayableBalance();
  const canAfford = totalPlayable >= state.selectedStake;
  const usesWinFallback = state.playBalance < state.selectedStake && canAfford;

  if (!id || !Number.isInteger(id) || id < 1 || id > TOTAL_CARTELLAS) {
    els.previewCartellaId.textContent = '--';
    els.previewBingoGrid.innerHTML =
      '<div class="preview-empty-hint">Tap any number (1–300) to lock instantly (max 3), or Random to pick one.</div>';
    els.previewStatusText.textContent = `Locked ${userCount}/${MAX_CARTELLAS_PER_PLAYER} cartellas`;
    els.placeCartellaBtn.textContent = 'Select a Cartella';
    els.placeCartellaBtn.disabled = true;
    els.inlineTopUpBtn.classList.toggle('hidden', maxReached || canAfford);
    els.lockedRoundNotice.classList.toggle('hidden', userCount === 0);
    return;
  }

  const grid = getCartellaGrid(id);
  els.previewCartellaId.textContent = String(id);
  renderBingoBoard(els.previewBingoGrid, grid, { interactive: false });

  const isThisPlacedByYou = hasUserLockedCartella(id);
  const isTaken = !isThisPlacedByYou && r.takenCartellas.has(id);
  const isPending = runtime.lockingCartellaIds.has(id);

  if (isThisPlacedByYou) {
    els.previewStatusText.textContent = `Locked by you (${userCount}/${MAX_CARTELLAS_PER_PLAYER}) · Tap to unlock`;
    els.placeCartellaBtn.textContent = isPending ? 'Unlocking...' : `Unlock Cartella #${id}`;
    els.placeCartellaBtn.disabled = isPending;
  } else if (maxReached) {
    els.previewStatusText.textContent = `Max ${MAX_CARTELLAS_PER_PLAYER}/${MAX_CARTELLAS_PER_PLAYER} locked · Unlock one first`;
    els.placeCartellaBtn.textContent = `Max ${MAX_CARTELLAS_PER_PLAYER}/3 Locked`;
    els.placeCartellaBtn.disabled = true;
  } else if (isTaken) {
    els.previewStatusText.textContent = 'Taken · Locked by another player';
    els.placeCartellaBtn.textContent = 'Taken';
    els.placeCartellaBtn.disabled = true;
  } else {
    els.previewStatusText.textContent = usesWinFallback
      ? `Available · Uses Win Balance (${userCount}/${MAX_CARTELLAS_PER_PLAYER})`
      : `Available · Lock (${userCount}/${MAX_CARTELLAS_PER_PLAYER})`;
    els.placeCartellaBtn.textContent = isPending
      ? 'Locking...'
      : `Lock Cartella #${id} (${state.selectedStake})`;
    els.placeCartellaBtn.disabled = isPending;
  }

  els.inlineTopUpBtn.classList.toggle('hidden', isThisPlacedByYou || maxReached || canAfford);
  els.lockedRoundNotice.classList.toggle('hidden', userCount === 0);
  if (userCount > 0) {
    const idList = userCards.map((c) => `#${c.cartellaId}`).join(', ');
    els.lockedRoundNotice.textContent = `Locked ${userCount}/${MAX_CARTELLAS_PER_PLAYER} (${idList}) for this round. Waiting for timer to finish.`;
  }
}

function popLatestBallVisual() {
  els.latestBallVisual.classList.remove('pop');
  void els.latestBallVisual.offsetWidth;
  els.latestBallVisual.classList.add('pop');
}

function renderLiveCardTabs() {
  if (!els.liveCardTabs) return;
  // All owned cartellas render simultaneously on one screen without tab switching
  els.liveCardTabs.classList.add('hidden');
  els.liveCardTabs.innerHTML = '';
}

function renderLiveMasterBoard(calledNumbers, latestBall) {
  if (els.masterCalledCount) {
    els.masterCalledCount.textContent = `${calledNumbers.length}/75`;
  }
  if (!els.liveMasterBoard) return;
  const calledSet = new Set(calledNumbers);
  const frag = document.createDocumentFragment();

  BINGO_LETTERS.forEach((letter, colIdx) => {
    const colEl = document.createElement('div');
    colEl.className = 'master-col';

    const titleEl = document.createElement('div');
    titleEl.className = 'master-col-title';
    titleEl.dataset.col = String(colIdx);
    titleEl.textContent = letter;
    colEl.appendChild(titleEl);

    const startNum = colIdx * 15 + 1;
    const endNum = startNum + 14;
    for (let num = startNum; num <= endNum; num++) {
      const cell = document.createElement('div');
      cell.className = 'master-num';
      cell.textContent = String(num);
      if (calledSet.has(num)) {
        cell.classList.add('is-called');
      }
      if (latestBall === num) {
        cell.classList.add('is-latest');
      }
      colEl.appendChild(cell);
    }

    frag.appendChild(colEl);
  });

  els.liveMasterBoard.innerHTML = '';
  els.liveMasterBoard.appendChild(frag);
}

function renderRecentCalledBallsStrip(calledNumbers) {
  if (!els.recentCalledBallsStrip) return;
  const recentFive = Array.isArray(calledNumbers) ? calledNumbers.slice(-5).reverse() : [];
  if (recentFive.length === 0) {
    els.recentCalledBallsStrip.innerHTML = '<span class="empty-inline">--</span>';
    return;
  }

  els.recentCalledBallsStrip.innerHTML = recentFive
    .map((num, idx) => {
      const code = `${getBallLetter(num)}${num}`;
      return `<span class="called-ball-chip${idx === 0 ? ' is-latest' : ''}" title="${escapeHtml(formatBall(num))}">${escapeHtml(code)}</span>`;
    })
    .join('');
}

function renderLiveArena() {
  const r = runtime.room;
  const userCards = getUserLockedCartellas();
  const primaryCard = getPrimaryUserCartella();
  const called = r.calledNumbers;
  const calledSet = r.calledSet;

  const latest = called.length > 0 ? called[called.length - 1] : null;

  if (latest !== null) {
    els.latestBallLetter.textContent = getBallLetter(latest);
    els.latestBallNumber.textContent = String(latest);
    els.latestBallLabel.textContent = `Ball ${formatBall(latest)}`;
  } else {
    els.latestBallLetter.textContent = '--';
    els.latestBallNumber.textContent = '--';
    els.latestBallLabel.textContent = 'Waiting for first ball';
  }

  els.ballsDrawnCount.textContent = `${called.length} / 75 Drawn`;
  els.nextDrawCountdown.textContent = `Next ball in ${r.autoDrawSecondsLeft}s`;

  renderLiveMasterBoard(called, latest);
  renderRecentCalledBallsStrip(called);
  renderLiveCardTabs();

  const oneAwayCard =
    primaryCard && primaryCard.isOneAway
      ? primaryCard
      : userCards.find((c) => c.isOneAway) || null;
  if (els.oneAwayBanner) {
    els.oneAwayBanner.classList.toggle('hidden', !oneAwayCard || r.roundConcluded);
    if (oneAwayCard && els.oneAwayBannerText) {
      const needPart =
        typeof oneAwayCard.oneAwayMissingNum === 'number'
          ? ` · Need ${formatBall(oneAwayCard.oneAwayMissingNum)}`
          : '';
      els.oneAwayBannerText.textContent = `1 away from BINGO on Card #${oneAwayCard.cartellaId}${needPart}!`;
    }
  }

  const hasCard = userCards.length > 0;
  if (els.liveArena) {
    els.liveArena.classList.toggle('is-multi-cards', userCards.length >= 2);
  }
  if (els.activeCardHeader) {
    els.activeCardHeader.classList.toggle('hidden', !hasCard);
  }
  if (els.spectatorBanner) {
    els.spectatorBanner.classList.toggle('hidden', hasCard);
  }
  if (els.liveBingoGrid) {
    els.liveBingoGrid.classList.toggle('hidden', !hasCard);
  }
  if (els.liveClaimBar) {
    els.liveClaimBar.classList.toggle('hidden', !hasCard);
  }
  els.liveAutoDaubBtn.classList.toggle('hidden', !hasCard);
  els.claimBingoBtn.disabled = !hasCard || Boolean(runtime.claimingBingo) || r.roundConcluded;

  els.liveAutoDaubBtn.classList.toggle('active', r.autoDaub);
  els.liveAutoDaubBtn.setAttribute('aria-pressed', String(r.autoDaub));
  els.liveAutoDaubBtn.textContent = `Auto-Mark: ${r.autoDaub ? 'On' : 'Off'}`;

  if (hasCard) {
    els.liveCartellaId.textContent =
      userCards.length === 1
        ? String(userCards[0].cartellaId)
        : userCards.map((c) => c.cartellaId).join(' · #');
    els.liveCardSubtitle.textContent =
      'Win with Single Line, Two Lines, Four Corners, X-Pattern, or Full House (★ FREE).';

    const countClass = `count-${Math.min(MAX_CARTELLAS_PER_PLAYER, userCards.length)}`;
    els.liveBingoGrid.className = `live-boards-grid ${countClass}`;
    els.liveBingoGrid.innerHTML = '';

    let winningCard = null;
    let winningVerification = null;

    userCards.forEach((card) => {
      const grid = getCartellaGrid(card.cartellaId);
      const verification = validateBingoClaim({
        cartellaId: card.cartellaId,
        markedCells: card.marked,
        calledNumbers: called,
        isBot: false,
      });
      const cardIsValid = verification.valid && Boolean(verification.winningLine);
      if (cardIsValid && !winningCard) {
        winningCard = card;
        winningVerification = verification;
      }
      const liveWinCoords =
        card.winningLineCoords ||
        (cardIsValid && verification.winningLine ? verification.winningLine.coords : null);

      const miniCard = document.createElement('div');
      miniCard.className = `live-mini-card${cardIsValid ? ' is-ready' : card.isOneAway ? ' is-one-away' : ''}`;
      miniCard.dataset.cartellaId = String(card.cartellaId);

      const head = document.createElement('div');
      head.className = 'live-mini-card-head';

      const idLabel = document.createElement('span');
      idLabel.className = 'live-mini-card-id tabular';
      idLabel.textContent = `#${card.cartellaId}`;
      head.appendChild(idLabel);

      const badge = document.createElement('span');
      badge.className = 'live-mini-card-badge tabular';
      if (cardIsValid) {
        badge.textContent = 'BINGO!';
      } else if (card.isOneAway) {
        badge.textContent =
          typeof card.oneAwayMissingNum === 'number'
            ? `1 AWAY · ${formatBall(card.oneAwayMissingNum)}`
            : '1 AWAY';
      } else {
        badge.textContent = `${card.stake} ETB`;
      }
      head.appendChild(badge);
      miniCard.appendChild(head);

      const boardEl = document.createElement('div');
      boardEl.className = `bingo-board live-board${userCards.length > 1 ? ' is-compact' : ''}`;
      boardEl.dataset.cartellaId = String(card.cartellaId);
      renderBingoBoard(boardEl, grid, {
        interactive: true,
        markedSet: card.marked,
        calledSet,
        winningCoords: liveWinCoords,
        disabled: false,
      });
      miniCard.appendChild(boardEl);
      els.liveBingoGrid.appendChild(miniCard);
    });

    const isAnyValid = Boolean(winningCard && winningVerification?.winningLine);
    els.claimBingoBtn.classList.toggle('is-ready', isAnyValid);
    els.claimBingoBtn.textContent = runtime.claimingBingo
      ? 'Verifying BINGO...'
      : isAnyValid
        ? `Claim BINGO! (#${winningCard.cartellaId} · ${winningVerification.winningLine.label || winningVerification.patternName})`
        : 'Claim BINGO';
  } else {
    els.claimBingoBtn.classList.remove('is-ready');
    els.claimBingoBtn.textContent = 'Claim BINGO';
    els.liveCartellaId.textContent = 'Watch Only';
    if (els.liveBingoGrid) {
      els.liveBingoGrid.className = 'live-boards-grid';
      els.liveBingoGrid.innerHTML = '';
    }
  }
}

/* --------------------------------------------------------------------------
   Secondary Tabs Rendering (SCORES, HISTORY, WALLET, PROFILE)
   -------------------------------------------------------------------------- */

function renderScoresTab() {
  const userKey = 'You';
  const userEntry = state.leaderboard[userKey] || {
    wins: 0,
    bestStreak: 0,
    totalWon: 0,
  };

  els.userScoreSummary.innerHTML = `
    <div class="stat-tile">
      <div class="stat-tile-label">Your Wins</div>
      <div class="stat-tile-value tabular">${userEntry.wins}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Best Streak</div>
      <div class="stat-tile-value tabular">${userEntry.bestStreak}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Total Derash Won</div>
      <div class="stat-tile-value tabular">${formatDerash(userEntry.totalWon)}</div>
    </div>
    <div class="stat-tile">
      <div class="stat-tile-label">Rounds Played</div>
      <div class="stat-tile-value tabular">${state.history.filter((h) => h.hadUserPlaced).length}</div>
    </div>
  `;

  const rows = Object.values(state.leaderboard).sort(
    (a, b) => b.wins - a.wins || b.totalWon - a.totalWon
  );

  els.scoresTableBody.innerHTML = '';
  rows.forEach((row, idx) => {
    const isYou = row.name === 'You';
    const displayName = isYou ? `${state.profile.name} (You)` : row.name;
    const glyph = isYou
      ? getAvatarGlyph(state.profile.name, state.profile.avatarIcon)
      : getAvatarGlyph(row.name, 'initial');
    const bgStyle = isYou ? ` style="background:${escapeHtml(state.profile.avatarColor)};"` : '';
    const tr = document.createElement('tr');
    if (isYou) tr.className = 'is-you-row';
    tr.innerHTML = `
      <td class="tabular">#${idx + 1}</td>
      <td>
        <span class="lb-player-cell">
          <span class="lb-avatar-chip"${bgStyle}>${escapeHtml(glyph)}</span>
          <span>${escapeHtml(displayName)}</span>
        </span>
      </td>
      <td class="num-col tabular">${row.wins}</td>
      <td class="num-col tabular">${row.bestStreak}</td>
      <td class="num-col tabular">${formatDerash(row.totalWon)}</td>
    `;
    els.scoresTableBody.appendChild(tr);
  });
}

function renderTransactionList(listEl, maxItems = 50) {
  if (!listEl) return;
  listEl.innerHTML = '';
  const items = state.transactions.slice(0, maxItems);
  if (items.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'ledger-row';
    empty.innerHTML = '<div class="ledger-time">No wallet transactions recorded yet.</div>';
    listEl.appendChild(empty);
    return;
  }

  items.forEach((tx) => {
    const li = document.createElement('li');
    li.className = 'ledger-row';
    const timeStr = new Date(tx.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const sign = tx.direction === 'credit' ? '+' : '-';
    const typeClass = `is-${String(tx.txType || 'TOPUP').toLowerCase()}`;
    const balanceLine = tx.secondaryBalanceText
      ? String(tx.secondaryBalanceText)
      : typeof tx.balanceAfter === 'number'
        ? `Bal: ${tx.balanceAfter} ETB`
        : '';
    const pmKey = inferPaymentMethodFromTx(tx);
    const pmBadgeHtml = pmKey ? renderPaymentMethodBadge(pmKey, 'is-sm') : '';

    li.innerHTML = `
      <div class="ledger-main">
        <div class="ledger-top">
          ${pmBadgeHtml}
          <span class="ledger-type-tag ${escapeHtml(typeClass)}">${escapeHtml(tx.txType)}</span>
          <span class="ledger-label">${escapeHtml(tx.label)}</span>
        </div>
        <div class="ledger-time tabular">${timeStr}</div>
      </div>
      <div class="ledger-right">
        <div class="ledger-amount ${tx.direction} tabular">${sign}${tx.amount} ETB</div>
        <div class="ledger-balance-after tabular">${escapeHtml(balanceLine)}</div>
      </div>
    `;
    listEl.appendChild(li);
  });
}

function renderHistoryTab() {
  els.historyFilterBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.historyFilter === runtime.historyFilter);
  });

  const filtered = state.history.filter((entry) => {
    if (runtime.historyFilter === 'wins') return entry.isUserWinner;
    if (runtime.historyFilter === 'losses') return entry.hadUserPlaced && !entry.isUserWinner;
    return true;
  });

  els.historyList.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'card-surface';
    empty.innerHTML =
      '<p class="section-sub">No completed rounds recorded yet. Play a round in the multiplayer room to see your match history here.</p>';
    els.historyList.appendChild(empty);
  } else {
    filtered.forEach((item) => {
      const row = document.createElement('article');
      row.className = 'history-item';

      let resultClass = 'draw';
      let resultText = 'Spectated';
      if (item.isUserWinner) {
        resultClass = 'win';
        resultText = `+${item.payout} Won`;
      } else if (item.hadUserPlaced) {
        resultClass = 'loss';
        resultText = `${item.payout} Lost`;
      }

      const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      const cardDesc = item.cartellaId ? `Your Card #${item.cartellaId}` : 'No Card Placed';
      row.innerHTML = `
        <div>
          <div class="history-title tabular">Room #${item.roundNumber} · Winner: ${escapeHtml(item.winnerName)}</div>
          <div class="history-meta tabular">${timeStr} · ${cardDesc} · ${item.ballsDrawn} Balls Drawn</div>
        </div>
        <div class="history-result ${resultClass} tabular">${resultText}</div>
      `;
      els.historyList.appendChild(row);
    });
  }

  renderTransactionList(els.historyLedgerList, 20);
}

function syncPresetAmountButtons(amountValue) {
  const numeric = Number(amountValue);
  els.amountPresetBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.transferAmount) === numeric);
  });
}

async function copyTextToClipboard(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    }
    textarea.remove();
    return copied;
  }
  return false;
}

function isFirstDepositLockActive() {
  const settings = runtime.appSettings || DEFAULT_APP_SETTINGS;
  return settings.requireFirstApprovedDeposit !== false && !state.hasApprovedFirstDeposit;
}

function renderTransferPanel() {
  const isDeposit = runtime.walletMode === 'deposit';
  const method = getPaymentMethodConfig(runtime.paymentMethod);
  const showMethods = runtime.walletStep !== 'form';
  const showFirstDepositNotice =
    !isDeposit && Boolean(runtime.withdrawFirstDepositErrorVisible) && isFirstDepositLockActive();

  els.transferModeBtns.forEach((btn) => {
    const active = btn.dataset.transferMode === runtime.walletMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (els.walletTransferMethodsView) {
    els.walletTransferMethodsView.classList.toggle('hidden', !showMethods);
  }
  if (els.walletTransferFormView) {
    els.walletTransferFormView.classList.toggle('hidden', showMethods);
  }

  if (showMethods) {
    if (els.paymentOptionsList) {
      const methodKeys = Object.keys(PAYMENT_METHODS);
      els.paymentOptionsList.innerHTML = methodKeys.map((k) => {
        const pm = getPaymentMethodConfig(k);
        const badgeHtml = renderPaymentMethodBadge(pm.id, 'is-lg');
        const active = pm.id === method.id;
        return `
          <button type="button" class="payment-option-card ${active ? 'active' : ''}" data-select-payment-method="${pm.id}" role="radio" aria-checked="${active}">
            <div class="pom-left">
              <span class="pm-badge">${badgeHtml}</span>
              <div class="pom-meta">
                <span class="pom-name">${escapeHtml(pm.name)}</span>
                <span class="pom-sub">${escapeHtml(isDeposit ? `${pm.accountNumber} · ${pm.type}` : pm.type)}</span>
              </div>
            </div>
            <span class="pom-arrow" aria-hidden="true">›</span>
          </button>
        `;
      }).join('');
    }
  } else {
    const guideLogoHtml = renderPaymentMethodBadge(method.id, 'is-lg');
    els.transferMethodGuide.classList.toggle('is-withdraw', !isDeposit);
    if (isDeposit) {
      els.transferMethodGuide.innerHTML = `
        <div class="transfer-guide-header">
          ${guideLogoHtml}
          <div class="transfer-guide-title">${escapeHtml(method.depositTitle)}</div>
        </div>
        <div class="transfer-receiver-card">
          <div class="transfer-receiver-row">
            <span class="transfer-receiver-label">Account Holder</span>
            <span class="transfer-receiver-holder">${escapeHtml(method.accountHolderName)}</span>
          </div>
          <div class="transfer-receiver-row">
            <span class="transfer-receiver-label">Account Number</span>
            <div class="transfer-account-copy-wrap">
              <span class="transfer-guide-account tabular">${escapeHtml(method.accountNumber)}</span>
              <button
                type="button"
                class="copy-account-btn"
                data-copy-account="${escapeHtml(method.accountNumber)}"
                aria-label="Copy ${escapeHtml(method.name)} account number"
              >COPY NUMBER</button>
            </div>
          </div>
        </div>
        <div class="transfer-guide-note">${escapeHtml(method.depositNote)}</div>
      `;
    } else {
      els.transferMethodGuide.innerHTML = `
        <div class="transfer-guide-header">
          ${guideLogoHtml}
          <div class="transfer-guide-title">${escapeHtml(method.withdrawTitle)}</div>
        </div>
        <div class="transfer-guide-note">${escapeHtml(method.withdrawNote)}</div>
      `;
    }

    if (els.withdrawDepositRequiredBanner) {
      els.withdrawDepositRequiredBanner.classList.toggle('hidden', !showFirstDepositNotice);
    }
    if (els.withdrawLockTitle) {
      els.withdrawLockTitle.textContent = t('wallet.firstDepositLockTitle');
    }
    if (els.withdrawLockDesc) {
      els.withdrawLockDesc.textContent = t('wallet.firstDepositWithdrawNotice');
    }

    els.transferAccountLabel.textContent = isDeposit
      ? method.accountLabelDeposit
      : method.accountLabelWithdraw;
    els.transferAccountInput.placeholder = method.accountPlaceholder;

    els.transferReferenceLabel.textContent = isDeposit
      ? method.refLabelDeposit
      : method.refLabelWithdraw;
    els.transferReferenceInput.placeholder = isDeposit
      ? method.refPlaceholderDeposit
      : method.refPlaceholderWithdraw;

    const settings = runtime.appSettings || DEFAULT_APP_SETTINGS;
    const minLimit = isDeposit ? settings.minDeposit : settings.minWithdraw;
    const maxLimit = isDeposit ? settings.maxDeposit : settings.maxWithdraw;
    if (els.transferAmountInput) {
      els.transferAmountInput.min = String(minLimit);
      els.transferAmountInput.max = String(maxLimit);
      els.transferAmountInput.placeholder = `Min ${minLimit} ETB`;
      els.transferAmountInput.disabled = Boolean(runtime.walletSubmitting);
    }
    if (els.transferAccountInput) {
      els.transferAccountInput.disabled = Boolean(runtime.walletSubmitting);
    }
    if (els.transferReferenceInput) {
      els.transferReferenceInput.disabled = Boolean(runtime.walletSubmitting);
    }
    if (els.walletLimitsHint) {
      if (isDeposit) {
        els.walletLimitsHint.textContent = `Limit: ${minLimit.toLocaleString('en-US')} – ${maxLimit.toLocaleString('en-US')} ETB`;
      } else {
        const availWin = getAvailableWithdrawableWinBalance();
        const holdAmount = getPendingWithdrawalHoldAmount();
        const holdPart = holdAmount > 0 ? ` (${Math.floor(holdAmount)} held)` : '';
        els.walletLimitsHint.textContent = `Available Win: ${Math.floor(availWin).toLocaleString('en-US')} ETB${holdPart} · Limit ${minLimit.toLocaleString('en-US')}–${maxLimit.toLocaleString('en-US')}`;
      }
    }

    const rawAmount = Number(els.transferAmountInput.value);
    const displayAmount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.floor(rawAmount) : 0;
    const amountText = displayAmount > 0 ? `${displayAmount} ETB ` : '';

    if (els.submitTransferBtn) {
      els.submitTransferBtn.classList.toggle('is-deposit', isDeposit);
      els.submitTransferBtn.classList.toggle('is-withdraw', !isDeposit);
      els.submitTransferBtn.disabled = Boolean(runtime.walletSubmitting);
      els.submitTransferBtn.textContent = isDeposit
        ? `SUBMIT DEPOSIT (${amountText}via ${method.name})`
        : `SUBMIT WITHDRAWAL (${amountText}via ${method.name})`;
    }

    syncPresetAmountButtons(els.transferAmountInput.value);
  }
}

function renderWalletRequestsList() {
  if (!els.walletPendingRequestsCard || !els.walletRequestsList) return;
  const items = Array.isArray(runtime.walletRequests) ? runtime.walletRequests.slice(0, 15) : [];
  if (items.length === 0) {
    els.walletPendingRequestsCard.classList.add('hidden');
    els.walletRequestsList.innerHTML = '';
    return;
  }

  els.walletPendingRequestsCard.classList.remove('hidden');
  els.walletRequestsList.innerHTML = items
    .map((req) => {
      const status = String(req.status || 'pending').toLowerCase();
      const statusLabel = status === 'approved' ? 'APPROVED' : status === 'rejected' ? 'REJECTED' : 'PENDING';
      const pillClass =
        status === 'approved'
          ? 'is-approved'
          : status === 'rejected'
            ? 'is-rejected'
            : 'is-pending';
      const isDeposit = String(req.type || '').toUpperCase() === 'DEPOSIT';
      const typeLabel = isDeposit ? 'Deposit' : 'Withdraw';
      const sign = isDeposit ? '+' : '-';
      const when = formatAdminTimestamp(req.reviewedAt || req.createdAt);
      const pmBadgeHtml = renderPaymentMethodBadge(
        req.paymentMethod || req.paymentMethodName || '',
        'is-sm'
      );
      const firstBonusNote =
        status === 'approved' && isDeposit && Number(req.firstDepositBonus) > 0
          ? ` (+${Number(req.firstDepositBonus)} ETB 1st deposit bonus)`
          : '';
      const statusNote =
        status === 'pending'
          ? isDeposit
            ? 'Awaiting Admin approval (Play Balance updates on approval)'
            : 'Held from Win Balance · Awaiting Admin approval'
          : status === 'approved'
            ? `Approved by Admin${firstBonusNote}`
            : isDeposit
              ? 'Rejected by Admin · Balance unchanged'
              : 'Rejected by Admin · Hold refunded to Win Balance';
      return `
        <article class="admin-card-row">
          <div class="admin-card-top">
            <span class="admin-card-title-wrap">
              ${pmBadgeHtml}
              <span class="admin-card-title tabular">${escapeHtml(typeLabel)} · ${sign}${Number(req.amount) || 0} ETB</span>
            </span>
            <span class="admin-status-pill ${pillClass}">${escapeHtml(statusLabel)}</span>
          </div>
          <div class="admin-card-meta">
            ${escapeHtml(req.paymentMethodName || req.paymentMethod || '')} (${escapeHtml(req.accountNumber || '')}) · Ref: ${escapeHtml(req.reference || '')} · ${escapeHtml(when)}
          </div>
          <div class="admin-card-meta">${escapeHtml(statusNote)}</div>
        </article>
      `;
    })
    .join('');
}

function renderWalletTab() {
  if (els.walletPlayBalance) {
    els.walletPlayBalance.textContent = String(state.playBalance);
  }
  const availWin = getAvailableWithdrawableWinBalance();
  if (els.walletWinBalance) {
    els.walletWinBalance.textContent = String(availWin);
  }
  const holdAmount = getPendingWithdrawalHoldAmount();
  if (els.walletPendingHoldBadge) {
    els.walletPendingHoldBadge.classList.toggle('hidden', holdAmount <= 0);
    if (holdAmount > 0) {
      els.walletPendingHoldBadge.textContent = `Pending Withdrawal Hold: ${holdAmount} ETB (Awaiting Admin)`;
    }
  }
  renderTransferPanel();
  renderWalletRequestsList();
  renderTransactionList(els.walletLedgerList, 50);
}

function formatRegistrationDate(isoString) {
  if (!isoString) return '--/--/----';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '--/--/----';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function renderProfileTab() {
  const rawName = (state.profile.name || 'You').trim();
  const initial = rawName.charAt(0).toUpperCase() || 'Y';
  if (els.profileAvatarPreview) {
    els.profileAvatarPreview.textContent = initial;
  }
  if (els.profileNameHeading) {
    els.profileNameHeading.textContent = rawName;
  }

  // 1. User Identity Card (Telegram Username, Phone Status, Tier)
  if (els.profileUsernameBadge) {
    const username = (state.profile.username || telegramInitialProfile?.username || '').replace(/^@+/, '').trim();
    els.profileUsernameBadge.textContent = username ? `@${username}` : '@player';
  }

  const phone = (state.profile.phoneNumber || launchParams.phone || '').trim();
  if (els.profilePhoneDot) {
    els.profilePhoneDot.className = phone ? 'phone-status-dot is-shared' : 'phone-status-dot is-not-shared';
  }
  if (els.profilePhoneStatusText) {
    els.profilePhoneStatusText.textContent = phone
      ? `${t('profile.phoneShared')} (${phone})`
      : t('profile.phoneNotShared');
  }

  const userStats = state.leaderboard.You || { wins: 0, totalWon: 0, bestStreak: 0 };
  const playedRounds = state.history.filter((h) => h.hadUserPlaced);
  const playedCount = playedRounds.length;
  const totalWins = userStats.wins || playedRounds.filter((h) => h.isUserWinner).length;

  let tierKey = 'Standard';
  let tierClass = 'is-standard';
  if (isAdminAccessAllowed()) {
    tierKey = 'Admin';
    tierClass = 'is-admin';
  } else if (playedCount >= 20 || totalWins >= 5) {
    tierKey = 'VIP';
    tierClass = 'is-vip';
  }
  if (els.profileTierBadge) {
    els.profileTierBadge.className = `user-tier-badge ${tierClass}`;
    els.profileTierBadge.textContent =
      tierKey === 'Admin'
        ? t('profile.tierAdmin')
        : tierKey === 'VIP'
          ? t('profile.tierVip')
          : t('profile.tierStandard');
  }

  // 2. Unique Invitation Link Card
  const inviteBonus = Number(runtime.appSettings?.inviteBonus) || 10;
  if (els.profileInviteBonusBadge) {
    els.profileInviteBonusBadge.textContent = `+${inviteBonus} ETB / Friend`;
  }
  const refLink = getReferralLink();
  if (els.profileReferralInput) {
    els.profileReferralInput.value = refLink;
  }
  const refCount = Math.max(0, Number(state.profile.referralsCount) || 0);
  if (els.profileTotalFriendsCount) {
    els.profileTotalFriendsCount.textContent = `${refCount} Registered Users`;
  }

  // 3. Compact 2-Column Stats & Registration Date Card
  if (els.profileGamesPlayed) {
    els.profileGamesPlayed.textContent = String(playedCount);
  }
  if (els.profileBingoWins) {
    els.profileBingoWins.textContent = String(totalWins);
  }

  if (els.profileRegistrationDate) {
    els.profileRegistrationDate.textContent = formatRegistrationDate(state.profile.createdAt);
  }

  // Keep language switcher active in Settings modal
  const activeLang = getActiveLanguage();
  if (Array.isArray(els.languageSwitcherBtns)) {
    els.languageSwitcherBtns.forEach((btn) => {
      const active = btn.dataset.lang === activeLang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
}

/* --------------------------------------------------------------------------
   Super Admin Tab (Authorized Telegram Admin IDs Only)
   -------------------------------------------------------------------------- */

function getAdminRequestHeaders(includeJson = false) {
  const headers = {};
  const initDataRaw = getTelegramInitDataRaw();
  if (initDataRaw) {
    headers['X-Telegram-Init-Data'] = initDataRaw;
  }
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function getAdminApiBaseUrl() {
  const configured = getConfiguredBackendApiUrl();
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.protocol)) {
    return window.location.origin;
  }
  return '';
}

async function checkAdminSession() {
  const initDataRaw = getTelegramInitDataRaw();
  const apiBase = getAdminApiBaseUrl();
  if (!initDataRaw || !apiBase || typeof fetch !== 'function') {
    runtime.admin.authorized = false;
    runtime.admin.telegramUserId = null;
    syncAdminAccessUI();
    return false;
  }

  runtime.admin.checking = true;
  try {
    const res = await fetch(`${apiBase}/api/admin/session`, {
      method: 'GET',
      headers: getAdminRequestHeaders(false),
      cache: 'no-store',
    });
    if (!res.ok) {
      runtime.admin.authorized = false;
      runtime.admin.telegramUserId = null;
      syncAdminAccessUI();
      return false;
    }
    const data = await res.json();
    runtime.admin.authorized = Boolean(data && data.authorized === true);
    runtime.admin.telegramUserId =
      runtime.admin.authorized && data.telegramUserId ? String(data.telegramUserId) : null;
  } catch {
    runtime.admin.authorized = false;
    runtime.admin.telegramUserId = null;
  } finally {
    runtime.admin.checking = false;
    syncAdminAccessUI();
  }
  return isAdminAccessAllowed();
}

async function fetchAdminOverview() {
  if (!isAdminAccessAllowed()) {
    syncAdminAccessUI();
    return;
  }
  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') return;

  runtime.admin.checking = true;
  runtime.admin.error = null;
  if (runtime.activeTab === 'admin') renderAdminTab();

  try {
    const res = await fetch(`${apiBase}/api/admin/overview`, {
      method: 'GET',
      headers: getAdminRequestHeaders(false),
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 403) {
      runtime.admin.authorized = false;
      runtime.admin.store = null;
      runtime.admin.room = null;
      syncAdminAccessUI();
      return;
    }
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data?.error || 'Failed to load admin overview.');
    }
    runtime.admin.store = data.store || null;
    runtime.admin.room = data.room || null;
  } catch (err) {
    runtime.admin.error = err instanceof Error ? err.message : 'Unable to reach admin API.';
    showToast(runtime.admin.error, 'error');
  } finally {
    runtime.admin.checking = false;
    if (runtime.activeTab === 'admin' && isAdminAccessAllowed()) {
      renderAdminTab();
    }
  }
}

async function submitAdminAction(endpoint, payload, busyKey, successMsg) {
  if (!isAdminAccessAllowed()) {
    syncAdminAccessUI();
    return;
  }
  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') return;

  runtime.admin.busyKey = busyKey;
  if (runtime.activeTab === 'admin') renderAdminTab();

  try {
    const res = await fetch(`${apiBase}${endpoint}`, {
      method: 'POST',
      headers: getAdminRequestHeaders(true),
      body: JSON.stringify(payload),
    });
    if (res.status === 401 || res.status === 403) {
      runtime.admin.authorized = false;
      runtime.admin.store = null;
      syncAdminAccessUI();
      showToast('Admin authorization required.', 'error');
      return;
    }
    const data = await res.json();
    if (data && data.store) {
      runtime.admin.store = data.store;
    }
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Admin action failed.');
    }
    if (data && data.effectPayload && data.request?.playerId === (state.profile.playerId || PEER_ID)) {
      applyWalletDecisionEffects([data.effectPayload], null);
      syncPlayerWalletRequests();
    }
    playSound('place');
    showToast(successMsg, 'success');
  } catch (err) {
    playSound('error');
    showToast(err instanceof Error ? err.message : 'Admin action failed.', 'error');
  } finally {
    runtime.admin.busyKey = null;
    if (runtime.activeTab === 'admin' && isAdminAccessAllowed()) {
      renderAdminTab();
    }
  }
}

function formatAdminTimestamp(isoStr) {
  if (!isoStr) return 'N/A';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderAdminTab() {
  if (!isAdminAccessAllowed()) {
    syncAdminAccessUI();
    return;
  }

  const store = runtime.admin.store || {
    requests: [],
    walletRequests: [],
    players: {},
    gameStats: {},
  };
  const roomInfo = runtime.admin.room;
  const requests = Array.isArray(store.requests) ? store.requests : [];
  const walletRequests = Array.isArray(store.walletRequests) ? store.walletRequests : [];
  const players =
    store.players && typeof store.players === 'object' ? Object.values(store.players) : [];
  const gameStats = store.gameStats && typeof store.gameStats === 'object' ? store.gameStats : {};

  const pendingRequests = requests.filter((r) => r && r.status === 'PENDING');
  const pendingDeposits = walletRequests.filter(
    (r) => r && r.type === 'DEPOSIT' && r.status === 'pending'
  );
  const pendingWithdrawals = walletRequests.filter(
    (r) => r && r.type === 'WITHDRAWAL' && r.status === 'pending'
  );
  const totalPendingCount =
    pendingDeposits.length + pendingWithdrawals.length + pendingRequests.length;
  const restrictedCount = players.filter((p) => p && p.isRestricted).length;
  const tgId = getCurrentTelegramUserId() || runtime.admin.telegramUserId || '--';

  if (els.adminIdentityBadge) {
    els.adminIdentityBadge.textContent = runtime.admin.checking
      ? `Telegram Admin #${tgId} · Syncing...`
      : `Verified Telegram Admin #${tgId}`;
  }

  els.adminSubtabBtns.forEach((btn) => {
    const active = btn.dataset.adminSubtab === runtime.admin.subtab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  els.adminSectionPanels.forEach((section) => {
    const active = section.dataset.adminSection === runtime.admin.subtab;
    section.classList.toggle('hidden', !active);
    section.hidden = !active;
  });

  if (els.adminSummaryGrid) {
    const livePhase = roomInfo ? `${roomInfo.phase} #${roomInfo.roomNumber}` : `Room #${runtime.room.roomNumber}`;
    const liveDerash = roomInfo ? roomInfo.derash : getDerashAmount(state.selectedStake);
    els.adminSummaryGrid.innerHTML = `
      <div class="admin-stat-box">
        <div class="admin-stat-label">Pending Approvals</div>
        <div class="admin-stat-value is-gold tabular">${totalPendingCount}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">Tracked Players</div>
        <div class="admin-stat-value tabular">${players.length}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">Restricted</div>
        <div class="admin-stat-value tabular">${restrictedCount}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">${escapeHtml(livePhase)}</div>
        <div class="admin-stat-value is-emerald tabular">${formatDerash(liveDerash)}</div>
      </div>
    `;
  }

  if (store.settings && typeof store.settings === 'object') {
    runtime.appSettings = sanitizeClientAppSettings(store.settings, runtime.appSettings);
  }
  const activeSettings = runtime.appSettings || DEFAULT_APP_SETTINGS;
  const unresolvedFraudAlerts = Array.isArray(store.fraudAlerts)
    ? store.fraudAlerts.filter((a) => a && !a.resolved)
    : [];

  if (els.adminFraudAlertsCard && els.adminFraudAlertsList) {
    els.adminFraudAlertsCard.classList.toggle('hidden', unresolvedFraudAlerts.length === 0);
    if (unresolvedFraudAlerts.length === 0) {
      els.adminFraudAlertsList.innerHTML = '';
    } else {
      els.adminFraudAlertsList.innerHTML = unresolvedFraudAlerts
        .slice(0, 15)
        .map(
          (al) => `
          <article class="admin-card-row">
            <div class="admin-card-top">
              <span class="admin-card-title">${escapeHtml(al.type || 'ALERT')} · ${escapeHtml(al.playerId || '')}</span>
              <span class="admin-status-pill is-suspicious">FLAGGED ×${Number(al.occurrences) || 1}</span>
            </div>
            <div class="admin-card-meta">
              ${escapeHtml(al.details || '')} · ${escapeHtml(formatAdminTimestamp(al.lastSeenAt || al.createdAt))}
            </div>
            <div class="admin-action-row">
              <button type="button" class="admin-action-btn" data-admin-fraud-clear="${escapeHtml(al.id)}">
                Dismiss Alert
              </button>
            </div>
          </article>
        `
        )
        .join('');
    }
  }

  if (els.adminSettingsForm || els.adminBotMessagesForm || els.adminPaymentAccountsForm) {
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (els.adminCfgBotTarget && activeEl !== els.adminCfgBotTarget) {
      els.adminCfgBotTarget.value = String(activeSettings.botTargetCartellas ?? 55);
    }
    if (els.adminCfgRegBonus && activeEl !== els.adminCfgRegBonus) {
      els.adminCfgRegBonus.value = String(activeSettings.registrationBonus);
    }
    if (els.adminCfgInviteBonus && activeEl !== els.adminCfgInviteBonus) {
      els.adminCfgInviteBonus.value = String(activeSettings.inviteBonus);
    }
    if (els.adminCfgFirstDepositPct && activeEl !== els.adminCfgFirstDepositPct) {
      els.adminCfgFirstDepositPct.value = String(activeSettings.firstDepositBonusPercent);
    }
    if (els.adminCfgMinDeposit && activeEl !== els.adminCfgMinDeposit) {
      els.adminCfgMinDeposit.value = String(activeSettings.minDeposit);
    }
    if (els.adminCfgMaxDeposit && activeEl !== els.adminCfgMaxDeposit) {
      els.adminCfgMaxDeposit.value = String(activeSettings.maxDeposit);
    }
    if (els.adminCfgMinWithdraw && activeEl !== els.adminCfgMinWithdraw) {
      els.adminCfgMinWithdraw.value = String(activeSettings.minWithdraw);
    }
    if (els.adminCfgMaxWithdraw && activeEl !== els.adminCfgMaxWithdraw) {
      els.adminCfgMaxWithdraw.value = String(activeSettings.maxWithdraw);
    }
    if (els.adminCfgRequireFirstDeposit && activeEl !== els.adminCfgRequireFirstDeposit) {
      els.adminCfgRequireFirstDeposit.checked =
        activeSettings.requireFirstApprovedDeposit !== false;
    }
    if (els.adminCfgChannelUrl && activeEl !== els.adminCfgChannelUrl) {
      els.adminCfgChannelUrl.value = String(activeSettings.officialChannelUrl || '');
    }
    if (els.adminCfgSupportUser && activeEl !== els.adminCfgSupportUser) {
      els.adminCfgSupportUser.value = String(activeSettings.supportUsername || '');
    }
    if (els.adminCfgWelcomeMsg && activeEl !== els.adminCfgWelcomeMsg) {
      els.adminCfgWelcomeMsg.value = String(
        activeSettings.welcomeMessage || DEFAULT_WELCOME_MESSAGE
      );
    }
    if (els.adminCfgRegCompleteMsg && activeEl !== els.adminCfgRegCompleteMsg) {
      els.adminCfgRegCompleteMsg.value = String(
        activeSettings.registrationCompleteMessage || DEFAULT_REG_COMPLETE_MESSAGE
      );
    }
    const payAccts = sanitizeClientPaymentAccounts(
      activeSettings.paymentAccounts,
      DEFAULT_PAYMENT_ACCOUNTS
    );
    const populatePayInputs = (key, holderEl, numberEl, instrEl) => {
      const cfg = payAccts[key] || DEFAULT_PAYMENT_ACCOUNTS[key];
      if (holderEl && activeEl !== holderEl) holderEl.value = String(cfg.accountHolderName || '');
      if (numberEl && activeEl !== numberEl) numberEl.value = String(cfg.accountNumber || '');
      if (instrEl && activeEl !== instrEl) instrEl.value = String(cfg.instructions || '');
    };
    populatePayInputs(
      'telebirr',
      els.adminPayTelebirrHolder,
      els.adminPayTelebirrNumber,
      els.adminPayTelebirrInstructions
    );
    populatePayInputs(
      'cbe',
      els.adminPayCbeHolder,
      els.adminPayCbeNumber,
      els.adminPayCbeInstructions
    );
    populatePayInputs(
      'cbe_birr',
      els.adminPayCbeBirrHolder,
      els.adminPayCbeBirrNumber,
      els.adminPayCbeBirrInstructions
    );
    populatePayInputs(
      'awash',
      els.adminPayAwashHolder,
      els.adminPayAwashNumber,
      els.adminPayAwashInstructions
    );
    if (els.adminCfgShareDesc && activeEl !== els.adminCfgShareDesc) {
      els.adminCfgShareDesc.value = String(
        activeSettings.shareDescription || DEFAULT_SHARE_DESCRIPTION
      );
    }
  }

  if (els.adminPendingDepositsList) {
    if (pendingDeposits.length === 0) {
      els.adminPendingDepositsList.innerHTML =
        '<div class="admin-empty">No pending deposit requests right now.</div>';
    } else {
      els.adminPendingDepositsList.innerHTML = pendingDeposits
        .map((req) => {
          const busy = runtime.admin.busyKey === `wreq:${req.id}`;
          const who = req.username ? `@${req.username}` : req.displayName || req.playerId;
          const suspBadge = req.isSuspicious
            ? '<span class="admin-status-pill is-suspicious">SUSPICIOUS</span>'
            : '';
          const pmBadgeHtml = renderPaymentMethodBadge(
            req.paymentMethod || req.paymentMethodName || '',
            'is-sm'
          );
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title-wrap">
                  ${pmBadgeHtml}
                  <span class="admin-card-title tabular">${escapeHtml(req.id)} · +${Number(req.amount) || 0} ETB</span>
                </span>
                <div>${suspBadge} <span class="admin-status-pill is-pending">PENDING</span></div>
              </div>
              <div class="admin-card-meta">
                Player: ${escapeHtml(who)} (${escapeHtml(req.playerId)}) · ${escapeHtml(req.paymentMethodName || req.paymentMethod)}
              </div>
              <div class="admin-card-meta">
                From: ${escapeHtml(req.accountNumber || '')} · Ref: ${escapeHtml(req.reference || '')} · ${escapeHtml(formatAdminTimestamp(req.createdAt))}
              </div>
              <div class="admin-action-row">
                <button type="button" class="admin-action-btn is-approve" data-admin-wallet-decide="APPROVED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Approve
                </button>
                <button type="button" class="admin-action-btn is-reject" data-admin-wallet-decide="REJECTED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Reject
                </button>
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  if (els.adminPendingWithdrawalsList) {
    if (pendingWithdrawals.length === 0) {
      els.adminPendingWithdrawalsList.innerHTML =
        '<div class="admin-empty">No pending withdrawal requests right now.</div>';
    } else {
      els.adminPendingWithdrawalsList.innerHTML = pendingWithdrawals
        .map((req) => {
          const busy = runtime.admin.busyKey === `wreq:${req.id}`;
          const who = req.username ? `@${req.username}` : req.displayName || req.playerId;
          const suspBadge = req.isSuspicious
            ? '<span class="admin-status-pill is-suspicious">SUSPICIOUS</span>'
            : '';
          const pmBadgeHtml = renderPaymentMethodBadge(
            req.paymentMethod || req.paymentMethodName || '',
            'is-sm'
          );
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title-wrap">
                  ${pmBadgeHtml}
                  <span class="admin-card-title tabular">${escapeHtml(req.id)} · -${Number(req.amount) || 0} ETB</span>
                </span>
                <div>${suspBadge} <span class="admin-status-pill is-pending">PENDING</span></div>
              </div>
              <div class="admin-card-meta">
                Player: ${escapeHtml(who)} (${escapeHtml(req.playerId)}) · ${escapeHtml(req.paymentMethodName || req.paymentMethod)}
              </div>
              <div class="admin-card-meta">
                To: ${escapeHtml(req.accountNumber || '')} · Holder: ${escapeHtml(req.reference || '')} · ${escapeHtml(formatAdminTimestamp(req.createdAt))}
              </div>
              <div class="admin-action-row">
                <button type="button" class="admin-action-btn is-approve" data-admin-wallet-decide="APPROVED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Approve
                </button>
                <button type="button" class="admin-action-btn is-reject" data-admin-wallet-decide="REJECTED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Reject
                </button>
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  if (els.adminPendingList) {
    if (pendingRequests.length === 0) {
      els.adminPendingList.innerHTML =
        '<div class="admin-empty">No pending virtual credit requests right now.</div>';
    } else {
      els.adminPendingList.innerHTML = pendingRequests
        .map((req) => {
          const busy = runtime.admin.busyKey === `req:${req.id}`;
          const who = req.username ? `@${req.username}` : req.displayName || req.playerId;
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title tabular">${escapeHtml(req.id)} · +${Number(req.requestedCredits) || 0} Credits</span>
                <span class="admin-status-pill is-pending">PENDING</span>
              </div>
              <div class="admin-card-meta">
                Player: ${escapeHtml(who)} (${escapeHtml(req.playerId)}) · ${escapeHtml(formatAdminTimestamp(req.createdAt))}
              </div>
              <div class="admin-action-row">
                <button type="button" class="admin-action-btn is-approve" data-admin-decide="APPROVED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Approve
                </button>
                <button type="button" class="admin-action-btn is-reject" data-admin-decide="REJECTED" data-request-id="${escapeHtml(req.id)}" ${busy ? 'disabled' : ''}>
                  Reject
                </button>
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  if (els.adminPromoList) {
    const promoCodes = Array.isArray(store.promoCodes) ? store.promoCodes : [];
    if (promoCodes.length === 0) {
      els.adminPromoList.innerHTML =
        '<div class="admin-empty">No promo codes created yet.</div>';
    } else {
      els.adminPromoList.innerHTML = promoCodes
        .map((promo) => {
          const code = String(promo.code || '');
          const busy = runtime.admin.busyKey === `promo:${code}`;
          const active = Boolean(promo.active);
          const used = Number(promo.usedCount) || 0;
          const maxUses = Number(promo.maxUses) || 0;
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title tabular">${escapeHtml(code)} · +${Number(promo.bonusAmount) || 0} ETB</span>
                <span class="admin-status-pill ${active ? 'is-approved' : 'is-rejected'}">${active ? 'ACTIVE' : 'PAUSED'}</span>
              </div>
              <div class="admin-card-meta tabular">
                Used: ${used} / ${maxUses} · Created: ${escapeHtml(formatAdminTimestamp(promo.createdAt))}
              </div>
              <div class="admin-action-row">
                <button type="button" class="admin-action-btn ${active ? 'is-reject' : 'is-approve'}" data-admin-promo-toggle="${escapeHtml(code)}" ${busy ? 'disabled' : ''}>
                  ${active ? 'Pause' : 'Activate'}
                </button>
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  if (els.adminPlayersList) {
    const sortedPlayers = [...players]
      .sort((a, b) => String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')))
      .slice(0, 40);
    if (sortedPlayers.length === 0) {
      els.adminPlayersList.innerHTML = '<div class="admin-empty">No players recorded yet.</div>';
    } else {
      els.adminPlayersList.innerHTML = sortedPlayers
        .map((p) => {
          const busy = runtime.admin.busyKey === `player:${p.refId}`;
          const label = p.username ? `@${p.username}` : p.displayName || p.playerId;
          const restricted = Boolean(p.isRestricted);
          const suspicious = Boolean(p.isSuspicious);
          const playBal = Number(p.playBalance ?? p.virtualCredits) || 0;
          const winBal = Number(p.winBalance) || 0;
          const phonePart = p.phoneNumber ? ` · Phone: ${escapeHtml(p.phoneNumber)}` : '';
          const refPart = Number(p.referralsCount) > 0 ? ` · Refs: ${Number(p.referralsCount)}` : '';
          const suspPill = suspicious
            ? ' <span class="admin-status-pill is-suspicious">SUSPICIOUS</span>'
            : '';
          const clearFlagBtn = suspicious
            ? `<button type="button" class="admin-action-btn" data-admin-clear-player-flag="${escapeHtml(p.refId)}" ${busy ? 'disabled' : ''}>Clear Flag</button>`
            : '';
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title">${escapeHtml(label)} · <span class="tabular">${escapeHtml(p.refId)}</span></span>
                <div>${suspPill} <span class="admin-status-pill ${restricted ? 'is-restricted' : 'is-active'}">${restricted ? 'Restricted' : 'Active'}</span></div>
              </div>
              <div class="admin-card-meta tabular">
                Play: ${playBal} · Win: ${winBal} · Rounds: ${Number(p.roundsPlayed) || 0} · Wins: ${Number(p.winsCount) || 0}${phonePart}${refPart}
              </div>
              <div class="admin-action-row">
                <button type="button" class="admin-action-btn is-grant" data-admin-grant="100" data-player-ref="${escapeHtml(p.refId)}" ${busy ? 'disabled' : ''}>
                  +100 Play
                </button>
                <button type="button" class="admin-action-btn ${restricted ? 'is-approve' : 'is-reject'}" data-admin-restrict="${escapeHtml(p.refId)}" data-player-ref="${escapeHtml(p.refId)}" ${busy ? 'disabled' : ''}>
                  ${restricted ? 'Unrestrict' : 'Restrict'}
                </button>
                ${clearFlagBtn}
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  if (els.adminStatsGrid) {
    els.adminStatsGrid.innerHTML = `
      <div class="admin-stat-box">
        <div class="admin-stat-label">Rounds Completed</div>
        <div class="admin-stat-value tabular">${Number(gameStats.totalRoundsCompleted) || 0}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">Cartellas Locked</div>
        <div class="admin-stat-value tabular">${Number(gameStats.totalCartellasLocked) || 0}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">Human / Bot Wins</div>
        <div class="admin-stat-value is-emerald tabular">${Number(gameStats.humanWins) || 0} / ${Number(gameStats.botWins) || 0}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-label">Derash Awarded</div>
        <div class="admin-stat-value is-gold tabular">${formatDerash(Number(gameStats.totalDerashAwarded) || 0)}</div>
      </div>
    `;
  }

  if (els.adminRecentWinnersList) {
    const winners = Array.isArray(gameStats.recentWinners) ? gameStats.recentWinners : [];
    if (winners.length === 0) {
      els.adminRecentWinnersList.innerHTML =
        '<div class="admin-empty">No completed rounds recorded yet.</div>';
    } else {
      els.adminRecentWinnersList.innerHTML = winners
        .slice(0, 10)
        .map(
          (w) => `
          <article class="admin-card-row">
            <div class="admin-card-top">
              <span class="admin-card-title">${escapeHtml(w.winnerName)} · Card #${Number(w.cartellaId) || 1}</span>
              <span class="admin-status-pill is-approved tabular">+${Number(w.pot) || 0}</span>
            </div>
            <div class="admin-card-meta">
              ${escapeHtml(w.patternName || 'Line')} · ${escapeHtml(formatAdminTimestamp(w.endedAt))}
            </div>
          </article>
        `
        )
        .join('');
    }
  }

  if (els.adminHistoryList) {
    const combinedHistory = [
      ...walletRequests.map((req) => ({
        kind: req.type === 'WITHDRAWAL' ? 'WITHDRAWAL' : 'DEPOSIT',
        id: req.id,
        paymentMethod: req.paymentMethod || req.paymentMethodName || '',
        amountText: `${req.type === 'WITHDRAWAL' ? '-' : '+'}${Number(req.amount) || 0} ETB`,
        status: String(req.status || 'pending').toUpperCase(),
        who: req.username ? `@${req.username}` : req.displayName || req.playerId,
        detail: `${req.paymentMethodName || req.paymentMethod || ''} (${req.accountNumber || ''})`,
        sortTime: String(req.reviewedAt || req.createdAt || ''),
      })),
      ...requests.map((req) => ({
        kind: 'CREDITS',
        id: req.id,
        paymentMethod: '',
        amountText: `+${Number(req.requestedCredits) || 0} Credits`,
        status: String(req.status || 'PENDING').toUpperCase(),
        who: req.username ? `@${req.username}` : req.displayName || req.playerId,
        detail: 'Virtual Credits',
        sortTime: String(req.reviewedAt || req.createdAt || ''),
      })),
    ]
      .sort((a, b) => b.sortTime.localeCompare(a.sortTime))
      .slice(0, 40);

    if (combinedHistory.length === 0) {
      els.adminHistoryList.innerHTML =
        '<div class="admin-empty">No wallet or credit requests recorded yet.</div>';
    } else {
      els.adminHistoryList.innerHTML = combinedHistory
        .map((item) => {
          const pillClass =
            item.status === 'APPROVED'
              ? 'is-approved'
              : item.status === 'REJECTED'
                ? 'is-rejected'
                : 'is-pending';
          const pmBadgeHtml = item.paymentMethod
            ? renderPaymentMethodBadge(item.paymentMethod, 'is-sm')
            : '';
          return `
            <article class="admin-card-row">
              <div class="admin-card-top">
                <span class="admin-card-title-wrap">
                  ${pmBadgeHtml}
                  <span class="admin-card-title tabular">${escapeHtml(item.kind)} · ${escapeHtml(item.id)} · ${escapeHtml(item.amountText)}</span>
                </span>
                <span class="admin-status-pill ${pillClass}">${escapeHtml(item.status)}</span>
              </div>
              <div class="admin-card-meta">
                ${escapeHtml(item.who)} · ${escapeHtml(item.detail)} · ${escapeHtml(formatAdminTimestamp(item.sortTime))}
              </div>
            </article>
          `;
        })
        .join('');
    }
  }
}

/* --------------------------------------------------------------------------
   User Actions & Event Bindings
   -------------------------------------------------------------------------- */

function setWalletTransferMode(mode, shouldFocus = false) {
  runtime.walletMode = mode === 'withdraw' ? 'withdraw' : 'deposit';
  runtime.walletStep = 'methods';
  runtime.withdrawFirstDepositErrorVisible = false;
  renderTransferPanel();
  if (els.walletTransferModal) {
    els.walletTransferModal.classList.remove('hidden');
  }
}

function setPaymentMethod(methodId) {
  if (!PAYMENT_METHODS[methodId]) return;
  runtime.paymentMethod = methodId;
  runtime.withdrawFirstDepositErrorVisible = false;
  els.transferAccountInput.value = '';
  els.transferReferenceInput.value = '';
  renderTransferPanel();
}

function getWalletApiHeaders(includeJson = false) {
  const headers = {};
  const initDataRaw = getTelegramInitDataRaw();
  if (initDataRaw) {
    headers['X-Telegram-Init-Data'] = initDataRaw;
  }
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function applyWalletDecisionEffects(effects, latestRequests = null) {
  const effectList = Array.isArray(effects) ? effects : [];
  syncPersistedStateFromStorage();

  const appliedSet = new Set(
    Array.isArray(state.appliedWalletEffectIds) ? state.appliedWalletEffectIds : []
  );
  const ackIds = [];
  let changed = false;
  let toastMessage = '';
  let toastVariant = 'success';

  for (const eff of effectList) {
    const effectId = eff && eff.effectId ? String(eff.effectId) : '';
    if (!effectId) continue;
    ackIds.push(effectId);

    if (appliedSet.has(effectId)) {
      continue;
    }
    appliedSet.add(effectId);
    changed = true;

    const amount = Number(eff.amount);
    const reqType = String(eff.requestType || '').toUpperCase();
    const status = String(eff.status || '').toLowerCase();
    const methodLabel = eff.paymentMethodName || 'Wallet';
    const refSuffix = eff.reference ? ` · ${eff.reference}` : '';

    if (reqType === 'DEPOSIT') {
      if (status === 'approved' && Number.isFinite(amount) && amount > 0) {
        state.hasApprovedFirstDeposit = true;
        state.playBalance += amount;
        recordWalletTransaction({
          txType: 'DEPOSIT',
          direction: 'credit',
          label: `Deposit Approved · ${methodLabel} (${eff.accountNumber || ''})${refSuffix}`,
          amount,
          paymentMethod: eff.paymentMethod || methodLabel,
          balanceAfter: state.playBalance,
        });
        const firstDepositBonus = Math.max(0, Number(eff.firstDepositBonus) || 0);
        if (firstDepositBonus > 0) {
          state.playBalance += firstDepositBonus;
          const pctLabel = Number(eff.firstDepositBonusPercent) || 0;
          recordWalletTransaction({
            txType: 'BONUS',
            direction: 'credit',
            label: `First Deposit Bonus (${pctLabel}%)`,
            amount: firstDepositBonus,
            balanceAfter: state.playBalance,
          });
          toastMessage = `Deposit +${amount} ETB & +${firstDepositBonus} ETB bonus added to Play Balance!`;
        } else {
          toastMessage = `Deposit of +${amount} ETB approved into Play Balance!`;
        }
        toastVariant = 'success';
      } else if (status === 'rejected') {
        toastMessage = `Deposit request (${eff.requestId || ''}) was rejected by Admin.`;
        toastVariant = 'error';
      }
    } else if (reqType === 'WITHDRAWAL') {
      if (status === 'approved' && Number.isFinite(amount) && amount > 0) {
        state.reservedWithdrawalBalance = Math.max(
          0,
          (Number(state.reservedWithdrawalBalance) || 0) - amount
        );
        recordWalletTransaction({
          txType: 'WITHDRAW',
          direction: 'debit',
          label: `Withdrawal Approved · ${methodLabel} (${eff.accountNumber || ''})${refSuffix}`,
          amount,
          paymentMethod: eff.paymentMethod || methodLabel,
          balanceAfter: state.winBalance,
        });
        toastMessage = `Withdrawal of ${amount} ETB approved & finalized by Admin!`;
        toastVariant = 'success';
      } else if (status === 'rejected' && Number.isFinite(amount) && amount > 0) {
        const currentReserved = Number(state.reservedWithdrawalBalance) || 0;
        const releaseAmount = Math.min(amount, currentReserved > 0 ? currentReserved : amount);
        state.reservedWithdrawalBalance = Math.max(0, currentReserved - releaseAmount);
        state.winBalance += releaseAmount;
        recordWalletTransaction({
          txType: 'REFUND',
          direction: 'credit',
          label: `Withdrawal Rejected Refund · ${methodLabel} (${eff.accountNumber || ''})`,
          amount: releaseAmount,
          paymentMethod: eff.paymentMethod || methodLabel,
          balanceAfter: state.winBalance,
        });
        toastMessage = `Withdrawal (${eff.requestId || ''}) rejected · ${releaseAmount} ETB returned to Win Balance.`;
        toastVariant = 'error';
      }
    }
    if (eff.hasApprovedFirstDeposit === true) {
      state.hasApprovedFirstDeposit = true;
    }
  }

  state.appliedWalletEffectIds = Array.from(appliedSet).slice(-150);

  if (Array.isArray(latestRequests)) {
    runtime.walletRequests = latestRequests;
  }

  if (changed) {
    saveState();
    if (toastMessage) {
      playSound(toastVariant === 'error' ? 'error' : 'place');
      showToast(toastMessage, toastVariant);
    }
    renderAll();
  } else if (Array.isArray(latestRequests) && runtime.activeTab === 'wallet') {
    renderWalletTab();
  }

  if (ackIds.length > 0) {
    if (roomTransport.getStatus() === 'connected') {
      roomTransport.send('WALLET_EFFECTS_ACK', { effectIds: ackIds });
    }
    const apiBase = getAdminApiBaseUrl();
    if (apiBase && typeof fetch === 'function') {
      fetch(`${apiBase}/api/wallet/effects/ack`, {
        method: 'POST',
        headers: getWalletApiHeaders(true),
        body: JSON.stringify({
          playerId: state.profile.playerId || PEER_ID,
          effectIds: ackIds,
        }),
      }).catch(() => {});
    }
  }
}

async function syncPlayerWalletRequests() {
  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') return;
  const pid = state.profile.playerId || PEER_ID;
  try {
    const res = await fetch(
      `${apiBase}/api/wallet/requests?playerId=${encodeURIComponent(pid)}`,
      {
        method: 'GET',
        headers: getWalletApiHeaders(false),
        cache: 'no-store',
      }
    );
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !data.ok) return;
    if (typeof data.hasApprovedFirstDeposit === 'boolean') {
      if (state.hasApprovedFirstDeposit !== data.hasApprovedFirstDeposit) {
        state.hasApprovedFirstDeposit = data.hasApprovedFirstDeposit;
        saveState();
      }
    }
    if (data.settings && typeof data.settings === 'object') {
      runtime.appSettings = sanitizeClientAppSettings(data.settings, runtime.appSettings);
    }
    if (Array.isArray(data.requests)) {
      runtime.walletRequests = data.requests;
    }
    if (Array.isArray(data.pendingEffects) && data.pendingEffects.length > 0) {
      applyWalletDecisionEffects(data.pendingEffects, data.requests);
    } else if (runtime.activeTab === 'wallet') {
      renderWalletTab();
    }
  } catch {
    // Ignore transient network failures
  }
}

async function handleTransferSubmit(e) {
  e.preventDefault();
  if (runtime.walletSubmitting) return;
  syncPersistedStateFromStorage();

  const isDeposit = runtime.walletMode === 'deposit';
  const method = PAYMENT_METHODS[runtime.paymentMethod] || PAYMENT_METHODS.telebirr;
  const amount = Math.floor(Number(els.transferAmountInput.value));
  const accountRaw = els.transferAccountInput.value.trim();
  const referenceRaw = els.transferReferenceInput.value.trim();

  const settings = runtime.appSettings || DEFAULT_APP_SETTINGS;
  const minLimit = isDeposit ? settings.minDeposit : settings.minWithdraw;
  const maxLimit = isDeposit ? settings.maxDeposit : settings.maxWithdraw;

  if (!Number.isFinite(amount) || amount < minLimit || amount > maxLimit) {
    playSound('error');
    showToast(
      `${isDeposit ? 'Deposit' : 'Withdrawal'} must be between ${minLimit} and ${maxLimit} ETB.`,
      'error'
    );
    els.transferAmountInput.focus();
    return;
  }

  const availWin = getAvailableWithdrawableWinBalance();
  const holdAmount = getPendingWithdrawalHoldAmount();
  if (!isDeposit && amount > availWin) {
    playSound('error');
    const holdNote = holdAmount > 0 ? ` (${Math.floor(holdAmount)} ETB pending hold)` : '';
    showToast(
      `Insufficient Win Balance. Available to withdraw: ${Math.floor(availWin)} ETB${holdNote}.`,
      'error'
    );
    els.transferAmountInput.focus();
    return;
  }

  const digitsOnly = accountRaw.replace(/\D/g, '');
  if (method.kind === 'phone') {
    if (digitsOnly.length < 9 || digitsOnly.length > 13) {
      playSound('error');
      showToast(`Enter a valid ${method.name} phone number (e.g. 0912345678).`, 'error');
      els.transferAccountInput.focus();
      return;
    }
  } else if (digitsOnly.length < 8 || digitsOnly.length > 18) {
    playSound('error');
    showToast(`Enter a valid ${method.name} account number.`, 'error');
    els.transferAccountInput.focus();
    return;
  }

  if (referenceRaw.length < 2) {
    playSound('error');
    showToast(
      isDeposit
        ? 'Enter your transaction reference or sender name.'
        : 'Enter the account holder full name.',
      'error'
    );
    els.transferReferenceInput.focus();
    return;
  }

  if (!isDeposit && isFirstDepositLockActive()) {
    runtime.withdrawFirstDepositErrorVisible = true;
    playSound('error');
    showToast(t('wallet.firstDepositWithdrawNotice'), 'error');
    renderTransferPanel();
    if (els.withdrawDepositRequiredBanner) {
      els.withdrawDepositRequiredBanner.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
    return;
  }

  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') {
    playSound('error');
    showToast('Wallet approval server is unavailable right now.', 'error');
    return;
  }

  runtime.walletSubmitting = true;
  runtime.withdrawFirstDepositErrorVisible = false;
  renderTransferPanel();

  const idempotencyKey = generateIdempotencyKey(isDeposit ? 'dep' : 'wdr');

  try {
    const res = await fetch(`${apiBase}/api/wallet/requests`, {
      method: 'POST',
      headers: getWalletApiHeaders(true),
      body: JSON.stringify({
        playerId: state.profile.playerId || PEER_ID,
        playerName: state.profile.name,
        type: isDeposit ? 'DEPOSIT' : 'WITHDRAWAL',
        amount,
        paymentMethod: method.id,
        paymentMethodName: method.name,
        accountNumber: accountRaw,
        reference: referenceRaw,
        availableWinBalance: availWin,
        availableBalance: availWin,
        idempotencyKey,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      if (data?.code === 'FIRST_DEPOSIT_REQUIRED') {
        state.hasApprovedFirstDeposit = false;
        runtime.withdrawFirstDepositErrorVisible = true;
        saveState();
        renderTransferPanel();
        if (els.withdrawDepositRequiredBanner) {
          els.withdrawDepositRequiredBanner.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
          });
        }
      }
      throw new Error(data?.error || 'Could not submit wallet request.');
    }

    syncPersistedStateFromStorage();
    if (!isDeposit) {
      // Reserve/hold Win Balance funds immediately to prevent double-spending;
      // finalized debit transaction is recorded only after Admin approves.
      state.winBalance = Math.max(0, state.winBalance - amount);
      state.reservedWithdrawalBalance = (Number(state.reservedWithdrawalBalance) || 0) + amount;
      saveState();
    }

    if (Array.isArray(data.playerRequests)) {
      runtime.walletRequests = data.playerRequests;
    } else if (data.request) {
      runtime.walletRequests = [data.request, ...(runtime.walletRequests || [])];
    }

    playSound('place');
    els.transferAccountInput.value = '';
    els.transferReferenceInput.value = '';
    showToast(
      isDeposit
        ? 'Deposit request submitted and pending admin approval.'
        : `Withdrawal request (${amount} ETB Win Balance held) pending admin approval.`,
      'success'
    );
    renderAll();
  } catch (err) {
    playSound('error');
    showToast(err instanceof Error ? err.message : 'Unable to submit wallet request.', 'error');
  } finally {
    runtime.walletSubmitting = false;
    renderTransferPanel();
  }
}

function applyAuthoritativeGrants(grants, { silent = false } = {}) {
  if (!Array.isArray(grants) || grants.length === 0) return false;
  syncPersistedStateFromStorage();
  const appliedSet = new Set(Array.isArray(state.appliedGrantIds) ? state.appliedGrantIds : []);
  const ackIds = [];
  let totalCredited = 0;
  let refreshedReferralNeeded = false;

  for (const grant of grants) {
    const grantId = grant && grant.grantId ? String(grant.grantId) : '';
    const amount = Number(grant && grant.amount);
    if (!grantId) continue;
    ackIds.push(grantId);
    if (appliedSet.has(grantId) || !Number.isFinite(amount) || amount <= 0) {
      continue;
    }
    appliedSet.add(grantId);
    state.playBalance += amount;
    totalCredited += amount;
    if (grantId.startsWith('REF-')) {
      refreshedReferralNeeded = true;
    }
    recordWalletTransaction({
      txType: grantId.startsWith('REF-') || grantId.startsWith('REG-') ? 'BONUS' : 'TOPUP',
      direction: 'credit',
      label: grant.label || `Play Credits Approved (${grantId})`,
      amount,
      balanceAfter: state.playBalance,
    });
  }

  state.appliedGrantIds = Array.from(appliedSet).slice(-100);
  if (totalCredited > 0) {
    saveState();
    if (!silent) {
      playSound('place');
      showToast(`+${totalCredited} ETB added to Play Wallet!`, 'success');
    }
    renderAll();
  }
  if (refreshedReferralNeeded) {
    syncPlayerProfileWithServer();
  }
  if (ackIds.length > 0) {
    roomTransport.send('CREDITS_ACK', { grantIds: ackIds });
  }
  return totalCredited > 0;
}

async function syncPlayerProfileWithServer(extraFields = {}) {
  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') return null;

  try {
    const res = await fetch(`${apiBase}/api/wallet/player/sync`, {
      method: 'POST',
      headers: getWalletApiHeaders(true),
      body: JSON.stringify({
        playerId: state.profile.playerId || PEER_ID,
        playerName: state.profile.name,
        phoneNumber:
          extraFields.phoneNumber !== undefined
            ? extraFields.phoneNumber
            : state.profile.phoneNumber || '',
        language:
          extraFields.language !== undefined
            ? extraFields.language
            : getActiveLanguage(),
        referredBy: state.profile.referredBy || '',
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.ok) return null;

    if (typeof data.botUsername === 'string' && data.botUsername.trim()) {
      runtime.botUsername = data.botUsername.trim().replace(/^@+/, '');
    }
    if (typeof data.supportUrl === 'string' && data.supportUrl.trim()) {
      runtime.supportUrl = data.supportUrl.trim();
    }
    if (data.settings && typeof data.settings === 'object') {
      runtime.appSettings = sanitizeClientAppSettings(data.settings, runtime.appSettings);
    }

    let balanceUpdated = false;
    if (Array.isArray(data.pendingGrants) && data.pendingGrants.length > 0) {
      balanceUpdated = applyAuthoritativeGrants(data.pendingGrants) || balanceUpdated;
    }

    const pid = state.profile.playerId || PEER_ID;
    const regBonus = Number(data.registrationBonusAwarded) || 0;
    const regGrantId = `REG-${pid}`;

    if (regBonus > 0) {
      syncPersistedStateFromStorage();
      const appliedSet = new Set(Array.isArray(state.appliedGrantIds) ? state.appliedGrantIds : []);
      if (!appliedSet.has(regGrantId)) {
        appliedSet.add(regGrantId);
        state.appliedGrantIds = Array.from(appliedSet).slice(-100);
        state.playBalance += regBonus;
        recordWalletTransaction({
          txType: 'BONUS',
          direction: 'credit',
          label: 'Welcome Registration Bonus',
          amount: regBonus,
          balanceAfter: state.playBalance,
        });
        balanceUpdated = true;
        showToast(`Welcome! +${regBonus}.00 ETB added to Play Wallet.`, 'success');
      }
    } else if (
      data.player &&
      typeof data.player.playBalance === 'number' &&
      data.player.playBalance > 0
    ) {
      syncPersistedStateFromStorage();
      const appliedSet = new Set(Array.isArray(state.appliedGrantIds) ? state.appliedGrantIds : []);
      if (state.playBalance === 0 && !appliedSet.has(regGrantId) && state.transactions.length === 0) {
        const syncedBal = Math.max(0, data.player.playBalance);
        appliedSet.add(regGrantId);
        state.appliedGrantIds = Array.from(appliedSet).slice(-100);
        state.playBalance = syncedBal;
        if (typeof data.player.winBalance === 'number') {
          state.winBalance = Math.max(0, data.player.winBalance);
        }
        recordWalletTransaction({
          txType: 'BONUS',
          direction: 'credit',
          label: 'Telegram Registration Play Wallet Sync',
          amount: syncedBal,
          balanceAfter: state.playBalance,
        });
        balanceUpdated = true;
      }
    }

    if (data.player && typeof data.player === 'object') {
      if (typeof data.player.hasApprovedFirstDeposit === 'boolean') {
        state.hasApprovedFirstDeposit = data.player.hasApprovedFirstDeposit;
      }
      if (data.player.phoneNumber && !state.profile.phoneNumber) {
        state.profile.phoneNumber = data.player.phoneNumber;
      } else if (data.player.phoneNumber && extraFields.phoneNumber === undefined) {
        state.profile.phoneNumber = data.player.phoneNumber;
      }
      if (typeof data.player.referralsCount === 'number') {
        state.profile.referralsCount = Math.max(0, data.player.referralsCount);
      }
      if (typeof data.player.referralBonusEarned === 'number') {
        state.profile.referralBonusEarned = Math.max(0, data.player.referralBonusEarned);
      }
      if (data.player.username && !state.profile.username) {
        state.profile.username = data.player.username;
      }
      if (data.player.referredBy && !state.profile.referredBy) {
        state.profile.referredBy = data.player.referredBy;
      }
      if (data.player.createdAt && !state.profile.createdAt) {
        state.profile.createdAt = data.player.createdAt;
      }
      saveState();
    } else if (balanceUpdated) {
      saveState();
    }

    updateSupportLinkUI();
    if (balanceUpdated) {
      renderAll();
    } else if (runtime.activeTab === 'profile') {
      renderProfileTab();
    } else if (runtime.activeTab === 'wallet') {
      renderTransferPanel();
    } else if (runtime.activeTab === 'admin' && isAdminAccessAllowed()) {
      renderAdminTab();
    }
    return data;
  } catch {
    return null;
  }
}

async function handlePromoRedeemSubmit(e) {
  e.preventDefault();
  if (runtime.promoRedeeming || !els.promoCodeInput) return;

  const code = els.promoCodeInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    playSound('error');
    showToast('Enter a valid promo code (3-24 characters).', 'error');
    els.promoCodeInput.focus();
    return;
  }

  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') {
    playSound('error');
    showToast('Promo server is unavailable right now.', 'error');
    return;
  }

  runtime.promoRedeeming = true;
  if (runtime.activeTab === 'profile') {
    renderProfileTab();
  }

  try {
    const res = await fetch(`${apiBase}/api/wallet/promo/redeem`, {
      method: 'POST',
      headers: getWalletApiHeaders(true),
      body: JSON.stringify({
        playerId: state.profile.playerId || PEER_ID,
        playerName: state.profile.name,
        code,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not redeem promo code.');
    }

    const bonus = Number(data.bonusAmount) || 0;
    if (bonus > 0) {
      syncPersistedStateFromStorage();
      state.playBalance += bonus;
      recordWalletTransaction({
        txType: 'BONUS',
        direction: 'credit',
        label: `Promo Code Redeemed (${data.code || code})`,
        amount: bonus,
        balanceAfter: state.playBalance,
      });
      saveState();
    }

    els.promoCodeInput.value = '';
    playSound('place');
    showToast(`Promo code ${data.code || code} applied: +${bonus} ETB Play Balance!`, 'success');
    renderAll();
  } catch (err) {
    playSound('error');
    showToast(err instanceof Error ? err.message : 'Unable to redeem promo code.', 'error');
  } finally {
    runtime.promoRedeeming = false;
    if (runtime.activeTab === 'profile') {
      renderProfileTab();
    }
  }
}

function toggleVoiceCallout() {
  state.profile.voiceEnabled = !state.profile.voiceEnabled;
  if (!state.profile.voiceEnabled) {
    cancelSpeechCallout();
  }
  saveState();
  renderProfileTab();
  renderSettingsModal();
}

function toggleSoundEffects() {
  state.profile.soundEnabled = !state.profile.soundEnabled;
  saveState();
  renderMuteToggleUI();
  renderProfileTab();
  renderSettingsModal();
}

function toggleAutoDaubDefault() {
  state.profile.autoDaubDefault = !state.profile.autoDaubDefault;
  runtime.room.autoDaub = state.profile.autoDaubDefault;
  saveState();
  renderProfileTab();
  renderSettingsModal();
  if (runtime.room.autoDaub) {
    syncAllCalledMarksAndAutoClaim();
  } else {
    renderLiveArena();
  }
}

function evaluateAutoMarkClaim() {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (r.phase !== 'LIVE' || cards.length === 0 || r.roundConcluded || !r.autoDaub) {
    return false;
  }
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const verification = validateBingoClaim({
      cartellaId: card.cartellaId,
      markedCells: card.marked,
      calledNumbers: r.calledNumbers,
      isBot: false,
    });
    if (verification.valid && verification.winningLine) {
      r.activeLiveCartellaId = card.cartellaId;
      handleClaimBingo({ autoClaim: true, cartellaId: card.cartellaId });
      return true;
    }
  }
  return false;
}

function applyAutoMarkForBall(calledNum) {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (r.phase !== 'LIVE' || cards.length === 0 || r.roundConcluded || !r.autoDaub) {
    return false;
  }
  if (!r.calledSet.has(calledNum)) return false;

  let matched = false;
  cards.forEach((card) => {
    const userGrid = getCartellaGrid(card.cartellaId);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        if (userGrid[row][col] === calledNum && !card.marked.has(calledNum)) {
          card.marked.add(calledNum);
          matched = true;
        }
      }
    }
  });

  if (!matched) return false;

  if (runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
    playSound('daub');
  }
  updateOneAwayAlerts({ notifyNew: true });
  renderLiveArena();
  return evaluateAutoMarkClaim();
}

function syncAllCalledMarksAndAutoClaim() {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (r.phase !== 'LIVE' || cards.length === 0 || r.roundConcluded || !r.autoDaub) {
    renderLiveArena();
    return false;
  }
  let newlyMarked = false;
  cards.forEach((card) => {
    const grid = getCartellaGrid(card.cartellaId);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const val = grid[row][col];
        if (val !== 'FREE' && r.calledSet.has(val) && !card.marked.has(val)) {
          card.marked.add(val);
          newlyMarked = true;
        }
      }
    }
  });
  if (newlyMarked && runtime.activeTab === 'game' && runtime.gameScreen === 'room') {
    playSound('daub');
  }
  updateOneAwayAlerts({ notifyNew: false });
  renderLiveArena();
  return evaluateAutoMarkClaim();
}

function lockCartellaById(id) {
  const r = runtime.room;
  if (r.phase !== 'INTERMISSION' || r.roundConcluded) {
    showToast('Wait for the 45-second intermission to lock cartellas.', 'error');
    return;
  }
  if (!id || !Number.isInteger(id) || id < 1 || id > TOTAL_CARTELLAS) {
    showToast('Select a cartella number (1–300) first.');
    return;
  }
  if (runtime.lockingCartellaIds.has(id)) {
    return;
  }
  if (hasUserLockedCartella(id)) {
    unlockCartellaById(id);
    return;
  }
  if (getUserLockedIds().length >= MAX_CARTELLAS_PER_PLAYER) {
    playSound('error');
    showToast(
      `Maximum ${MAX_CARTELLAS_PER_PLAYER} cartellas allowed per round! Tap a locked card to unlock one first.`,
      'error'
    );
    return;
  }
  if (r.takenCartellas.has(id)) {
    showToast(`Cartella #${id} is already taken. Choose another card.`, 'error');
    playSound('error');
    return;
  }

  syncPersistedStateFromStorage();
  const stake = state.selectedStake;
  const totalAvailable = getTotalPlayableBalance();
  if (totalAvailable < stake) {
    showToast(`Need ${stake} ETB total balance (Play + Win) to lock a cartella. Top up in Wallet!`, 'error');
    playSound('error');
    renderPreviewPanel();
    return;
  }

  const { fromPlay, fromWin } = computePlayWinSplit(stake);
  state.playBalance = Math.max(0, Math.round((state.playBalance - fromPlay) * 100) / 100);
  state.winBalance = Math.max(0, Math.round((state.winBalance - fromWin) * 100) / 100);
  const sourceNote =
    fromWin > 0
      ? fromPlay > 0
        ? ` (Play ${fromPlay} + Win ${fromWin})`
        : ' (Win Balance)'
      : '';
  recordWalletTransaction({
    txType: 'STAKE',
    direction: 'debit',
    label: `Stake Locked · Room #${r.roomNumber} (#${id})${sourceNote}`,
    amount: stake,
    balanceAfter: state.playBalance,
    secondaryBalanceText: `Play: ${state.playBalance} · Win: ${state.winBalance} ETB`,
  });
  saveState();

  const updatedDetails = [
    ...getUserLockedCartellas().map((c) => ({
      cartellaId: c.cartellaId,
      stake: c.stake,
      fromPlay: c.fromPlay,
      fromWin: c.fromWin,
    })),
    { cartellaId: id, stake, fromPlay, fromWin },
  ];
  setUserLockedCartellasFromDetails(updatedDetails);
  r.previewCartellaId = id;

  const authoritative = isAuthoritativeServerMode();
  const actionKey = generateIdempotencyKey(`lock-${id}`);
  if (authoritative) {
    runtime.lockingCartellaIds.add(id);
    r.pendingLocks.set(id, {
      roomNumber: r.roomNumber,
      cartellaId: id,
      stake,
      fromPlay,
      fromWin,
      actionKey,
    });
  } else if (isRoomLeader()) {
    writeSharedRoomSnapshot(true);
  }

  roomTransport.send('LOCK_CARTELLA', {
    roomNumber: r.roomNumber,
    peerId: PEER_ID,
    playerId: state.profile.playerId || PEER_ID,
    playerName: state.profile.name,
    username: state.profile.username || '',
    cartellaId: id,
    stake,
    stakeFromPlay: fromPlay,
    stakeFromWin: fromWin,
    actionKey,
  });

  if (!authoritative) {
    playSound('place');
    const count = getUserLockedIds().length;
    showToast(
      `Cartella #${id} locked (${count}/${MAX_CARTELLAS_PER_PLAYER})! Tap again to unlock.`,
      'success'
    );
  }

  renderAll();
}

function unlockCartellaById(id) {
  const r = runtime.room;
  if (r.phase !== 'INTERMISSION' || r.roundConcluded) {
    playSound('error');
    showToast('Cartellas cannot be unlocked after the live round starts.', 'error');
    return;
  }
  if (!id || !Number.isInteger(id)) return;
  if (runtime.lockingCartellaIds.has(id)) {
    return;
  }
  const entry = getUserLockedEntry(id);
  if (!entry) return;

  const stake = Number(entry.stake) || state.selectedStake;
  const refundPlay = typeof entry.fromPlay === 'number' ? Math.max(0, entry.fromPlay) : stake;
  const refundWin = typeof entry.fromWin === 'number' ? Math.max(0, entry.fromWin) : 0;
  syncPersistedStateFromStorage();
  state.playBalance = Math.round((state.playBalance + refundPlay) * 100) / 100;
  state.winBalance = Math.round((state.winBalance + refundWin) * 100) / 100;
  recordWalletTransaction({
    txType: 'REFUND',
    direction: 'credit',
    label: `Cartella Unlocked · Room #${r.roomNumber} (#${id})`,
    amount: Math.round((refundPlay + refundWin) * 100) / 100,
    balanceAfter: state.playBalance,
    secondaryBalanceText: `Play: ${state.playBalance} · Win: ${state.winBalance} ETB`,
  });
  saveState();

  const remainingDetails = getUserLockedCartellas()
    .filter((c) => c.cartellaId !== id)
    .map((c) => ({
      cartellaId: c.cartellaId,
      stake: c.stake,
      fromPlay: c.fromPlay,
      fromWin: c.fromWin,
    }));
  setUserLockedCartellasFromDetails(remainingDetails);

  const authoritative = isAuthoritativeServerMode();
  const actionKey = generateIdempotencyKey(`unlock-${id}`);
  if (authoritative) {
    runtime.lockingCartellaIds.add(id);
    r.pendingLocks.delete(id);
    r.pendingUnlocks.set(id, {
      roomNumber: r.roomNumber,
      cartellaId: id,
      stake,
      fromPlay: refundPlay,
      fromWin: refundWin,
      refunded: true,
      actionKey,
    });
  } else if (isRoomLeader()) {
    writeSharedRoomSnapshot(true);
  }

  roomTransport.send('UNLOCK_CARTELLA', {
    roomNumber: r.roomNumber,
    peerId: PEER_ID,
    playerId: state.profile.playerId || PEER_ID,
    cartellaId: id,
    actionKey,
  });

  if (!authoritative) {
    playSound('unlock');
    showToast(`Cartella #${id} unlocked and stake refunded.`, 'info');
  }

  renderAll();
}

function placeSelectedCartella() {
  const id = runtime.room.previewCartellaId;
  if (!id) {
    showToast('Select a cartella number (1–300) first.');
    return;
  }
  if (hasUserLockedCartella(id)) {
    unlockCartellaById(id);
  } else {
    lockCartellaById(id);
  }
}

function handleClaimBingo({ autoClaim = false, cartellaId = null } = {}) {
  const r = runtime.room;
  const cards = getUserLockedCartellas();
  if (r.phase !== 'LIVE' || cards.length === 0 || r.roundConcluded) return;
  if (runtime.claimingBingo) return;

  let targetCard = cartellaId
    ? getUserLockedEntry(cartellaId)
    : getPrimaryUserCartella();
  if (!targetCard) targetCard = cards[0];

  let verification = validateBingoClaim({
    cartellaId: targetCard.cartellaId,
    markedCells: targetCard.marked,
    calledNumbers: r.calledNumbers,
    isBot: false,
  });

  if (!verification.valid && !cartellaId && cards.length > 1) {
    for (let i = 0; i < cards.length; i++) {
      const candidate = cards[i];
      const check = validateBingoClaim({
        cartellaId: candidate.cartellaId,
        markedCells: candidate.marked,
        calledNumbers: r.calledNumbers,
        isBot: false,
      });
      if (check.valid && check.winningLine) {
        targetCard = candidate;
        verification = check;
        r.activeLiveCartellaId = candidate.cartellaId;
        break;
      }
    }
  }

  if (!verification.valid || !verification.winningLine) {
    if (!autoClaim) {
      playSound('error');
      if (verification.unmarkedCalledLine) {
        showToast(
          `You have a called BINGO (${verification.unmarkedCalledLine.label})! Mark all called numbers in the pattern, then tap Claim BINGO.`,
          'error'
        );
      } else {
        showToast(
          'No valid winning pattern completed yet! Complete Single Line, Two Lines, Four Corners, X-Pattern, or Full House on called numbers.',
          'error'
        );
      }
    }
    return;
  }

  const { winningLine } = verification;
  targetCard.winningLineCoords = winningLine.coords;

  if (autoClaim) {
    showToast(`Auto-Mark completed ${winningLine.label}! Claiming BINGO...`, 'success');
  }

  const grid = getCartellaGrid(targetCard.cartellaId);
  const markedIndices = Array.from(
    getMarkedCellIndices(grid, r.calledSet, targetCard.marked, r.calledNumbers)
  );

  if (isAuthoritativeServerMode()) {
    runtime.claimingBingo = true;
    renderLiveArena();
    setTimeout(() => {
      if (runtime.claimingBingo) {
        runtime.claimingBingo = false;
        if (runtime.inRoom && runtime.room.phase === 'LIVE') {
          renderLiveArena();
        }
      }
    }, 6000);
    roomTransport.send('CLAIM_BINGO', {
      roomNumber: r.roomNumber,
      playerId: state.profile.playerId || PEER_ID,
      winnerPeerId: state.profile.playerId || PEER_ID,
      playerName: state.profile.name,
      winnerName: state.profile.name,
      cartellaId: targetCard.cartellaId,
      markedCells: Array.from(targetCard.marked),
      markedIndices,
      winningLine,
    });
    if (!autoClaim) {
      showToast('Verifying BINGO claim with server...');
    }
    return;
  }

  const stakeUsed = targetCard.stake || state.selectedStake;
  const derashPrize = Math.max(
    Math.round(stakeUsed * DERASH_PAYOUT_RATE),
    getDerashAmount(stakeUsed)
  );
  const nextEndsAt = Date.now() + INTERMISSION_SECONDS * 1000;

  renderLiveArena();
  roomTransport.send('CLAIM_BINGO', {
    roomNumber: r.roomNumber,
    patternName: winningLine.patternName || winningLine.label,
    winnerPeerId: PEER_ID,
    winnerName: state.profile.name,
    cartellaId: targetCard.cartellaId,
    markedCells: Array.from(targetCard.marked),
    markedIndices,
    winningLine,
    derashPrize,
    nextIntermissionEndsAt: nextEndsAt,
  });

  concludeRoundWithWinner({
    winnerPeerId: PEER_ID,
    winnerName: state.profile.name,
    isUserWinner: true,
    cartellaId: targetCard.cartellaId,
    winningLine,
    explicitDerash: derashPrize,
    nextIntermissionEndsAt: nextEndsAt,
  });
}

function bindEvents() {
  // Unlock Web Audio API on first user gesture
  document.addEventListener('pointerdown', unlockAudioContext, { passive: true });
  document.addEventListener('keydown', unlockAudioContext, { passive: true });

  // Top header & modals
  els.brandHomeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    setGameScreen('landing');
    switchTab('game');
    renderAll();
  });

  els.openSettingsBtn.addEventListener('click', openSettingsModal);
  els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) closeSettingsModal();
  });

  els.installAppBtn.addEventListener('click', triggerPWAInstall);
  els.settingsInstallBtn.addEventListener('click', triggerPWAInstall);
  els.closeIosInstallBtn.addEventListener('click', closeIosInstallModal);
  els.iosInstallModal.addEventListener('click', (e) => {
    if (e.target === els.iosInstallModal) closeIosInstallModal();
  });

  if (els.headerMuteBtn) {
    els.headerMuteBtn.addEventListener('click', () => {
      toggleSoundEffects();
      showToast(state.profile.soundEnabled ? 'Sound & haptics enabled.' : 'Sound & haptics muted.', 'info');
    });
  }
  if (els.settingsVoiceToggle) {
    els.settingsVoiceToggle.addEventListener('click', toggleVoiceCallout);
  }
  if (els.settingsSoundToggle) {
    els.settingsSoundToggle.addEventListener('click', toggleSoundEffects);
  }
  if (els.settingsAutoDaubToggle) {
    els.settingsAutoDaubToggle.addEventListener('click', toggleAutoDaubDefault);
  }

  els.openRulesBtn.addEventListener('click', openRulesModal);
  els.closeRulesBtn.addEventListener('click', closeRulesModal);
  els.rulesModal.addEventListener('click', (e) => {
    if (e.target === els.rulesModal) closeRulesModal();
  });

  if (els.roomPatternsBtn) {
    els.roomPatternsBtn.addEventListener('click', openPatternsModal);
  }
  if (els.closePatternsModalBtn) {
    els.closePatternsModalBtn.addEventListener('click', closePatternsModal);
  }
  if (els.patternsModal) {
    els.patternsModal.addEventListener('click', (e) => {
      if (e.target === els.patternsModal) closePatternsModal();
    });
  }

  if (els.closeWinnerToastBtn) {
    els.closeWinnerToastBtn.addEventListener('click', hideWinnerToastOverlay);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSettingsModal();
      closeIosInstallModal();
      closePatternsModal();
      closeRulesModal();
      hideWinnerToastOverlay();
    }
  });

  // Bottom navigation (Smart two-step GAME button navigation + guarded ADMIN tab)
  els.navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      if (targetTab === 'admin' && !isAdminAccessAllowed()) {
        syncAdminAccessUI();
        return;
      }
      if (targetTab === 'game') {
        if (runtime.activeTab !== 'game') {
          // Step 1: Coming from a non-game tab -> bring user to Active Game/Room screen
          setGameScreen('room');
        } else if (runtime.gameScreen === 'room') {
          // Step 2: Already on Active Game/Room screen -> return to Front Welcome/Lobby screen
          setGameScreen('landing');
        } else {
          setGameScreen('landing');
        }
        switchTab('game');
        renderAll();
        return;
      }
      switchTab(targetTab);
    });
  });

  // Super Admin Panel Controls
  if (els.adminRefreshBtn) {
    els.adminRefreshBtn.addEventListener('click', () => {
      fetchAdminOverview();
    });
  }

  els.adminSubtabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isAdminAccessAllowed()) return;
      runtime.admin.subtab = btn.dataset.adminSubtab || 'requests';
      renderAdminTab();
    });
  });

  const handleAdminWalletRequestClick = (e) => {
    if (!isAdminAccessAllowed()) return;
    const btn = e.target.closest('[data-admin-wallet-decide]');
    if (!btn || btn.disabled) return;
    const decision = btn.dataset.adminWalletDecide;
    const requestId = btn.dataset.requestId;
    if (!requestId || (decision !== 'APPROVED' && decision !== 'REJECTED')) return;
    submitAdminAction(
      '/api/admin/wallet-requests/decide',
      { requestId, decision },
      `wreq:${requestId}`,
      decision === 'APPROVED' ? `Approved ${requestId}` : `Rejected ${requestId}`
    );
  };

  if (els.adminPendingDepositsList) {
    els.adminPendingDepositsList.addEventListener('click', handleAdminWalletRequestClick);
  }

  if (els.adminPendingWithdrawalsList) {
    els.adminPendingWithdrawalsList.addEventListener('click', handleAdminWalletRequestClick);
  }

  if (els.adminPendingList) {
    els.adminPendingList.addEventListener('click', (e) => {
      if (!isAdminAccessAllowed()) return;
      const btn = e.target.closest('[data-admin-decide]');
      if (!btn || btn.disabled) return;
      const decision = btn.dataset.adminDecide;
      const requestId = btn.dataset.requestId;
      if (!requestId || (decision !== 'APPROVED' && decision !== 'REJECTED')) return;
      submitAdminAction(
        '/api/admin/requests/decide',
        { requestId, decision },
        `req:${requestId}`,
        decision === 'APPROVED' ? `Approved ${requestId}` : `Rejected ${requestId}`
      );
    });
  }

  if (els.adminPlayersList) {
    els.adminPlayersList.addEventListener('click', (e) => {
      if (!isAdminAccessAllowed()) return;
      const clearFlagBtn = e.target.closest('[data-admin-clear-player-flag]');
      if (clearFlagBtn && !clearFlagBtn.disabled) {
        const playerRef = clearFlagBtn.dataset.adminClearPlayerFlag;
        if (!playerRef) return;
        submitAdminAction(
          '/api/admin/fraud/clear',
          { playerRef },
          `player:${playerRef}`,
          `Cleared suspicious flag for ${playerRef}`
        );
        return;
      }
      const grantBtn = e.target.closest('[data-admin-grant]');
      if (grantBtn && !grantBtn.disabled) {
        const playerRef = grantBtn.dataset.playerRef;
        const amount = Number(grantBtn.dataset.adminGrant);
        if (!playerRef || !Number.isInteger(amount)) return;
        submitAdminAction(
          '/api/admin/players/grant',
          { playerRef, amount },
          `player:${playerRef}`,
          `Granted +${amount} Play credits to ${playerRef}`
        );
        return;
      }
      const restrictBtn = e.target.closest('[data-admin-restrict]');
      if (restrictBtn && !restrictBtn.disabled) {
        const playerRef = restrictBtn.dataset.playerRef || restrictBtn.dataset.adminRestrict;
        if (!playerRef) return;
        submitAdminAction(
          '/api/admin/players/restrict',
          { playerRef },
          `player:${playerRef}`,
          `Updated restriction for ${playerRef}`
        );
      }
    });
  }

  if (els.adminFraudAlertsList) {
    els.adminFraudAlertsList.addEventListener('click', (e) => {
      if (!isAdminAccessAllowed()) return;
      const dismissBtn = e.target.closest('[data-admin-fraud-clear]');
      if (!dismissBtn || dismissBtn.disabled) return;
      const alertId = dismissBtn.dataset.adminFraudClear;
      if (!alertId) return;
      submitAdminAction(
        '/api/admin/fraud/clear',
        { alertId },
        `fraud:${alertId}`,
        `Dismissed alert ${alertId}`
      );
    });
  }

  async function saveAdminAppSettings(busyKey, toastMessage) {
    if (!isAdminAccessAllowed()) return;
    const nextSettings = sanitizeClientAppSettings(
      {
        botTargetCartellas: els.adminCfgBotTarget?.value,
        registrationBonus: els.adminCfgRegBonus?.value,
        inviteBonus: els.adminCfgInviteBonus?.value,
        firstDepositBonusPercent: els.adminCfgFirstDepositPct?.value,
        minDeposit: els.adminCfgMinDeposit?.value,
        maxDeposit: els.adminCfgMaxDeposit?.value,
        minWithdraw: els.adminCfgMinWithdraw?.value,
        maxWithdraw: els.adminCfgMaxWithdraw?.value,
        requireFirstApprovedDeposit: els.adminCfgRequireFirstDeposit
          ? Boolean(els.adminCfgRequireFirstDeposit.checked)
          : undefined,
        officialChannelUrl: els.adminCfgChannelUrl?.value,
        supportUsername: els.adminCfgSupportUser?.value,
        welcomeMessage: els.adminCfgWelcomeMsg?.value,
        registrationCompleteMessage: els.adminCfgRegCompleteMsg?.value,
        shareDescription: els.adminCfgShareDesc?.value,
        paymentAccounts: {
          telebirr: {
            accountHolderName: els.adminPayTelebirrHolder?.value,
            accountNumber: els.adminPayTelebirrNumber?.value,
            instructions: els.adminPayTelebirrInstructions?.value,
          },
          cbe: {
            accountHolderName: els.adminPayCbeHolder?.value,
            accountNumber: els.adminPayCbeNumber?.value,
            instructions: els.adminPayCbeInstructions?.value,
          },
          cbe_birr: {
            accountHolderName: els.adminPayCbeBirrHolder?.value,
            accountNumber: els.adminPayCbeBirrNumber?.value,
            instructions: els.adminPayCbeBirrInstructions?.value,
          },
          awash: {
            accountHolderName: els.adminPayAwashHolder?.value,
            accountNumber: els.adminPayAwashNumber?.value,
            instructions: els.adminPayAwashInstructions?.value,
          },
        },
      },
      runtime.appSettings
    );
    runtime.appSettings = nextSettings;
    await submitAdminAction('/api/admin/settings', { settings: nextSettings }, busyKey, toastMessage);
    renderAll();
  }

  if (els.adminSettingsForm) {
    els.adminSettingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveAdminAppSettings('settings:save', 'Limits & room settings updated!');
    });
  }

  if (els.adminCfgRequireFirstDeposit) {
    els.adminCfgRequireFirstDeposit.addEventListener('change', async () => {
      const enabled = Boolean(els.adminCfgRequireFirstDeposit.checked);
      await saveAdminAppSettings(
        'settings:first-deposit-rule',
        enabled
          ? 'First Approved Deposit rule enabled!'
          : 'First Approved Deposit rule disabled!'
      );
    });
  }

  if (els.adminBotMessagesForm) {
    els.adminBotMessagesForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveAdminAppSettings('settings:botmsg', 'Bot messages & links updated!');
    });
  }

  if (els.adminPaymentAccountsForm) {
    els.adminPaymentAccountsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveAdminAppSettings(
        'settings:payment-accounts',
        'Deposit accounts & share caption updated!'
      );
    });
  }

  if (els.adminPromoForm) {
    els.adminPromoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isAdminAccessAllowed()) return;
      const rawCode = (els.adminPromoCodeInput?.value || '').trim().toUpperCase();
      const bonusAmount = Number(els.adminPromoBonusInput?.value || 50);
      const maxUses = Number(els.adminPromoMaxUsesInput?.value || 100);
      if (!/^[A-Z0-9_-]{3,24}$/.test(rawCode)) {
        playSound('error');
        showToast('Enter a promo code (3-24 letters/numbers).', 'error');
        els.adminPromoCodeInput?.focus();
        return;
      }
      await submitAdminAction(
        '/api/admin/promo/create',
        { code: rawCode, bonusAmount, maxUses },
        `promo:${rawCode}`,
        `Promo ${rawCode} (+${bonusAmount} ETB) saved!`
      );
      if (els.adminPromoCodeInput) els.adminPromoCodeInput.value = '';
    });
  }

  if (els.adminPromoList) {
    els.adminPromoList.addEventListener('click', (e) => {
      if (!isAdminAccessAllowed()) return;
      const toggleBtn = e.target.closest('[data-admin-promo-toggle]');
      if (!toggleBtn || toggleBtn.disabled) return;
      const code = toggleBtn.dataset.adminPromoToggle;
      if (!code) return;
      submitAdminAction(
        '/api/admin/promo/toggle',
        { code },
        `promo:${code}`,
        `Updated promo ${code}`
      );
    });
  }

  // Lobby Stake Chips & PLAY button
  els.stakeChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.selectedStake = Number(chip.dataset.stake);
      saveState();
      renderLobby();
      if (runtime.inRoom) renderPreviewPanel();
    });
  });

  els.playCtaBtn.addEventListener('click', () => {
    setGameScreen('room');
    switchTab('game');
    renderAll();
  });

  els.backToLobbyBtn.addEventListener('click', () => {
    setGameScreen('landing');
    renderAll();
  });

  els.refreshRoomBtn.addEventListener('click', () => {
    roomTransport.send('HELLO', {});
    if (!isAuthoritativeServerMode()) {
      const snap = readSharedRoomSnapshot();
      if (snap && Date.now() - snap.leaderHeartbeatAt < 4000) {
        applySharedRoomSnapshot(snap);
      }
    }
    renderAll();
    showToast(`Room #${runtime.room.roomNumber} synced · ${getTotalRoomPlayers()} / ${MAX_ROOM_PLAYERS} players`);
  });

  // Intermission Search & Random Available
  els.cartellaSearchInput.addEventListener('input', (e) => {
    const val = e.target.value.replace(/\D/g, '');
    e.target.value = val;
    runtime.searchQuery = val;
    els.clearSearchBtn.classList.toggle('hidden', !val);

    const parsed = Number(val);
    if (parsed >= 1 && parsed <= TOTAL_CARTELLAS) {
      runtime.room.previewCartellaId = parsed;
      renderPreviewPanel();
    }
    renderCartellaNumberGrid();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    runtime.searchQuery = '';
    els.cartellaSearchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');
    renderCartellaNumberGrid();
  });

  els.randomPreviewBtn.addEventListener('click', () => {
    const id = pickAvailableCartellaId();
    runtime.room.previewCartellaId = id;
    runtime.searchQuery = '';
    els.cartellaSearchInput.value = '';
    els.clearSearchBtn.classList.add('hidden');
    renderCartellaNumberGrid();
    renderPreviewPanel();

    const targetBtn = els.cartellaNumberGrid.querySelector(`[data-cartella-id="${id}"]`);
    if (targetBtn) {
      targetBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });

  if (els.lockedStripChips) {
    els.lockedStripChips.addEventListener('click', (e) => {
      const unlockBtn = e.target.closest('[data-unlock-card]');
      if (unlockBtn && !unlockBtn.disabled) {
        const cardId = Number(unlockBtn.dataset.unlockCard);
        if (Number.isInteger(cardId)) {
          unlockCartellaById(cardId);
        }
        return;
      }
      const previewBtn = e.target.closest('[data-preview-card]');
      if (previewBtn) {
        const cardId = Number(previewBtn.dataset.previewCard);
        if (Number.isInteger(cardId)) {
          runtime.room.previewCartellaId = cardId;
          renderLockedCartellasStrip();
          renderCartellaNumberGrid();
          renderPreviewPanel();
        }
      }
    });
  }

  els.cartellaNumberGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.cartella-num-btn');
    if (!btn || btn.disabled) return;
    const id = Number(btn.dataset.cartellaId);
    if (!Number.isInteger(id)) return;
    if (runtime.lockingCartellaIds.has(id)) return;

    if (hasUserLockedCartella(id)) {
      unlockCartellaById(id);
      return;
    }
    if (runtime.room.takenCartellas.has(id)) {
      playSound('error');
      showToast(`Cartella #${id} is already taken for this round.`, 'error');
      return;
    }
    runtime.room.previewCartellaId = id;
    lockCartellaById(id);
  });

  els.placeCartellaBtn.addEventListener('click', placeSelectedCartella);
  els.inlineTopUpBtn.addEventListener('click', () => {
    switchTab('wallet');
    setWalletTransferMode('deposit', true);
  });

  // Live Quick Reactions
  els.reactionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sendQuickReaction(btn.dataset.reaction);
    });
  });

  // Live Arena Controls
  els.liveAutoDaubBtn.addEventListener('click', () => {
    const r = runtime.room;
    r.autoDaub = !r.autoDaub;
    if (r.autoDaub) {
      syncAllCalledMarksAndAutoClaim();
    } else {
      renderLiveArena();
    }
  });

  els.liveBingoGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('.bingo-cell');
    if (!cell || cell.disabled || cell.classList.contains('is-free')) return;
    const r = runtime.room;
    const boardContainer = cell.closest('[data-cartella-id]');
    const clickedCardId = Number(boardContainer?.dataset.cartellaId);
    const card = Number.isInteger(clickedCardId)
      ? getUserLockedEntry(clickedCardId)
      : getPrimaryUserCartella();
    if (r.phase !== 'LIVE' || !card || r.roundConcluded) return;

    r.activeLiveCartellaId = card.cartellaId;
    const val = Number(cell.dataset.val);
    if (!r.calledSet.has(val)) {
      playSound('error');
      showToast(`${formatBall(val)} has not been called yet.`, 'error');
      return;
    }

    if (card.marked.has(val)) {
      card.marked.delete(val);
    } else {
      card.marked.add(val);
      playSound('daub');
    }
    updateOneAwayAlerts({ notifyNew: false });
    renderLiveArena();
    if (r.autoDaub) {
      evaluateAutoMarkClaim();
    }
  });

  els.claimBingoBtn.addEventListener('click', () => handleClaimBingo({ autoClaim: false }));

  // History Filters
  els.historyFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      runtime.historyFilter = btn.dataset.historyFilter;
      renderHistoryTab();
    });
  });

  // Wallet Deposit & Withdraw Controls
  els.walletShortcutBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setWalletTransferMode(btn.dataset.walletShortcut, true);
    });
  });

  if (els.closeWalletModalBtn) {
    els.closeWalletModalBtn.addEventListener('click', () => {
      if (els.walletTransferModal) els.walletTransferModal.classList.add('hidden');
    });
  }
  if (els.walletTransferModal) {
    els.walletTransferModal.addEventListener('click', (e) => {
      if (e.target === els.walletTransferModal) {
        els.walletTransferModal.classList.add('hidden');
      }
    });
  }
  if (els.paymentOptionsList) {
    els.paymentOptionsList.addEventListener('click', (e) => {
      const card = e.target.closest('[data-select-payment-method]');
      if (!card) return;
      const methodId = card.dataset.selectPaymentMethod;
      setPaymentMethod(methodId);
      runtime.walletStep = 'form';
      renderTransferPanel();
      if (els.transferAmountInput) els.transferAmountInput.focus();
    });
  }
  if (els.transferBackToMethodsBtn) {
    els.transferBackToMethodsBtn.addEventListener('click', () => {
      runtime.walletStep = 'methods';
      renderTransferPanel();
    });
  }
  if (els.walletSosBtn) {
    els.walletSosBtn.addEventListener('click', () => {
      const url = getSupportUrl();
      if (url) {
        window.open(url, '_blank');
      } else {
        showToast('Contact support via Telegram @FOXBINGO_bot', 'info');
      }
    });
  }

  els.transferModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setWalletTransferMode(btn.dataset.transferMode, false);
    });
  });

  els.paymentMethodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setPaymentMethod(btn.dataset.paymentMethod);
    });
  });

  if (els.transferMethodGuide) {
    els.transferMethodGuide.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('.copy-account-btn');
      if (!copyBtn) return;
      const accountToCopy = copyBtn.dataset.copyAccount || '';
      if (!accountToCopy) return;
      const copied = await copyTextToClipboard(accountToCopy);
      if (copied) {
        copyBtn.textContent = 'Copied!';
        copyBtn.classList.add('is-copied');
        showToast('Account number copied!', 'success');
        setTimeout(() => {
          if (copyBtn.isConnected) {
            copyBtn.textContent = 'Copy';
            copyBtn.classList.remove('is-copied');
          }
        }, 1800);
      } else {
        showToast('Unable to copy automatically — please copy the number manually.', 'error');
      }
    });
  }

  els.amountPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      runtime.withdrawFirstDepositErrorVisible = false;
      els.transferAmountInput.value = btn.dataset.transferAmount;
      renderTransferPanel();
    });
  });

  els.transferAmountInput.addEventListener('input', () => {
    runtime.withdrawFirstDepositErrorVisible = false;
    renderTransferPanel();
  });

  els.transferAccountInput.addEventListener('input', () => {
    if (runtime.withdrawFirstDepositErrorVisible) {
      runtime.withdrawFirstDepositErrorVisible = false;
      renderTransferPanel();
    }
  });

  els.transferReferenceInput.addEventListener('input', () => {
    if (runtime.withdrawFirstDepositErrorVisible) {
      runtime.withdrawFirstDepositErrorVisible = false;
      renderTransferPanel();
    }
  });

  els.walletTransferForm.addEventListener('submit', handleTransferSubmit);

  if (els.withdrawGoDepositBtn) {
    els.withdrawGoDepositBtn.addEventListener('click', () => {
      setWalletTransferMode('deposit', true);
    });
  }

  if (els.promoCodeForm) {
    els.promoCodeForm.addEventListener('submit', handlePromoRedeemSubmit);
  }

  // Profile Controls
  if (els.profileForm) {
    els.profileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const cleaned = els.playerNameInput ? els.playerNameInput.value.trim() : '';
      if (!cleaned) {
        showToast('Please enter a valid display name.', 'error');
        return;
      }
      state.profile.name = cleaned;
      state.profile.customNameEdited = true;
      saveState();
      syncPlayerProfileWithServer();
      showToast('Profile saved!', 'success');
      renderAll();
    });
  }

  if (Array.isArray(els.languageSwitcherBtns)) {
    els.languageSwitcherBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = normalizeLanguageCode(btn.dataset.lang || '');
        if (!nextLang || state.profile.lang === nextLang) return;
        state.profile.lang = nextLang;
        saveState();
        applyTranslations();
        renderAll();
        syncPlayerProfileWithServer({ language: nextLang });
        showToast(
          nextLang === 'om'
            ? 'Afaan Oromoo filatameera.'
            : nextLang === 'am'
              ? 'ቋንቋ ወደ አማርኛ ተቀይሯል።'
              : 'Language switched to English.',
          'success'
        );
      });
    });
  }

  if (els.profileReferralInput) {
    els.profileReferralInput.addEventListener('click', () => {
      els.profileReferralInput.select();
    });
  }

  if (els.copyReferralLinkBtn) {
    els.copyReferralLinkBtn.addEventListener('click', async () => {
      const formattedShare = getFormattedShareMessage();
      const copied = await copyTextToClipboard(formattedShare);
      if (copied) {
        els.copyReferralLinkBtn.textContent = 'COPIED ✓';
        showToast('Invite message & referral link copied!', 'success');
        setTimeout(() => {
          if (els.copyReferralLinkBtn && els.copyReferralLinkBtn.isConnected) {
            els.copyReferralLinkBtn.textContent = t('profile.copy');
          }
        }, 1800);
      } else {
        showToast('Unable to copy automatically — please copy the link.', 'error');
      }
    });
  }

  if (Array.isArray(els.avatarIconBtns)) {
    els.avatarIconBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.profile.avatarIcon = btn.dataset.avatarIcon || 'initial';
        saveState();
        renderProfileTab();
        if (runtime.activeTab === 'scores') renderScoresTab();
      });
    });
  }

  if (els.shareReferralLinkBtn) {
    els.shareReferralLinkBtn.addEventListener('click', async () => {
      const link = getReferralLink();
      const shareDesc = (
        runtime.appSettings?.shareDescription || DEFAULT_SHARE_DESCRIPTION
      ).trim();
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(shareDesc)}`;
      const tg = getTelegramWebApp();
      if (tg && typeof tg.openTelegramLink === 'function') {
        try {
          tg.openTelegramLink(shareUrl);
          return;
        } catch {
          // Fallback below
        }
      }
      const copied = await copyTextToClipboard(getFormattedShareMessage());
      showToast(
        copied ? 'Invite message & link copied to clipboard!' : 'Share your invite link from above.',
        copied ? 'success' : 'info'
      );
    });
  }

  els.avatarIconBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.profile.avatarIcon = btn.dataset.avatarIcon || 'initial';
      saveState();
      renderProfileTab();
      if (runtime.activeTab === 'scores') renderScoresTab();
    });
  });

  els.avatarColorDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      state.profile.avatarColor = dot.dataset.color;
      saveState();
      renderProfileTab();
      if (runtime.activeTab === 'scores') renderScoresTab();
      if (runtime.inRoom) renderRoomView();
    });
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      syncPersistedStateFromStorage();
      renderAll();
    }
  });

  window.addEventListener('beforeunload', () => {
    cancelSpeechCallout();
    roomTransport.send('PEER_LEAVE', { peerId: PEER_ID });
    roomTransport.disconnect();
  });
}

/* --------------------------------------------------------------------------
   PWA Installability, Offline Status & Service Worker
   -------------------------------------------------------------------------- */

const pwaState = {
  deferredPrompt: null,
  isInstalled: false,
  isIOS: false,
};

function isRunningStandalone() {
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    /** @type {{ standalone?: boolean }} */ (window.navigator).standalone === true
  );
}

function updatePWAInstallUI() {
  pwaState.isInstalled = isRunningStandalone();
  const canShowInstall =
    !pwaState.isInstalled && (Boolean(pwaState.deferredPrompt) || pwaState.isIOS);

  if (els.installAppBtn) {
    els.installAppBtn.classList.toggle('hidden', !canShowInstall);
    els.installAppBtn.textContent = pwaState.isIOS && !pwaState.deferredPrompt ? 'Add App' : 'Install';
  }
  if (els.settingsInstallRow) {
    els.settingsInstallRow.classList.toggle('hidden', !canShowInstall);
  }
  if (els.settingsInstallBtn) {
    els.settingsInstallBtn.textContent =
      pwaState.isIOS && !pwaState.deferredPrompt ? 'How to Install' : 'Install';
  }
}

async function triggerPWAInstall() {
  if (pwaState.deferredPrompt) {
    try {
      await pwaState.deferredPrompt.prompt();
      const choice = await pwaState.deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        pwaState.isInstalled = true;
        pwaState.deferredPrompt = null;
        showToast('FOXBINGO installed!', 'success');
      }
    } catch {
      // Ignore user-cancelled or unsupported prompt errors
    }
    updatePWAInstallUI();
    return;
  }
  if (pwaState.isIOS && !pwaState.isInstalled) {
    closeSettingsModal();
    openIosInstallModal();
  }
}

function updateOnlineStatus(showToastChange = false) {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (els.offlineBanner) {
    els.offlineBanner.classList.toggle('hidden', isOnline);
  }
  if (showToastChange) {
    showToast(
      isOnline ? 'Connection restored.' : 'Offline mode active — local cache enabled.',
      isOnline ? 'success' : 'info'
    );
  }
}

function setupPWA() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  pwaState.isIOS = /iphone|ipad|ipod/.test(ua);
  updatePWAInstallUI();
  updateOnlineStatus(false);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pwaState.deferredPrompt = e;
    updatePWAInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    pwaState.isInstalled = true;
    pwaState.deferredPrompt = null;
    updatePWAInstallUI();
  });

  window.addEventListener('online', () => updateOnlineStatus(true));
  window.addEventListener('offline', () => updateOnlineStatus(true));

  const isHttpProtocol =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');

  if (isHttpProtocol && 'serviceWorker' in navigator) {
    const registerSW = () => {
      navigator.serviceWorker
        .register('./service-worker.js')
        .then((reg) => {
          if (reg && typeof reg.update === 'function') {
            reg.update().catch(() => undefined);
          }
        })
        .catch(() => {
          // Ignore service worker registration errors in restricted previews
        });
    };
    if (document.readyState === 'complete') {
      registerSW();
    } else {
      window.addEventListener('load', registerSW);
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* --------------------------------------------------------------------------
   Telegram Mini App SDK Integration
   -------------------------------------------------------------------------- */

function syncTelegramViewportAndInsets(tg) {
  if (!tg || typeof document === 'undefined') return;
  const rootStyle = document.documentElement.style;

  if (typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 0) {
    rootStyle.setProperty('--tg-viewport-stable-height', `${tg.viewportStableHeight}px`);
  }

  const safeTop = Number(tg.safeAreaInset?.top || 0);
  const safeBottom = Number(tg.safeAreaInset?.bottom || 0);
  const contentTop = Number(tg.contentSafeAreaInset?.top || 0);
  const contentBottom = Number(tg.contentSafeAreaInset?.bottom || 0);

  if (safeTop > 0) rootStyle.setProperty('--tg-safe-area-inset-top', `${safeTop}px`);
  if (safeBottom > 0) rootStyle.setProperty('--tg-safe-area-inset-bottom', `${safeBottom}px`);
  if (contentTop > 0) rootStyle.setProperty('--tg-content-safe-area-inset-top', `${contentTop}px`);
  if (contentBottom > 0) {
    rootStyle.setProperty('--tg-content-safe-area-inset-bottom', `${contentBottom}px`);
  }
}

function setupTelegramMiniApp() {
  const tg = getTelegramWebApp();
  if (!tg) return;

  try {
    if (typeof tg.ready === 'function') tg.ready();
    if (typeof tg.expand === 'function') tg.expand();
    if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
    if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor(TELEGRAM_THEME_COLOR);
    if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(TELEGRAM_THEME_COLOR);
    if (typeof tg.setBottomBarColor === 'function') tg.setBottomBarColor(TELEGRAM_THEME_COLOR);
  } catch {
    // Ignore unsupported Telegram WebApp client methods
  }

  syncTelegramViewportAndInsets(tg);

  if (typeof tg.onEvent === 'function') {
    const onMetricsChanged = () => syncTelegramViewportAndInsets(tg);
    try {
      tg.onEvent('viewportChanged', onMetricsChanged);
      tg.onEvent('safeAreaChanged', onMetricsChanged);
      tg.onEvent('contentSafeAreaChanged', onMetricsChanged);
    } catch {
      // Ignore event subscription errors on older Telegram clients
    }
  }

  const liveTgProfile = getTelegramUserProfile(tg);
  if (liveTgProfile) {
    state.profile.playerId = liveTgProfile.playerId;
    state.profile.telegramId = liveTgProfile.telegramId;
    if (liveTgProfile.username) {
      state.profile.username = liveTgProfile.username;
    }
    if (!state.profile.customNameEdited || state.profile.name === 'You') {
      state.profile.name = liveTgProfile.displayName;
    }
    if (!launchParams.lang && !localStorage.getItem(STORAGE_KEY)) {
      const detectedLang = normalizeLanguageCode(liveTgProfile.languageCode || '');
      if (detectedLang) {
        state.profile.lang = detectedLang;
      }
    }
    saveState();
  }
}

/* --------------------------------------------------------------------------
   Boot Application
   -------------------------------------------------------------------------- */

function warmBackendApiHealth() {
  const apiBase = getAdminApiBaseUrl();
  if (!apiBase || typeof fetch !== 'function') return;
  fetch(`${apiBase}/api/server-status`, {
    method: 'GET',
    mode: 'cors',
    cache: 'no-store',
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || typeof data !== 'object') return;
      if (typeof data.botUsername === 'string' && data.botUsername.trim()) {
        runtime.botUsername = data.botUsername.trim().replace(/^@+/, '');
      }
      if (typeof data.supportUrl === 'string' && data.supportUrl.trim()) {
        runtime.supportUrl = data.supportUrl.trim();
      }
      if (data.appSettings && typeof data.appSettings === 'object') {
        runtime.appSettings = sanitizeClientAppSettings(data.appSettings, runtime.appSettings);
      }
      updateSupportLinkUI();
      if (runtime.activeTab === 'profile') {
        renderProfileTab();
      } else if (runtime.activeTab === 'wallet') {
        renderTransferPanel();
      }
    })
    .catch(() => {
      // Ignore transient wakeup or offline errors; WebSocket reconnect handles retries
    });
}

function init() {
  setupTelegramMiniApp();
  syncAdminAccessUI();
  applyTranslations();
  updateSupportLinkUI();
  renderPatternShapeCards(els.rulesPatternShapesStrip);
  renderPatternShapeCards(els.patternsModalShapesStrip);
  warmBackendApiHealth();
  const profileSyncPromise = syncPlayerProfileWithServer();
  const adminSessionPromise = checkAdminSession();
  const walletSyncPromise = syncPlayerWalletRequests();

  Promise.allSettled([profileSyncPromise, walletSyncPromise]).finally(() => {
    dismissInitialSkeleton();
  });
  setTimeout(dismissInitialSkeleton, 1600);

  roomTransport.connect();
  const existingSnap = readSharedRoomSnapshot();
  if (existingSnap && Date.now() - (existingSnap.leaderHeartbeatAt || 0) < 4000) {
    applySharedRoomSnapshot(existingSnap);
  } else {
    startNewIntermission(false, true);
  }

  bindEvents();
  setupPWA();
  startRoomHeartbeat();
  roomTransport.send('HELLO', {});
  if (launchParams.tab && launchParams.tab !== 'admin') {
    switchTab(launchParams.tab);
  } else if (launchParams.tab === 'admin' && adminSessionPromise && typeof adminSessionPromise.then === 'function') {
    adminSessionPromise.then((authorized) => {
      if (authorized) {
        switchTab('admin');
      }
    });
  }
  renderAll();
}

init();
