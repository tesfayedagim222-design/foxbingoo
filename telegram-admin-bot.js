import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ============================================================================
// Public HTTPS Mini App URL Configuration
// Set your public https:// URL below (or via PUBLIC_HTTPS_URL / WEBAPP_URL env).
// Telegram web_app buttons are attached automatically only when a valid
// https:// URL is configured here or in the environment.
// ============================================================================
export const PUBLIC_HTTPS_URL = '';
export const WEBAPP_URL = PUBLIC_HTTPS_URL;

const BLOCKED_BOT_WEBAPP_DOMAINS = [
  'google.com',
  'bing.com',
  'yahoo.com',
  'duckduckgo.com',
];

export function sanitizePublicHttpsUrl(rawUrl, depth = 0) {
  if (typeof rawUrl !== 'string' || depth > 2) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('MY_')) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const lower = parsed.hostname.toLowerCase();

  // Safely unwrap Google /url?q=... redirect links copied from Google docs/search/chat
  if ((lower === 'www.google.com' || lower === 'google.com') && parsed.pathname === '/url') {
    const inner = parsed.searchParams.get('q') || parsed.searchParams.get('url');
    return inner ? sanitizePublicHttpsUrl(inner, depth + 1) : null;
  }

  if (
    !lower ||
    !lower.includes('.') ||
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('127.') ||
    lower.startsWith('10.') ||
    lower.startsWith('169.254.') ||
    lower.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(lower) ||
    /^ais-dev-.*\.run\.app$/i.test(lower)
  ) {
    return null;
  }
  for (const blocked of BLOCKED_BOT_WEBAPP_DOMAINS) {
    if (lower === blocked || lower.endsWith(`.${blocked}`)) {
      return null;
    }
  }
  return parsed.origin;
}

const MIN_REQUEST_CREDITS = 10;
const MAX_REQUEST_CREDITS = 5000;
const MAX_PENDING_PER_PLAYER = 3;
const PAGE_SIZE = 5;
const INITIAL_DEMO_CREDITS = 0;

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

function sanitizeIntBound(raw, fallback, min, max) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.round(n);
  return Math.max(min, Math.min(max, rounded));
}

function sanitizeBotMessageText(raw, fallback, maxLen = 1000) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeOfficialChannelUrl(raw, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^@[a-zA-Z0-9_]{3,32}$/.test(trimmed)) {
    trimmed = `https://t.me/${trimmed.slice(1)}`;
  } else if (/^t\.me\/[a-zA-Z0-9_+]{3,64}$/i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    return parsed.toString().slice(0, 200);
  } catch {
    return fallback;
  }
}

function sanitizeSupportUsername(raw, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@+/, '');
  if (!trimmed) return '';
  const cleaned = trimmed.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
  if (cleaned.length < 3) return fallback;
  return `@${cleaned}`;
}

function formatBotTemplateMessage(template, settings, playerName = 'Player') {
  const raw = typeof template === 'string' ? template : '';
  return raw
    .replace(/\{welcomeBonus\}/gi, String(settings.registrationBonus ?? 20))
    .replace(/\{inviteBonus\}/gi, String(settings.inviteBonus ?? 10))
    .replace(/\{name\}/gi, String(playerName || 'Player'))
    .replace(/\{channelUrl\}/gi, String(settings.officialChannelUrl || ''))
    .replace(/\{supportUsername\}/gi, String(settings.supportUsername || ''))
    .trim();
}

function sanitizePaymentAccountConfig(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fb = fallback || {
    accountHolderName: 'FOXBINGO Official',
    accountNumber: '',
    instructions: '',
  };
  return {
    accountHolderName: sanitizeBotMessageText(src.accountHolderName, fb.accountHolderName, 60),
    accountNumber: sanitizeTextField(src.accountNumber, fb.accountNumber, 40),
    instructions: sanitizeBotMessageText(src.instructions, fb.instructions, 260),
  };
}

function sanitizePaymentAccounts(raw, base = DEFAULT_PAYMENT_ACCOUNTS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const baseObj = base && typeof base === 'object' ? base : DEFAULT_PAYMENT_ACCOUNTS;
  return {
    telebirr: sanitizePaymentAccountConfig(
      src.telebirr,
      baseObj.telebirr || DEFAULT_PAYMENT_ACCOUNTS.telebirr
    ),
    cbe: sanitizePaymentAccountConfig(src.cbe, baseObj.cbe || DEFAULT_PAYMENT_ACCOUNTS.cbe),
    cbe_birr: sanitizePaymentAccountConfig(
      src.cbe_birr,
      baseObj.cbe_birr || DEFAULT_PAYMENT_ACCOUNTS.cbe_birr
    ),
    awash: sanitizePaymentAccountConfig(
      src.awash,
      baseObj.awash || DEFAULT_PAYMENT_ACCOUNTS.awash
    ),
  };
}

function sanitizeAppSettings(raw, base = DEFAULT_APP_SETTINGS) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const minDeposit = sanitizeIntBound(src.minDeposit, base.minDeposit, 1, 100000);
  const maxDeposit = Math.max(
    minDeposit,
    sanitizeIntBound(src.maxDeposit, base.maxDeposit, 1, 1000000)
  );
  const minWithdraw = sanitizeIntBound(src.minWithdraw, base.minWithdraw, 1, 100000);
  const maxWithdraw = Math.max(
    minWithdraw,
    sanitizeIntBound(src.maxWithdraw, base.maxWithdraw, 1, 1000000)
  );
  return {
    registrationBonus: sanitizeIntBound(src.registrationBonus, base.registrationBonus, 0, 5000),
    inviteBonus: sanitizeIntBound(src.inviteBonus, base.inviteBonus, 0, 5000),
    firstDepositBonusPercent: sanitizeIntBound(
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
    minWinToPlayTransfer: sanitizeIntBound(
      src.minWinToPlayTransfer,
      base.minWinToPlayTransfer ?? 10,
      1,
      10000
    ),
    botTargetCartellas: sanitizeIntBound(
      src.botTargetCartellas,
      base.botTargetCartellas ?? 55,
      0,
      250
    ),
    welcomeMessage: sanitizeBotMessageText(
      src.welcomeMessage,
      base.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
      1000
    ),
    registrationCompleteMessage: sanitizeBotMessageText(
      src.registrationCompleteMessage,
      base.registrationCompleteMessage || DEFAULT_REG_COMPLETE_MESSAGE,
      1000
    ),
    officialChannelUrl:
      src.officialChannelUrl !== undefined
        ? sanitizeOfficialChannelUrl(src.officialChannelUrl, base.officialChannelUrl || '')
        : base.officialChannelUrl || '',
    supportUsername:
      src.supportUsername !== undefined
        ? sanitizeSupportUsername(src.supportUsername, base.supportUsername || '')
        : base.supportUsername || '',
    shareDescription: sanitizeBotMessageText(
      src.shareDescription,
      base.shareDescription || DEFAULT_SHARE_DESCRIPTION,
      360
    ),
    paymentAccounts: sanitizePaymentAccounts(
      src.paymentAccounts,
      base.paymentAccounts || DEFAULT_PAYMENT_ACCOUNTS
    ),
  };
}

function canonicalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return '';
  if (digits.startsWith('251') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }
  if (digits.length === 9 && (digits.startsWith('9') || digits.startsWith('7'))) {
    return `0${digits}`;
  }
  return digits.slice(0, 18);
}

function normalizeDepositRef(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/[\s\-_]+/g, '');
}

function normalizeNumericTelegramId(raw) {
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) {
    return String(raw);
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d{4,20}$/.test(trimmed)) return null;
  return trimmed;
}

export function getConfiguredAdminTelegramIds() {
  const rawCombined = [
    process.env.ADMIN_TELEGRAM_IDS || '',
    process.env.ADMIN_TELEGRAM_ID || '',
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(',');

  const seen = new Set();
  for (const token of rawCombined.split(/[\s,;]+/)) {
    const normalized = normalizeNumericTelegramId(token);
    if (normalized) {
      seen.add(normalized);
    }
  }
  return Array.from(seen);
}

export function getConfiguredAdminTelegramId() {
  const ids = getConfiguredAdminTelegramIds();
  return ids.length > 0 ? ids[0] : null;
}

export function isAdminTelegramConfigured() {
  return getConfiguredAdminTelegramIds().length > 0;
}

export function isAuthorizedSuperAdmin(telegramUserId, fromObj = null) {
  if (fromObj && fromObj.is_bot === true) return false;
  const configuredAdminIds = getConfiguredAdminTelegramIds();
  if (configuredAdminIds.length === 0) return false;
  const candidateId = normalizeNumericTelegramId(telegramUserId);
  if (!candidateId) return false;
  return configuredAdminIds.includes(candidateId);
}

function formatUtcTimestamp(isoOrMs) {
  const date = isoOrMs ? new Date(isoOrMs) : new Date();
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function sanitizeTextField(raw, fallback = '', maxLen = 40) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function formatUsernameDisplay(username, displayName) {
  const cleanUser = sanitizeTextField(username, '', 32).replace(/^@+/, '');
  if (cleanUser) return `@${cleanUser}`;
  const cleanName = sanitizeTextField(displayName, '', 32);
  return cleanName || 'No username';
}

function createDefaultStoreState() {
  return {
    nextRequestSeq: 1001,
    nextWalletRequestSeq: 2001,
    nextPlayerRefSeq: 1,
    nextFraudAlertSeq: 1,
    settings: { ...DEFAULT_APP_SETTINGS },
    requests: [],
    walletRequests: [],
    promoCodes: [],
    fraudAlerts: [],
    players: {},
    gameStats: {
      totalRoundsCompleted: 0,
      totalBallsDrawn: 0,
      totalCartellasLocked: 0,
      totalStakesVirtualCredits: 0,
      totalDerashAwarded: 0,
      humanWins: 0,
      botWins: 0,
      recentWinners: [],
    },
  };
}

export function createBotAdminService(options = {}) {
  const {
    stateFilePath = path.resolve(process.cwd(), 'data', 'dil-bingo-bot-state.json'),
    getRoomSnapshot = () => ({
      roomNumber: 104,
      phase: 'INTERMISSION',
      secondsLeft: 45,
      playersCount: 0,
      humanPlayersCount: 0,
      maxPlayers: 300,
      derash: 0,
      hostMode: 'local',
      platform: 'local',
      publicUrl: null,
    }),
    getRoomStatusMessage = () => 'DIL BINGO Room Status unavailable.',
    pushPlayerCreditsWs = () => false,
    pushPlayerWalletDecisionWs = () => false,
    pushPlayerRestrictionWs = () => {},
    telegramPushSender = null,
  } = options;

  const idempotencyCache = new Map();

  function getCachedIdempotentResult(scope, playerId, idempotencyKey) {
    if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) return null;
    const cleanKey = `${scope}:${playerId}:${idempotencyKey.trim().slice(0, 80)}`;
    const now = Date.now();
    for (const [k, entry] of idempotencyCache.entries()) {
      if (entry.expiresAt <= now) {
        idempotencyCache.delete(k);
      }
    }
    const hit = idempotencyCache.get(cleanKey);
    return hit ? { ...hit.result, idempotentReplay: true } : null;
  }

  function setCachedIdempotentResult(scope, playerId, idempotencyKey, result) {
    if (!result || !result.ok) return;
    if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) return;
    const cleanKey = `${scope}:${playerId}:${idempotencyKey.trim().slice(0, 80)}`;
    idempotencyCache.set(cleanKey, {
      expiresAt: Date.now() + 5 * 60 * 1000,
      result,
    });
  }

  async function sendDirectTelegramMessage(targetChatOrTgId, text, replyMarkup = undefined) {
    if (!targetChatOrTgId || !text) return false;
    const chatId = targetChatOrTgId;
    if (typeof telegramPushSender === 'function') {
      try {
        const res = await telegramPushSender({ chatId, text, replyMarkup });
        return res !== false;
      } catch {
        return false;
      }
    }
    const botToken =
      typeof process.env.TELEGRAM_BOT_TOKEN === 'string'
        ? process.env.TELEGRAM_BOT_TOKEN.trim()
        : '';
    if (!botToken || typeof fetch !== 'function') return false;
    const payload = { chat_id: chatId, text };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  let cachedBotUsername = sanitizeTextField(
    process.env.TELEGRAM_BOT_USERNAME || '',
    '',
    40
  ).replace(/^@+/, '');

  let resolvedStatePath = path.resolve(stateFilePath);
  const fallbackStatePath = path.join(os.tmpdir(), 'dil-bingo-bot-state.json');

  function loadStore() {
    const defaults = createDefaultStoreState();
    try {
      const targetPath = fs.existsSync(resolvedStatePath)
        ? resolvedStatePath
        : fs.existsSync(fallbackStatePath)
          ? fallbackStatePath
          : null;
      if (!targetPath) {
        return defaults;
      }
      const raw = fs.readFileSync(targetPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      const walletRequests = Array.isArray(parsed.walletRequests) ? parsed.walletRequests : [];
      const approvedDepositPlayerIds = new Set(
        walletRequests
          .filter((r) => r && r.type === 'DEPOSIT' && r.status === 'approved' && r.playerId)
          .map((r) => r.playerId)
      );
      const rawPlayers =
        parsed.players && typeof parsed.players === 'object' && !Array.isArray(parsed.players)
          ? parsed.players
          : {};
      const migratedPlayers = {};
      for (const [pid, rawPlayer] of Object.entries(rawPlayers)) {
        if (!rawPlayer || typeof rawPlayer !== 'object') continue;
        const p = { ...rawPlayer };
        const hasDualFields =
          typeof p.playBalance === 'number' && typeof p.winBalance === 'number';
        if (!hasDualFields) {
          const legacyCredits = Math.max(0, Number(p.virtualCredits) || 0);
          p.playBalance = typeof p.playBalance === 'number' ? Math.max(0, p.playBalance) : legacyCredits;
          p.winBalance = typeof p.winBalance === 'number' ? Math.max(0, p.winBalance) : 0;
        }
        p.virtualCredits = p.playBalance;
        if (typeof p.hasClaimedRegistrationBonus !== 'boolean') {
          p.hasClaimedRegistrationBonus =
            p.playBalance > 0 ||
            p.winBalance > 0 ||
            (Number(p.roundsPlayed) || 0) > 0 ||
            (Number(p.totalGrantedCredits) || 0) > 0;
        }
        if (typeof p.hasReceivedFirstDepositBonus !== 'boolean') {
          p.hasReceivedFirstDepositBonus = approvedDepositPlayerIds.has(pid);
        }
        if (typeof p.hasApprovedFirstDeposit !== 'boolean') {
          p.hasApprovedFirstDeposit = Boolean(
            p.hasReceivedFirstDepositBonus || approvedDepositPlayerIds.has(pid)
          );
        }
        p.referralBonusEarned = Math.max(0, Number(p.referralBonusEarned) || 0);
        p.referralRewardGranted = Boolean(p.referralRewardGranted);
        p.isTelegramRegistered = Boolean(p.isTelegramRegistered || p.phoneNumber);
        const canonPhone = canonicalizePhone(p.phoneNumber || '');
        p.knownPhones = Array.isArray(p.knownPhones)
          ? Array.from(new Set(p.knownPhones.map((v) => canonicalizePhone(String(v))).filter(Boolean)))
          : canonPhone
            ? [canonPhone]
            : [];
        p.fraudFlags = Array.isArray(p.fraudFlags) ? Array.from(new Set(p.fraudFlags)) : [];
        p.isSuspicious = Boolean(p.isSuspicious || p.fraudFlags.length > 0);
        migratedPlayers[pid] = p;
      }

      return {
        nextRequestSeq:
          typeof parsed.nextRequestSeq === 'number' && parsed.nextRequestSeq >= 1001
            ? parsed.nextRequestSeq
            : defaults.nextRequestSeq,
        nextWalletRequestSeq:
          typeof parsed.nextWalletRequestSeq === 'number' && parsed.nextWalletRequestSeq >= 2001
            ? parsed.nextWalletRequestSeq
            : defaults.nextWalletRequestSeq,
        nextPlayerRefSeq:
          typeof parsed.nextPlayerRefSeq === 'number' && parsed.nextPlayerRefSeq >= 1
            ? parsed.nextPlayerRefSeq
            : defaults.nextPlayerRefSeq,
        nextFraudAlertSeq:
          typeof parsed.nextFraudAlertSeq === 'number' && parsed.nextFraudAlertSeq >= 1
            ? parsed.nextFraudAlertSeq
            : defaults.nextFraudAlertSeq,
        settings: sanitizeAppSettings(parsed.settings, defaults.settings),
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
        walletRequests,
        promoCodes: Array.isArray(parsed.promoCodes) ? parsed.promoCodes : [],
        fraudAlerts: Array.isArray(parsed.fraudAlerts) ? parsed.fraudAlerts.slice(0, 100) : [],
        players: migratedPlayers,
        gameStats: {
          ...defaults.gameStats,
          ...(parsed.gameStats && typeof parsed.gameStats === 'object' ? parsed.gameStats : {}),
          recentWinners: Array.isArray(parsed.gameStats?.recentWinners)
            ? parsed.gameStats.recentWinners.slice(0, 10)
            : [],
        },
      };
    } catch {
      return defaults;
    }
  }

  let store = loadStore();

  function writeStateAtomically(targetPath) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmpPath = `${targetPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, targetPath);
  }

  function saveStore() {
    try {
      writeStateAtomically(resolvedStatePath);
    } catch (primaryErr) {
      if (resolvedStatePath !== fallbackStatePath) {
        try {
          writeStateAtomically(fallbackStatePath);
          resolvedStatePath = fallbackStatePath;
          return;
        } catch {
          // Fall through to warning
        }
      }
      console.warn(
        'Failed to persist DIL BINGO bot state:',
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr)
      );
    }
  }

  function verifyPersistence() {
    try {
      writeStateAtomically(resolvedStatePath);
      return true;
    } catch {
      if (resolvedStatePath !== fallbackStatePath) {
        try {
          writeStateAtomically(fallbackStatePath);
          resolvedStatePath = fallbackStatePath;
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  function getStorageHealth() {
    let writable = false;
    try {
      const targetDir = path.dirname(resolvedStatePath);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.accessSync(targetDir, fs.constants.W_OK | fs.constants.R_OK);
      writable = true;
    } catch {
      try {
        const fbDir = path.dirname(fallbackStatePath);
        fs.mkdirSync(fbDir, { recursive: true });
        fs.accessSync(fbDir, fs.constants.W_OK | fs.constants.R_OK);
        writable = true;
      } catch {
        writable = false;
      }
    }
    return {
      status: writable ? 'ok' : 'degraded',
      engine: 'json-file',
      writable,
      playersCount: Object.keys(store.players || {}).length,
      requestsCount: Array.isArray(store.requests) ? store.requests.length : 0,
    };
  }

  function findPlayerByRef(refId) {
    if (typeof refId !== 'string' || !refId) return null;
    for (const player of Object.values(store.players)) {
      if (player && player.refId === refId) {
        return player;
      }
    }
    return null;
  }

  function addPlayerFraudFlag(player, flagCode) {
    if (!player || !flagCode) return;
    if (!Array.isArray(player.fraudFlags)) player.fraudFlags = [];
    if (!player.fraudFlags.includes(flagCode)) {
      player.fraudFlags.push(flagCode);
    }
    player.isSuspicious = true;
  }

  function recordFraudAlert({
    type,
    playerId,
    relatedPlayerId = null,
    reference = '',
    phone = '',
    details = '',
  }) {
    if (!Array.isArray(store.fraudAlerts)) store.fraudAlerts = [];
    if (typeof store.nextFraudAlertSeq !== 'number' || store.nextFraudAlertSeq < 1) {
      store.nextFraudAlertSeq = 1;
    }
    const existingRecent = store.fraudAlerts.find(
      (a) =>
        a &&
        !a.resolved &&
        a.type === type &&
        a.playerId === playerId &&
        (a.reference || '') === (reference || '') &&
        (a.phone || '') === (phone || '')
    );
    if (existingRecent) {
      existingRecent.occurrences = (Number(existingRecent.occurrences) || 1) + 1;
      existingRecent.lastSeenAt = new Date().toISOString();
      return existingRecent;
    }
    const nowIso = new Date().toISOString();
    const alert = {
      id: `FRD-${store.nextFraudAlertSeq++}`,
      type: sanitizeTextField(type, 'SUSPICIOUS', 32),
      playerId: sanitizeTextField(playerId, '', 80),
      relatedPlayerId: relatedPlayerId ? sanitizeTextField(relatedPlayerId, '', 80) : null,
      reference: sanitizeTextField(reference, '', 60),
      phone: sanitizeTextField(phone, '', 24),
      details: sanitizeTextField(details, 'Flagged by anti-fraud rules', 160),
      occurrences: 1,
      resolved: false,
      createdAt: nowIso,
      lastSeenAt: nowIso,
    };
    store.fraudAlerts.unshift(alert);
    store.fraudAlerts = store.fraudAlerts.slice(0, 100);
    return alert;
  }

  function checkAndLinkPhone(player, rawPhone) {
    const canon = canonicalizePhone(typeof rawPhone === 'string' ? rawPhone : '');
    if (!player || !canon) return { duplicate: false, canon: '' };
    if (!Array.isArray(player.knownPhones)) player.knownPhones = [];

    let conflictPlayer = null;
    for (const other of Object.values(store.players)) {
      if (!other || other.playerId === player.playerId) continue;
      const otherPhones = new Set([
        ...(Array.isArray(other.knownPhones) ? other.knownPhones : []),
        canonicalizePhone(other.phoneNumber || ''),
      ].filter(Boolean));
      if (otherPhones.has(canon)) {
        conflictPlayer = other;
        break;
      }
    }

    if (!player.knownPhones.includes(canon)) {
      player.knownPhones.push(canon);
    }
    if (!player.phoneNumber) {
      player.phoneNumber = sanitizePhoneNumber(rawPhone) || canon;
    }

    if (conflictPlayer) {
      addPlayerFraudFlag(player, 'DUPLICATE_PHONE');
      addPlayerFraudFlag(conflictPlayer, 'DUPLICATE_PHONE');
      recordFraudAlert({
        type: 'DUPLICATE_PHONE',
        playerId: player.playerId,
        relatedPlayerId: conflictPlayer.playerId,
        phone: canon,
        details: `Phone ${canon} already linked to ${conflictPlayer.displayName || conflictPlayer.playerId}`,
      });
      return { duplicate: true, canon, otherPlayerId: conflictPlayer.playerId };
    }
    return { duplicate: false, canon };
  }

  function sanitizePhoneNumber(raw) {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.replace(/[^\d+]/g, '').slice(0, 20);
    return cleaned.length >= 7 ? cleaned : '';
  }

  function sanitizeLanguageCode(raw) {
    if (raw === 'om' || raw === 'am' || raw === 'en') return raw;
    return null;
  }

  function ensurePlayerRecord({
    playerId,
    telegramUserId = null,
    chatId = null,
    username = '',
    displayName = 'Player',
    phoneNumber = '',
    language = null,
  }) {
    if (typeof playerId !== 'string' || !playerId.trim() || playerId.startsWith('crowd-')) {
      return null;
    }
    const cleanId = playerId.trim().slice(0, 80);
    const nowIso = new Date().toISOString();
    const cleanPhone = sanitizePhoneNumber(phoneNumber);
    const cleanLang = sanitizeLanguageCode(language);
    let rec = store.players[cleanId];
    if (!rec) {
      const refId = `P${store.nextPlayerRefSeq++}`;
      rec = {
        refId,
        playerId: cleanId,
        telegramUserId: normalizeNumericTelegramId(telegramUserId),
        chatId: chatId ?? null,
        username: sanitizeTextField(username, '', 32).replace(/^@+/, ''),
        displayName: sanitizeTextField(displayName, 'Player', 32),
        phoneNumber: cleanPhone,
        isTelegramRegistered: Boolean(cleanPhone),
        knownPhones: [],
        language: cleanLang || 'en',
        referredBy: null,
        referralsCount: 0,
        referralBonusEarned: 0,
        referralRewardGranted: false,
        hasClaimedRegistrationBonus: false,
        hasReceivedFirstDepositBonus: false,
        hasApprovedFirstDeposit: false,
        playBalance: INITIAL_DEMO_CREDITS,
        winBalance: 0,
        virtualCredits: INITIAL_DEMO_CREDITS,
        totalGrantedCredits: 0,
        roundsPlayed: 0,
        winsCount: 0,
        totalWonCredits: 0,
        isRestricted: false,
        fraudFlags: [],
        isSuspicious: false,
        pendingGrants: [],
        createdAt: nowIso,
        lastSeenAt: nowIso,
      };
      store.players[cleanId] = rec;
    } else {
      if (telegramUserId) {
        rec.telegramUserId = normalizeNumericTelegramId(telegramUserId) || rec.telegramUserId;
      }
      if (chatId !== null && chatId !== undefined) {
        rec.chatId = chatId;
      }
      const cleanUser = sanitizeTextField(username, '', 32).replace(/^@+/, '');
      if (cleanUser) rec.username = cleanUser;
      const cleanName = sanitizeTextField(displayName, '', 32);
      if (cleanName && cleanName !== 'Player') rec.displayName = cleanName;
      if (cleanLang) rec.language = cleanLang;
      if (typeof rec.phoneNumber !== 'string') rec.phoneNumber = '';
      if (typeof rec.isTelegramRegistered !== 'boolean') {
        rec.isTelegramRegistered = Boolean(rec.phoneNumber);
      }
      if (!rec.language) rec.language = 'en';
      if (typeof rec.referralsCount !== 'number') rec.referralsCount = 0;
      if (typeof rec.referralBonusEarned !== 'number') rec.referralBonusEarned = 0;
      if (typeof rec.referralRewardGranted !== 'boolean') rec.referralRewardGranted = false;
      if (typeof rec.hasClaimedRegistrationBonus !== 'boolean') rec.hasClaimedRegistrationBonus = false;
      if (typeof rec.hasReceivedFirstDepositBonus !== 'boolean') rec.hasReceivedFirstDepositBonus = false;
      if (typeof rec.hasApprovedFirstDeposit !== 'boolean') {
        const hasApprovedReq = Array.isArray(store.walletRequests)
          ? store.walletRequests.some(
              (r) => r && r.playerId === cleanId && r.type === 'DEPOSIT' && r.status === 'approved'
            )
          : false;
        rec.hasApprovedFirstDeposit = Boolean(rec.hasReceivedFirstDepositBonus || hasApprovedReq);
      }
      if (typeof rec.playBalance !== 'number') rec.playBalance = Math.max(0, Number(rec.virtualCredits) || 0);
      if (typeof rec.winBalance !== 'number') rec.winBalance = 0;
      rec.virtualCredits = rec.playBalance;
      if (rec.referredBy === undefined) rec.referredBy = null;
      if (!rec.refId) rec.refId = `P${store.nextPlayerRefSeq++}`;
      if (!Array.isArray(rec.knownPhones)) rec.knownPhones = [];
      if (!Array.isArray(rec.fraudFlags)) rec.fraudFlags = [];
      rec.isSuspicious = Boolean(rec.isSuspicious || rec.fraudFlags.length > 0);
      if (!Array.isArray(rec.pendingGrants)) rec.pendingGrants = [];
      rec.lastSeenAt = nowIso;
    }
    if (cleanPhone) {
      rec.isTelegramRegistered = true;
      checkAndLinkPhone(rec, cleanPhone);
    }
    saveStore();
    return rec;
  }

  function applyReferralAttribution(player, rawRef) {
    if (!player || player.referredBy || typeof rawRef !== 'string') return false;
    let candidate = rawRef.trim().replace(/^ref_/i, '').slice(0, 80);
    if (!candidate) return false;
    if (/^\d{4,20}$/.test(candidate)) {
      candidate = `tg_${candidate}`;
    }
    if (!/^[a-zA-Z0-9_-]{3,80}$/.test(candidate)) return false;
    if (
      candidate === player.playerId ||
      (player.telegramUserId && candidate === `tg_${player.telegramUserId}`)
    ) {
      return false;
    }
    const referrer = store.players[candidate];
    if (referrer) {
      const playerPhones = new Set(Array.isArray(player.knownPhones) ? player.knownPhones : []);
      const refPhones = new Set(Array.isArray(referrer.knownPhones) ? referrer.knownPhones : []);
      for (const p of playerPhones) {
        if (refPhones.has(p)) {
          addPlayerFraudFlag(player, 'SELF_REFERRAL_PHONE');
          recordFraudAlert({
            type: 'REFERRAL_ABUSE',
            playerId: player.playerId,
            relatedPlayerId: referrer.playerId,
            phone: p,
            details: 'Referral blocked: inviter and invited player share the same phone number.',
          });
          saveStore();
          return false;
        }
      }
      referrer.referralsCount = (Number(referrer.referralsCount) || 0) + 1;
    }
    player.referredBy = candidate;
    saveStore();
    return true;
  }

  function getAppSettings() {
    if (!store.settings) {
      store.settings = sanitizeAppSettings(DEFAULT_APP_SETTINGS, DEFAULT_APP_SETTINGS);
    }
    return {
      ...store.settings,
      paymentAccounts: sanitizePaymentAccounts(
        store.settings.paymentAccounts,
        DEFAULT_PAYMENT_ACCOUNTS
      ),
    };
  }

  function updateAppSettings({ settings, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    store.settings = sanitizeAppSettings(settings, store.settings || DEFAULT_APP_SETTINGS);
    saveStore();
    return {
      ok: true,
      settings: getAppSettings(),
    };
  }

  function clearFraudAlert({ alertId = null, playerRef = null, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    let changed = false;
    if (alertId && Array.isArray(store.fraudAlerts)) {
      const alert = store.fraudAlerts.find((a) => a && a.id === alertId);
      if (alert && !alert.resolved) {
        alert.resolved = true;
        alert.resolvedAt = new Date().toISOString();
        changed = true;
      }
    }
    if (playerRef) {
      const player = store.players[playerRef] || findPlayerByRef(playerRef);
      if (player) {
        player.fraudFlags = [];
        player.isSuspicious = false;
        changed = true;
      }
    }
    if (changed) {
      saveStore();
    }
    return { ok: true };
  }

  function awardRegistrationAndInviteBonuses(player, { queueRegGrantForWs = true } = {}) {
    const settings = getAppSettings();
    let registrationBonusAwarded = 0;
    let registrationBonusBlocked = false;
    let inviteBonusAwardedToReferrer = 0;

    if (!player.hasClaimedRegistrationBonus) {
      const hasDuplicatePhone =
        Array.isArray(player.fraudFlags) && player.fraudFlags.includes('DUPLICATE_PHONE');
      player.hasClaimedRegistrationBonus = true;
      if (hasDuplicatePhone) {
        registrationBonusBlocked = true;
      } else if (settings.registrationBonus > 0) {
        registrationBonusAwarded = settings.registrationBonus;
        player.playBalance = (Number(player.playBalance) || 0) + registrationBonusAwarded;
        player.virtualCredits = player.playBalance;
        player.totalGrantedCredits = (Number(player.totalGrantedCredits) || 0) + registrationBonusAwarded;
        if (queueRegGrantForWs) {
          const regGrantId = `REG-${player.playerId}`;
          if (!Array.isArray(player.pendingGrants)) player.pendingGrants = [];
          if (!player.pendingGrants.some((g) => g && g.grantId === regGrantId)) {
            const grantPayload = {
              grantId: regGrantId,
              amount: registrationBonusAwarded,
              label: 'Welcome Registration Bonus',
              decidedAt: new Date().toISOString(),
              adminId: null,
              balanceBucket: 'PLAY',
              totalVirtualCredits: player.playBalance,
            };
            player.pendingGrants.push(grantPayload);
            pushPlayerCreditsWs(player.playerId, [grantPayload]);
          }
        }
      }
    }

    if (player.referredBy && !player.referralRewardGranted) {
      const referrer = store.players[player.referredBy];
      const hasDuplicate =
        Array.isArray(player.fraudFlags) &&
        (player.fraudFlags.includes('DUPLICATE_PHONE') ||
          player.fraudFlags.includes('SELF_REFERRAL_PHONE'));
      if (
        referrer &&
        referrer.playerId !== player.playerId &&
        !referrer.isRestricted &&
        !hasDuplicate
      ) {
        player.referralRewardGranted = true;
        if (settings.inviteBonus > 0) {
          inviteBonusAwardedToReferrer = settings.inviteBonus;
          referrer.playBalance = (Number(referrer.playBalance) || 0) + inviteBonusAwardedToReferrer;
          referrer.virtualCredits = referrer.playBalance;
          referrer.totalGrantedCredits =
            (Number(referrer.totalGrantedCredits) || 0) + inviteBonusAwardedToReferrer;
          referrer.referralBonusEarned =
            (Number(referrer.referralBonusEarned) || 0) + inviteBonusAwardedToReferrer;
          const nowIso = new Date().toISOString();
          const grantPayload = {
            grantId: `REF-${player.playerId}`,
            amount: inviteBonusAwardedToReferrer,
            label: `Invite Bonus (${player.displayName || 'Friend'})`,
            decidedAt: nowIso,
            adminId: null,
            balanceBucket: 'PLAY',
            totalVirtualCredits: referrer.playBalance,
          };
          if (!Array.isArray(referrer.pendingGrants)) referrer.pendingGrants = [];
          referrer.pendingGrants.push(grantPayload);
          pushPlayerCreditsWs(referrer.playerId, [grantPayload]);

          const referrerChatTarget = referrer.chatId || referrer.telegramUserId;
          if (referrerChatTarget) {
            const friendLabel =
              player.displayName || (player.username ? `@${player.username}` : 'Your invited friend');
            const inviteMsg = [
              '🎁 Referral Bonus Credited!',
              `${friendLabel} completed registration.`,
              `+${inviteBonusAwardedToReferrer}.00 ETB has been added to your Play Wallet.`,
              `Updated Play Wallet: ${Number(referrer.playBalance).toFixed(2)} ETB`,
            ].join('\n');
            void sendDirectTelegramMessage(referrerChatTarget, inviteMsg);
          }
        }
      }
    }

    return {
      registrationBonusAwarded,
      registrationBonusBlocked,
      inviteBonusAwardedToReferrer,
      settings,
    };
  }

  function syncPlayerProfile({
    playerId,
    telegramUserId = null,
    username = '',
    displayName = 'Player',
    phoneNumber = '',
    language = null,
    referredBy = '',
  }) {
    const player = ensurePlayerRecord({
      playerId,
      telegramUserId,
      username,
      displayName,
      phoneNumber,
      language,
    });
    if (!player) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Invalid player session.' };
    }
    if (referredBy) {
      applyReferralAttribution(player, referredBy);
    }

    const bonusResult = awardRegistrationAndInviteBonuses(player, { queueRegGrantForWs: false });
    saveStore();
    return {
      ok: true,
      player,
      registrationBonusAwarded: bonusResult.registrationBonusAwarded,
      registrationBonusBlocked: bonusResult.registrationBonusBlocked,
      inviteBonusAwardedToReferrer: bonusResult.inviteBonusAwardedToReferrer,
      pendingGrants: getPendingGrantsForPlayer(player.playerId),
      settings: bonusResult.settings,
    };
  }

  function upsertPlayerFromTelegram(from, chatId) {
    const tgId = normalizeNumericTelegramId(from?.id);
    if (!tgId) return null;
    const firstName = sanitizeTextField(from?.first_name, '', 20);
    const lastName = sanitizeTextField(from?.last_name, '', 20);
    const username = sanitizeTextField(from?.username, '', 32).replace(/^@+/, '');
    const displayName =
      [firstName, lastName].filter(Boolean).join(' ') ||
      (username ? `@${username}` : `Player ${tgId.slice(-4)}`);

    return ensurePlayerRecord({
      playerId: `tg_${tgId}`,
      telegramUserId: tgId,
      chatId: chatId ?? Number(tgId),
      username,
      displayName,
    });
  }

  function upsertPlayerFromWebSocket({ playerId, playerName, username = '' }) {
    if (typeof playerId !== 'string' || !playerId.trim()) return null;
    const cleanId = playerId.trim();
    if (cleanId.startsWith('crowd-') || cleanId === 'bot') return null;
    const tgMatch = /^tg_(\d{4,20})$/.exec(cleanId);
    return ensurePlayerRecord({
      playerId: cleanId,
      telegramUserId: tgMatch ? tgMatch[1] : null,
      username,
      displayName: sanitizeTextField(playerName, 'Player', 32),
    });
  }

  function isPlayerRestricted(playerId) {
    if (typeof playerId !== 'string') return false;
    return Boolean(store.players[playerId]?.isRestricted);
  }

  function getPendingGrantsForPlayer(playerId) {
    const rec = store.players[playerId];
    if (!rec || !Array.isArray(rec.pendingGrants)) return [];
    return [...rec.pendingGrants];
  }

  function acknowledgeGrantsForPlayer(playerId, grantIds) {
    const rec = store.players[playerId];
    if (!rec || !Array.isArray(rec.pendingGrants) || !Array.isArray(grantIds)) return;
    const ackSet = new Set(grantIds.map(String));
    const before = rec.pendingGrants.length;
    rec.pendingGrants = rec.pendingGrants.filter((g) => !ackSet.has(String(g.grantId)));
    if (rec.pendingGrants.length !== before) {
      saveStore();
    }
  }

  function recordCartellaLocked({
    playerId,
    stake,
    isBot,
    stakeFromPlay = null,
    stakeFromWin = null,
  }) {
    store.gameStats.totalCartellasLocked += 1;
    const numericStake = Math.max(0, Number(stake) || 0);
    store.gameStats.totalStakesVirtualCredits += numericStake;
    let appliedFromPlay = numericStake;
    let appliedFromWin = 0;
    if (!isBot && playerId && store.players[playerId]) {
      const p = store.players[playerId];
      const availPlay = Math.max(0, Number(p.playBalance) || 0);
      const pendingWithdrawHold = Array.isArray(store.walletRequests)
        ? store.walletRequests
            .filter(
              (r) =>
                r &&
                r.playerId === playerId &&
                r.type === 'WITHDRAWAL' &&
                r.status === 'pending'
            )
            .reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
        : 0;
      const availWin = Math.max(0, (Number(p.winBalance) || 0) - pendingWithdrawHold);
      if (
        typeof stakeFromPlay === 'number' &&
        typeof stakeFromWin === 'number' &&
        Number.isFinite(stakeFromPlay) &&
        Number.isFinite(stakeFromWin) &&
        stakeFromPlay >= 0 &&
        stakeFromWin >= 0 &&
        Math.abs(stakeFromPlay + stakeFromWin - numericStake) < 0.05
      ) {
        appliedFromPlay = Math.min(availPlay, Math.round(stakeFromPlay * 100) / 100);
        const remainder = Math.max(
          0,
          Math.round((numericStake - appliedFromPlay) * 100) / 100
        );
        appliedFromWin = Math.min(availWin, remainder);
      } else {
        appliedFromPlay = Math.min(availPlay, numericStake);
        const remainder = Math.max(
          0,
          Math.round((numericStake - appliedFromPlay) * 100) / 100
        );
        appliedFromWin = Math.min(availWin, remainder);
      }
      p.roundsPlayed += 1;
      p.playBalance = Math.max(0, Math.round((availPlay - appliedFromPlay) * 100) / 100);
      p.winBalance = Math.max(0, Math.round((availWin - appliedFromWin) * 100) / 100);
      p.virtualCredits = p.playBalance;
      p.lastSeenAt = new Date().toISOString();
    }
    saveStore();
    return { stakeFromPlay: appliedFromPlay, stakeFromWin: appliedFromWin };
  }

  function recordCartellaUnlocked({
    playerId,
    stake,
    stakeFromPlay = null,
    stakeFromWin = null,
  }) {
    const numericStake = Math.max(0, Number(stake) || 0);
    store.gameStats.totalCartellasLocked = Math.max(
      0,
      (Number(store.gameStats.totalCartellasLocked) || 0) - 1
    );
    store.gameStats.totalStakesVirtualCredits = Math.max(
      0,
      (Number(store.gameStats.totalStakesVirtualCredits) || 0) - numericStake
    );
    if (playerId && store.players[playerId]) {
      const p = store.players[playerId];
      const hasSplit =
        typeof stakeFromPlay === 'number' &&
        typeof stakeFromWin === 'number' &&
        Number.isFinite(stakeFromPlay) &&
        Number.isFinite(stakeFromWin) &&
        stakeFromPlay >= 0 &&
        stakeFromWin >= 0;
      const refundPlay = hasSplit ? Math.round(stakeFromPlay * 100) / 100 : numericStake;
      const refundWin = hasSplit ? Math.round(stakeFromWin * 100) / 100 : 0;
      p.roundsPlayed = Math.max(0, (Number(p.roundsPlayed) || 0) - 1);
      p.playBalance = Math.round(((Number(p.playBalance) || 0) + refundPlay) * 100) / 100;
      p.winBalance = Math.round(((Number(p.winBalance) || 0) + refundWin) * 100) / 100;
      p.virtualCredits = p.playBalance;
      p.lastSeenAt = new Date().toISOString();
    }
    saveStore();
  }

  function recordBallDrawn() {
    store.gameStats.totalBallsDrawn += 1;
  }

  function recordRoundWinner({ winnerPeerId, winnerName, cartellaId, pot, patternName, isBot }) {
    store.gameStats.totalRoundsCompleted += 1;
    const numericPot = Math.max(0, Number(pot) || 0);
    store.gameStats.totalDerashAwarded += numericPot;
    if (isBot) {
      store.gameStats.botWins += 1;
    } else {
      store.gameStats.humanWins += 1;
      if (winnerPeerId) {
        const winnerRec =
          store.players[winnerPeerId] ||
          upsertPlayerFromWebSocket({ playerId: winnerPeerId, playerName: winnerName });
        if (winnerRec) {
          winnerRec.winsCount += 1;
          winnerRec.totalWonCredits = (Number(winnerRec.totalWonCredits) || 0) + numericPot;
          winnerRec.winBalance = (Number(winnerRec.winBalance) || 0) + numericPot;
          winnerRec.lastSeenAt = new Date().toISOString();
        }
      }
    }
    store.gameStats.recentWinners.unshift({
      winnerName: sanitizeTextField(winnerName, 'Player', 24),
      cartellaId: Number(cartellaId) || 1,
      pot: numericPot,
      patternName: sanitizeTextField(patternName, 'Line', 32),
      isBot: Boolean(isBot),
      endedAt: new Date().toISOString(),
    });
    store.gameStats.recentWinners = store.gameStats.recentWinners.slice(0, 10);
    saveStore();
  }

  function createVirtualCreditRequest({ from, chatId, requestedCredits }) {
    const player = upsertPlayerFromTelegram(from, chatId);
    if (!player) {
      return { ok: false, error: 'Could not verify your Telegram player ID.' };
    }
    if (player.isRestricted) {
      return {
        ok: false,
        error: 'Your account is currently restricted by the administrator and cannot request virtual credits.',
      };
    }

    const amount = Number(requestedCredits);
    if (!Number.isInteger(amount) || amount < MIN_REQUEST_CREDITS || amount > MAX_REQUEST_CREDITS) {
      return {
        ok: false,
        error: `Enter a whole number between ${MIN_REQUEST_CREDITS} and ${MAX_REQUEST_CREDITS} virtual credits.`,
      };
    }

    const pendingCount = store.requests.filter(
      (r) => r.playerId === player.playerId && r.status === 'PENDING'
    ).length;
    if (pendingCount >= MAX_PENDING_PER_PLAYER) {
      return {
        ok: false,
        error: `You already have ${pendingCount} pending virtual credit requests. Please wait for Super Admin review.`,
      };
    }

    const requestRecord = {
      id: `VCR-${store.nextRequestSeq++}`,
      playerId: player.playerId,
      telegramUserId: player.telegramUserId,
      chatId: chatId ?? player.chatId,
      username: player.username,
      displayName: player.displayName,
      requestedCredits: amount,
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      reviewedByAdminId: null,
      reviewedAt: null,
      decision: null,
    };

    store.requests.unshift(requestRecord);
    saveStore();
    return { ok: true, request: requestRecord, player };
  }

  function decideVirtualCreditRequest({ requestId, decision, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const adminId = normalizeNumericTelegramId(adminUserId) || getConfiguredAdminTelegramId();
    const req = store.requests.find((r) => r.id === requestId);
    if (!req) {
      return { ok: false, code: 'NOT_FOUND', error: `Request ${requestId} was not found.` };
    }
    if (req.status !== 'PENDING') {
      return {
        ok: false,
        code: 'DUPLICATE_DECISION',
        request: req,
        error: `Duplicate action blocked: ${req.id} was already ${req.status} by Admin ${req.reviewedByAdminId || 'unknown'} at ${formatUtcTimestamp(req.reviewedAt)}.`,
      };
    }

    const normalizedDecision = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    const decidedAt = new Date().toISOString();

    req.status = normalizedDecision;
    req.decision = normalizedDecision;
    req.reviewedByAdminId = adminId;
    req.reviewedAt = decidedAt;

    let player = store.players[req.playerId];
    if (!player) {
      player = ensurePlayerRecord({
        playerId: req.playerId,
        telegramUserId: req.telegramUserId,
        chatId: req.chatId,
        username: req.username,
        displayName: req.displayName,
      });
    }

    let grantPayload = null;
    if (normalizedDecision === 'APPROVED' && player) {
      player.playBalance = (Number(player.playBalance) || 0) + req.requestedCredits;
      player.virtualCredits = player.playBalance;
      player.totalGrantedCredits = (Number(player.totalGrantedCredits) || 0) + req.requestedCredits;
      grantPayload = {
        grantId: req.id,
        amount: req.requestedCredits,
        label: `Virtual Credits Approved (${req.id})`,
        decidedAt,
        adminId,
        balanceBucket: 'PLAY',
        totalVirtualCredits: player.playBalance,
      };
      if (!Array.isArray(player.pendingGrants)) player.pendingGrants = [];
      player.pendingGrants.push(grantPayload);
      const delivered = pushPlayerCreditsWs(player.playerId, [grantPayload]);
      if (delivered) {
        // Keep grant queued until client acknowledges via CREDITS_ACK so offline/race deliveries stay safe
      }
    }

    saveStore();
    return { ok: true, request: req, player, grantPayload };
  }

  function adminGrantBonusCredits({ playerRef, amount, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const adminId = normalizeNumericTelegramId(adminUserId) || getConfiguredAdminTelegramId();
    const player = findPlayerByRef(playerRef);
    if (!player) {
      return { ok: false, code: 'NOT_FOUND', error: 'Player record not found.' };
    }
    const credits = Number(amount);
    if (!Number.isInteger(credits) || credits < 1 || credits > MAX_REQUEST_CREDITS) {
      return { ok: false, code: 'INVALID_AMOUNT', error: 'Invalid virtual credit amount.' };
    }

    const nowIso = new Date().toISOString();
    const auditId = `VCR-${store.nextRequestSeq++}`;
    const auditRecord = {
      id: auditId,
      playerId: player.playerId,
      telegramUserId: player.telegramUserId,
      chatId: player.chatId,
      username: player.username,
      displayName: player.displayName,
      requestedCredits: credits,
      createdAt: nowIso,
      status: 'APPROVED',
      reviewedByAdminId: adminId,
      reviewedAt: nowIso,
      decision: 'APPROVED',
      source: 'ADMIN_DIRECT_GRANT',
    };
    store.requests.unshift(auditRecord);

    player.playBalance = (Number(player.playBalance) || 0) + credits;
    player.virtualCredits = player.playBalance;
    player.totalGrantedCredits = (Number(player.totalGrantedCredits) || 0) + credits;
    const grantPayload = {
      grantId: auditId,
      amount: credits,
      label: `Admin Play Credit Grant (${auditId})`,
      decidedAt: nowIso,
      adminId,
      balanceBucket: 'PLAY',
      totalVirtualCredits: player.playBalance,
    };
    if (!Array.isArray(player.pendingGrants)) player.pendingGrants = [];
    player.pendingGrants.push(grantPayload);
    pushPlayerCreditsWs(player.playerId, [grantPayload]);

    saveStore();
    return { ok: true, player, auditRecord, grantPayload };
  }

  function adminTogglePlayerRestriction({ playerRef, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const player = findPlayerByRef(playerRef);
    if (!player) {
      return { ok: false, code: 'NOT_FOUND', error: 'Player record not found.' };
    }
    player.isRestricted = !Boolean(player.isRestricted);
    player.lastSeenAt = new Date().toISOString();
    saveStore();
    pushPlayerRestrictionWs(player.playerId, player.isRestricted);
    return { ok: true, player };
  }

  function getPlayerWalletRequests(playerId) {
    if (typeof playerId !== 'string' || !playerId.trim()) return [];
    const cleanId = playerId.trim();
    if (!Array.isArray(store.walletRequests)) return [];
    return store.walletRequests.filter((r) => r && r.playerId === cleanId).slice(0, 30);
  }

  function hasPlayerApprovedFirstDeposit(playerId) {
    if (typeof playerId !== 'string' || !playerId.trim()) return false;
    const cleanId = playerId.trim();
    const rec = store.players[cleanId];
    if (rec && (rec.hasApprovedFirstDeposit || rec.hasReceivedFirstDepositBonus)) {
      return true;
    }
    return Array.isArray(store.walletRequests)
      ? store.walletRequests.some(
          (r) => r && r.playerId === cleanId && r.type === 'DEPOSIT' && r.status === 'approved'
        )
      : false;
  }

  function getPendingWalletEffectsForPlayer(playerId) {
    const rec = store.players[playerId];
    if (!rec || !Array.isArray(rec.pendingWalletEffects)) return [];
    return [...rec.pendingWalletEffects];
  }

  function acknowledgeWalletEffectsForPlayer(playerId, effectIds) {
    const rec = store.players[playerId];
    if (!rec || !Array.isArray(rec.pendingWalletEffects) || !Array.isArray(effectIds)) return;
    const ackSet = new Set(effectIds.map(String));
    const before = rec.pendingWalletEffects.length;
    rec.pendingWalletEffects = rec.pendingWalletEffects.filter(
      (e) => !ackSet.has(String(e.effectId))
    );
    if (rec.pendingWalletEffects.length !== before) {
      saveStore();
    }
  }

  function createWalletTransferRequest({
    playerId,
    telegramUserId = null,
    username = '',
    displayName = 'Player',
    type,
    amount,
    paymentMethod,
    paymentMethodName,
    accountNumber,
    reference,
    availableWinBalance,
    availableBalance,
    idempotencyKey = '',
  }) {
    if (typeof playerId !== 'string' || !playerId.trim() || playerId.startsWith('crowd-')) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Invalid player session.' };
    }
    const cleanId = playerId.trim().slice(0, 80);
    const cachedOutcome = getCachedIdempotentResult('wallet_req', cleanId, idempotencyKey);
    if (cachedOutcome) {
      return cachedOutcome;
    }
    const normalizedType =
      type === 'deposit' || type === 'DEPOSIT'
        ? 'DEPOSIT'
        : type === 'withdraw' || type === 'WITHDRAWAL'
          ? 'WITHDRAWAL'
          : null;
    if (!normalizedType) {
      return { ok: false, code: 'INVALID_TYPE', error: 'Transaction type must be deposit or withdraw.' };
    }

    const player = ensurePlayerRecord({
      playerId: playerId.trim().slice(0, 80),
      telegramUserId,
      username,
      displayName,
    });
    if (!player) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Could not register player session.' };
    }
    if (player.isRestricted) {
      return {
        ok: false,
        code: 'RESTRICTED',
        error: 'Your account is currently restricted by the Super Admin.',
      };
    }

    const settings = getAppSettings();
    const minLimit = normalizedType === 'DEPOSIT' ? settings.minDeposit : settings.minWithdraw;
    const maxLimit = normalizedType === 'DEPOSIT' ? settings.maxDeposit : settings.maxWithdraw;
    const cleanAmount = Number(amount);
    if (!Number.isInteger(cleanAmount) || cleanAmount < minLimit || cleanAmount > maxLimit) {
      return {
        ok: false,
        code: 'AMOUNT_OUT_OF_RANGE',
        error: `${normalizedType === 'DEPOSIT' ? 'Deposit' : 'Withdrawal'} must be between ${minLimit} and ${maxLimit} ETB.`,
      };
    }

    const allowedMethods = new Set(['telebirr', 'cbe', 'cbe_birr', 'awash']);
    const cleanMethod = typeof paymentMethod === 'string' ? paymentMethod.trim().toLowerCase() : '';
    if (!allowedMethods.has(cleanMethod)) {
      return { ok: false, code: 'INVALID_METHOD', error: 'Unsupported payment method.' };
    }

    const cleanAccount = sanitizeTextField(accountNumber, '', 32);
    const cleanRef = sanitizeTextField(reference, '', 60);
    if (cleanAccount.length < 4 || cleanRef.length < 2) {
      return {
        ok: false,
        code: 'INVALID_DETAILS',
        error: 'Enter valid payment account and reference details.',
      };
    }

    if (!Array.isArray(store.walletRequests)) {
      store.walletRequests = [];
    }

    // Check mobile money account phone uniqueness across accounts
    if (cleanMethod === 'telebirr' || cleanMethod === 'cbe_birr') {
      checkAndLinkPhone(player, cleanAccount);
    }

    const pendingSameTypeCount = store.walletRequests.filter(
      (r) => r && r.playerId === player.playerId && r.type === normalizedType && r.status === 'pending'
    ).length;
    if (pendingSameTypeCount >= 5) {
      return {
        ok: false,
        code: 'TOO_MANY_PENDING',
        error: `You already have ${pendingSameTypeCount} pending ${normalizedType.toLowerCase()} requests awaiting admin approval.`,
      };
    }

    if (normalizedType === 'DEPOSIT') {
      const normRef = normalizeDepositRef(cleanRef);
      const duplicateMatch = store.walletRequests.find(
        (r) =>
          r &&
          r.type === 'DEPOSIT' &&
          r.status !== 'rejected' &&
          normalizeDepositRef(r.reference || '') === normRef
      );
      if (duplicateMatch) {
        addPlayerFraudFlag(player, 'DUPLICATE_REFERENCE');
        recordFraudAlert({
          type: 'DUPLICATE_REFERENCE',
          playerId: player.playerId,
          relatedPlayerId: duplicateMatch.playerId,
          reference: cleanRef,
          details: `Duplicate deposit ref "${cleanRef}" matches ${duplicateMatch.id} (${duplicateMatch.playerId})`,
        });
        saveStore();
        return {
          ok: false,
          code: 'DUPLICATE_REFERENCE',
          error: 'Duplicate transaction reference detected. Each deposit reference can only be submitted once.',
        };
      }
    }

    if (normalizedType === 'WITHDRAWAL') {
      if (settings.requireFirstApprovedDeposit !== false && !hasPlayerApprovedFirstDeposit(player.playerId)) {
        return {
          ok: false,
          code: 'FIRST_DEPOSIT_REQUIRED',
          error: 'Complete your first deposit and have it approved by Admin before withdrawing.',
        };
      }
      const rawClientAvail =
        availableWinBalance !== undefined ? availableWinBalance : availableBalance;
      const clientAvail = rawClientAvail !== undefined ? Number(rawClientAvail) : NaN;
      const serverPendingWithdrawals = store.walletRequests
        .filter((r) => r && r.playerId === player.playerId && r.type === 'WITHDRAWAL' && r.status === 'pending')
        .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const serverWinAvail = Math.max(0, (Number(player.winBalance) || 0) - serverPendingWithdrawals);
      const authoritativeMax = Number.isFinite(clientAvail)
        ? Math.min(Math.max(0, clientAvail), serverWinAvail)
        : serverWinAvail;

      if (cleanAmount > authoritativeMax) {
        const holdNote =
          serverPendingWithdrawals > 0
            ? ` (${Math.floor(serverPendingWithdrawals)} ETB pending hold)`
            : '';
        return {
          ok: false,
          code: 'INSUFFICIENT_WIN_BALANCE',
          error: `Insufficient Win Balance. Available to withdraw: ${Math.floor(authoritativeMax)} ETB${holdNote}.`,
        };
      }
    }

    if (typeof store.nextWalletRequestSeq !== 'number' || store.nextWalletRequestSeq < 2001) {
      store.nextWalletRequestSeq = 2001;
    }

    const nowIso = new Date().toISOString();
    const requestRecord = {
      id: `WTR-${store.nextWalletRequestSeq++}`,
      type: normalizedType,
      status: 'pending',
      playerId: player.playerId,
      telegramUserId: player.telegramUserId,
      username: player.username,
      displayName: player.displayName,
      amount: cleanAmount,
      paymentMethod: cleanMethod,
      paymentMethodName: sanitizeTextField(paymentMethodName, cleanMethod.toUpperCase(), 24),
      accountNumber: cleanAccount,
      reference: cleanRef,
      balanceBucket: normalizedType === 'DEPOSIT' ? 'PLAY' : 'WIN',
      isSuspicious: Boolean(player.isSuspicious),
      fraudFlags: Array.isArray(player.fraudFlags) ? [...player.fraudFlags] : [],
      createdAt: nowIso,
      reviewedByAdminId: null,
      reviewedAt: null,
      decision: null,
    };

    store.walletRequests.unshift(requestRecord);
    if (store.walletRequests.length > 500) {
      const pending = store.walletRequests.filter((r) => r.status === 'pending');
      const decided = store.walletRequests.filter((r) => r.status !== 'pending').slice(0, 400);
      store.walletRequests = [...pending, ...decided].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );
    }

    saveStore();
    const outcome = {
      ok: true,
      request: requestRecord,
      player,
      playerRequests: getPlayerWalletRequests(player.playerId),
    };
    setCachedIdempotentResult('wallet_req', cleanId, idempotencyKey, outcome);
    return outcome;
  }

  function decideWalletTransferRequest({ requestId, decision, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const adminId = normalizeNumericTelegramId(adminUserId) || getConfiguredAdminTelegramId();
    if (!Array.isArray(store.walletRequests)) {
      store.walletRequests = [];
    }
    const req = store.walletRequests.find((r) => r && r.id === requestId);
    if (!req) {
      return { ok: false, code: 'NOT_FOUND', error: `Wallet request ${requestId} was not found.` };
    }
    if (req.status !== 'pending') {
      return {
        ok: false,
        code: 'DUPLICATE_DECISION',
        request: req,
        error: `Duplicate action blocked: ${req.id} was already ${req.status.toUpperCase()} by Admin ${req.reviewedByAdminId || 'unknown'}.`,
      };
    }

    const normalizedDecision = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    const nextStatus = normalizedDecision === 'APPROVED' ? 'approved' : 'rejected';

    if (nextStatus === 'approved' && req.type === 'DEPOSIT') {
      const normRef = normalizeDepositRef(req.reference || '');
      const duplicateApproved = store.walletRequests.find(
        (r) =>
          r &&
          r.id !== req.id &&
          r.type === 'DEPOSIT' &&
          r.status === 'approved' &&
          normalizeDepositRef(r.reference || '') === normRef
      );
      if (duplicateApproved) {
        return {
          ok: false,
          code: 'DUPLICATE_REFERENCE',
          error: `Blocked: Deposit reference ${req.reference} was already approved in ${duplicateApproved.id}.`,
        };
      }
    }

    const decidedAt = new Date().toISOString();
    req.status = nextStatus;
    req.decision = normalizedDecision;
    req.reviewedByAdminId = adminId;
    req.reviewedAt = decidedAt;

    let player = store.players[req.playerId];
    if (!player) {
      player = ensurePlayerRecord({
        playerId: req.playerId,
        telegramUserId: req.telegramUserId,
        username: req.username,
        displayName: req.displayName,
      });
    }

    let firstDepositBonus = 0;
    let firstDepositBonusPercent = 0;

    if (player && nextStatus === 'approved') {
      if (req.type === 'DEPOSIT') {
        player.hasApprovedFirstDeposit = true;
        player.playBalance = (Number(player.playBalance) || 0) + req.amount;
        player.virtualCredits = player.playBalance;
        player.totalGrantedCredits = (Number(player.totalGrantedCredits) || 0) + req.amount;

        if (!player.hasReceivedFirstDepositBonus) {
          const settings = getAppSettings();
          const pct = Math.max(0, Number(settings.firstDepositBonusPercent) || 0);
          player.hasReceivedFirstDepositBonus = true;
          if (pct > 0) {
            firstDepositBonusPercent = pct;
            firstDepositBonus = Math.round((req.amount * pct) / 100);
            if (firstDepositBonus > 0) {
              player.playBalance += firstDepositBonus;
              player.virtualCredits = player.playBalance;
              player.totalGrantedCredits += firstDepositBonus;
            }
          }
        }
      } else if (req.type === 'WITHDRAWAL') {
        player.winBalance = Math.max(0, (Number(player.winBalance) || 0) - req.amount);
      }
    }

    req.firstDepositBonus = firstDepositBonus;

    const effectPayload = {
      effectId: `${req.id}-${nextStatus}`,
      requestId: req.id,
      requestType: req.type,
      status: nextStatus,
      amount: req.amount,
      firstDepositBonus,
      firstDepositBonusPercent,
      hasApprovedFirstDeposit: Boolean(player?.hasApprovedFirstDeposit),
      balanceBucket: req.type === 'DEPOSIT' ? 'PLAY' : 'WIN',
      playBalance: player ? player.playBalance : null,
      winBalance: player ? player.winBalance : null,
      paymentMethod: req.paymentMethod,
      paymentMethodName: req.paymentMethodName,
      accountNumber: req.accountNumber,
      reference: req.reference,
      decidedAt,
      adminId,
    };

    if (player) {
      if (!Array.isArray(player.pendingWalletEffects)) {
        player.pendingWalletEffects = [];
      }
      player.pendingWalletEffects.push(effectPayload);
      pushPlayerWalletDecisionWs(
        player.playerId,
        [effectPayload],
        getPlayerWalletRequests(player.playerId)
      );

      const playerChatTarget = player.chatId || player.telegramUserId;
      if (playerChatTarget) {
        let notifLines = [];
        if (req.type === 'DEPOSIT') {
          if (nextStatus === 'approved') {
            notifLines = [
              '✅ Deposit Approved!',
              `Amount: +${req.amount}.00 ETB${firstDepositBonus > 0 ? ` (+${firstDepositBonus}.00 ETB First Deposit Bonus)` : ''}`,
              `Method: ${req.paymentMethodName}`,
              `Ref: ${req.reference}`,
              `Play Wallet: ${Number(player.playBalance || 0).toFixed(2)} ETB`,
            ];
          } else {
            notifLines = [
              '❌ Deposit Rejected',
              `Amount: ${req.amount}.00 ETB`,
              `Method: ${req.paymentMethodName}`,
              `Ref: ${req.reference}`,
              'Please verify your payment details or contact support.',
            ];
          }
        } else {
          if (nextStatus === 'approved') {
            notifLines = [
              '✅ Withdrawal Approved!',
              `Amount: ${req.amount}.00 ETB`,
              `Method: ${req.paymentMethodName}`,
              `Account: ${req.accountNumber}`,
              `Remaining Win Balance: ${Number(player.winBalance || 0).toFixed(2)} ETB`,
            ];
          } else {
            notifLines = [
              '❌ Withdrawal Rejected',
              `Amount: ${req.amount}.00 ETB`,
              `Method: ${req.paymentMethodName}`,
              `Hold of ${req.amount}.00 ETB refunded to your Win Balance (${Number(player.winBalance || 0).toFixed(2)} ETB).`,
            ];
          }
        }
        void sendDirectTelegramMessage(playerChatTarget, notifLines.join('\n'));
      }
    }

    saveStore();
    return { ok: true, request: req, player, effectPayload };
  }

  function transferWinToPlay({
    playerId,
    telegramUserId = null,
    username = '',
    displayName = 'Player',
    amount,
    idempotencyKey = '',
  }) {
    if (typeof playerId !== 'string' || !playerId.trim() || playerId.startsWith('crowd-')) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Invalid player session.' };
    }
    const cleanId = playerId.trim().slice(0, 80);
    const cachedTransfer = getCachedIdempotentResult('win_to_play', cleanId, idempotencyKey);
    if (cachedTransfer) {
      return cachedTransfer;
    }
    const player = ensurePlayerRecord({
      playerId: cleanId,
      telegramUserId,
      username,
      displayName,
    });
    if (!player) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Could not register player session.' };
    }
    if (player.isRestricted) {
      return {
        ok: false,
        code: 'RESTRICTED',
        error: 'Your account is currently restricted by the Super Admin.',
      };
    }

    const settings = getAppSettings();

    const minTransfer = Math.max(1, Number(settings.minWinToPlayTransfer) || 10);
    const rawAmount = Number(amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return {
        ok: false,
        code: 'INVALID_AMOUNT',
        error: 'Enter a valid transfer amount greater than 0 ETB.',
      };
    }
    const cleanAmount = Math.round(rawAmount * 100) / 100;
    if (cleanAmount < minTransfer) {
      return {
        ok: false,
        code: 'MIN_TRANSFER_NOT_MET',
        error: `Minimum transfer to Play Balance is ${minTransfer} ETB.`,
      };
    }

    const serverPendingWithdrawals = (Array.isArray(store.walletRequests) ? store.walletRequests : [])
      .filter(
        (r) =>
          r &&
          r.playerId === player.playerId &&
          r.type === 'WITHDRAWAL' &&
          r.status === 'pending'
      )
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const availableWin = Math.max(
      0,
      Math.round(((Number(player.winBalance) || 0) - serverPendingWithdrawals) * 100) / 100
    );

    if (cleanAmount > availableWin) {
      return {
        ok: false,
        code: 'INSUFFICIENT_WIN_BALANCE',
        error: `Insufficient Win Balance (available: ${availableWin} ETB).`,
      };
    }

    player.winBalance = Math.max(
      0,
      Math.round(((Number(player.winBalance) || 0) - cleanAmount) * 100) / 100
    );
    player.playBalance = Math.round(((Number(player.playBalance) || 0) + cleanAmount) * 100) / 100;
    player.virtualCredits = player.playBalance;
    player.lastSeenAt = new Date().toISOString();
    saveStore();

    const outcome = {
      ok: true,
      amount: cleanAmount,
      playBalance: player.playBalance,
      winBalance: player.winBalance,
      availableWinBalance: Math.max(
        0,
        Math.round((availableWin - cleanAmount) * 100) / 100
      ),
      hasApprovedFirstDeposit: hasFirstDeposit,
      player,
    };
    setCachedIdempotentResult('win_to_play', cleanId, idempotencyKey, outcome);
    return outcome;
  }

  /* ------------------------------------------------------------------------
     Promo Code Management & Redemption
     ------------------------------------------------------------------------ */

  function normalizePromoCode(raw) {
    if (typeof raw !== 'string') return '';
    return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  }

  function createPromoCode({ code, bonusAmount, maxUses = 100, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const cleanCode = normalizePromoCode(code);
    if (cleanCode.length < 3) {
      return {
        ok: false,
        code: 'INVALID_CODE',
        error: 'Promo code must be 3–24 letters or numbers.',
      };
    }
    const cleanBonus = Number(bonusAmount);
    if (!Number.isInteger(cleanBonus) || cleanBonus < 5 || cleanBonus > 10000) {
      return {
        ok: false,
        code: 'INVALID_AMOUNT',
        error: 'Bonus amount must be a whole number between 5 and 10,000.',
      };
    }
    const cleanMax = Number(maxUses);
    if (!Number.isInteger(cleanMax) || cleanMax < 1 || cleanMax > 10000) {
      return {
        ok: false,
        code: 'INVALID_MAX_USES',
        error: 'Max uses must be a whole number between 1 and 10,000.',
      };
    }

    if (!Array.isArray(store.promoCodes)) {
      store.promoCodes = [];
    }

    const adminId = normalizeNumericTelegramId(adminUserId) || getConfiguredAdminTelegramId();
    const nowIso = new Date().toISOString();
    let existing = store.promoCodes.find((p) => p && p.code === cleanCode);
    if (existing) {
      existing.bonusAmount = cleanBonus;
      existing.maxUses = Math.max(cleanMax, Number(existing.usedCount) || 0);
      existing.active = true;
      existing.updatedAt = nowIso;
    } else {
      existing = {
        code: cleanCode,
        bonusAmount: cleanBonus,
        maxUses: cleanMax,
        usedCount: 0,
        active: true,
        redeemedBy: [],
        createdAt: nowIso,
        createdByAdminId: adminId,
      };
      store.promoCodes.unshift(existing);
    }

    saveStore();
    return { ok: true, promo: existing };
  }

  function togglePromoCode({ code, adminUserId }) {
    if (!isAuthorizedSuperAdmin(adminUserId)) {
      return { ok: false, code: 'ACCESS_DENIED', error: 'Access Denied.' };
    }
    const cleanCode = normalizePromoCode(code);
    if (!Array.isArray(store.promoCodes)) {
      store.promoCodes = [];
    }
    const promo = store.promoCodes.find((p) => p && p.code === cleanCode);
    if (!promo) {
      return { ok: false, code: 'NOT_FOUND', error: `Promo code ${cleanCode} not found.` };
    }
    promo.active = !promo.active;
    promo.updatedAt = new Date().toISOString();
    saveStore();
    return { ok: true, promo };
  }

  function redeemPromoCode({
    playerId,
    telegramUserId = null,
    username = '',
    displayName = 'Player',
    code,
  }) {
    const cleanCode = normalizePromoCode(code);
    if (cleanCode.length < 3) {
      return { ok: false, code: 'INVALID_CODE', error: 'Enter a valid promo code.' };
    }
    const player = ensurePlayerRecord({
      playerId,
      telegramUserId,
      username,
      displayName,
    });
    if (!player) {
      return { ok: false, code: 'INVALID_PLAYER', error: 'Invalid player session.' };
    }
    if (player.isRestricted) {
      return {
        ok: false,
        code: 'RESTRICTED',
        error: 'Your account is currently restricted by the Super Admin.',
      };
    }

    if (!Array.isArray(store.promoCodes)) {
      store.promoCodes = [];
    }
    const promo = store.promoCodes.find((p) => p && p.code === cleanCode);
    if (!promo || !promo.active) {
      return { ok: false, code: 'NOT_FOUND', error: 'Promo code is invalid or inactive.' };
    }
    if (!Array.isArray(promo.redeemedBy)) {
      promo.redeemedBy = [];
    }
    if (promo.redeemedBy.includes(player.playerId)) {
      return {
        ok: false,
        code: 'ALREADY_REDEEMED',
        error: `You have already redeemed promo code ${promo.code}.`,
      };
    }
    if ((Number(promo.usedCount) || 0) >= (Number(promo.maxUses) || 0)) {
      return {
        ok: false,
        code: 'EXPIRED',
        error: `Promo code ${promo.code} has reached its redemption limit.`,
      };
    }

    promo.redeemedBy.push(player.playerId);
    promo.usedCount = (Number(promo.usedCount) || 0) + 1;
    player.playBalance = (Number(player.playBalance) || 0) + promo.bonusAmount;
    player.virtualCredits = player.playBalance;
    player.totalGrantedCredits = (Number(player.totalGrantedCredits) || 0) + promo.bonusAmount;

    saveStore();
    return {
      ok: true,
      code: promo.code,
      bonusAmount: promo.bonusAmount,
      player,
    };
  }

  /* ------------------------------------------------------------------------
     Telegram Message & Inline Keyboard Builders
     ------------------------------------------------------------------------ */

  function resolveEffectiveWebAppUrl(snapPublicUrl = null) {
    return (
      sanitizePublicHttpsUrl(PUBLIC_HTTPS_URL) ||
      sanitizePublicHttpsUrl(WEBAPP_URL) ||
      sanitizePublicHttpsUrl(process.env.PUBLIC_HTTPS_URL) ||
      sanitizePublicHttpsUrl(process.env.WEBAPP_URL) ||
      sanitizePublicHttpsUrl(snapPublicUrl)
    );
  }

  function buildPlayKeyboardRow(publicUrl) {
    const safeUrl = sanitizePublicHttpsUrl(publicUrl);
    if (!safeUrl) return null;
    return [
      {
        text: '🎮 Play FOX BINGO',
        web_app: { url: safeUrl },
      },
    ];
  }

  function buildMainMenuReplyMarkup(publicUrl, isAdmin, settings = getAppSettings()) {
    const rows = [];
    const playRow = buildPlayKeyboardRow(publicUrl);
    if (playRow) {
      rows.push(playRow);
    }
    const inviteBonus = sanitizeIntBound(settings?.inviteBonus, 10, 0, 5000);
    rows.push([
      { text: '💰 Check Balance', callback_data: 'usr:balance' },
      { text: `🤝 Invite Friends (+${inviteBonus} ETB)`, callback_data: 'usr:invite' },
    ]);

    const communityRow = [];
    if (settings.officialChannelUrl) {
      communityRow.push({ text: '📢 Join Our Channel', url: settings.officialChannelUrl });
    } else {
      communityRow.push({ text: '📢 Join Our Channel', callback_data: 'usr:channel' });
    }
    if (settings.supportUsername) {
      communityRow.push({
        text: '💬 Customer Support',
        url: `https://t.me/${settings.supportUsername.replace(/^@+/, '')}`,
      });
    } else {
      communityRow.push({ text: '💬 Customer Support', callback_data: 'usr:support' });
    }
    rows.push(communityRow);

    rows.push([{ text: '📖 Help & Rules', callback_data: 'usr:rules' }]);

    if (isAdmin) {
      rows.push([{ text: '🛡️ Admin Panel', callback_data: 'adm:menu' }]);
    }
    return { inline_keyboard: rows };
  }

  function buildStartReplyMarkup(publicUrl, isAdmin, settings = getAppSettings()) {
    return buildMainMenuReplyMarkup(publicUrl, isAdmin, settings);
  }

  function buildSubmenuNavigationMarkup(publicUrl) {
    const rows = [];
    const playRow = buildPlayKeyboardRow(publicUrl);
    if (playRow) {
      rows.push(playRow);
    }
    rows.push([{ text: '⬅️ Back to Menu', callback_data: 'usr:menu' }]);
    return { inline_keyboard: rows };
  }

  function buildShareContactKeyboardMarkup() {
    return {
      keyboard: [[{ text: '📱 Share Contact', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    };
  }

  function buildWelcomeShareContactText(settings, playerName) {
    const customWelcome = formatBotTemplateMessage(
      settings.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
      settings,
      playerName
    );
    return [
      customWelcome,
      '',
      '👇 Tap 📱 Share Contact below to complete registration and claim your Welcome Bonus in your Play Wallet.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  function buildMainMenuText(player, settings) {
    const playBal = (Number(player?.playBalance ?? player?.virtualCredits) || 0).toFixed(2);
    const winBal = (Number(player?.winBalance) || 0).toFixed(2);
    const inviteBonus = sanitizeIntBound(settings?.inviteBonus, 10, 0, 5000);
    return [
      '🦊 FOXBINGO Menu',
      '',
      `💳 Play Wallet: ${playBal} ETB`,
      `🏆 Win Balance: ${winBal} ETB`,
      `🎁 Invite Bonus: +${inviteBonus} ETB per friend`,
      '',
      'Select an option below:',
    ].join('\n');
  }

  function buildInviteFriendsText(player, settings, publicUrl) {
    const inviteBonus = sanitizeIntBound(settings?.inviteBonus, 10, 0, 5000);
    const tgId = player?.telegramUserId || player?.playerId?.replace(/^tg_/, '') || '';
    const botUser = cachedBotUsername || sanitizeTextField(process.env.TELEGRAM_BOT_USERNAME || '', '', 40).replace(/^@+/, '');
    const botInviteLink = botUser && tgId ? `https://t.me/${botUser}?start=${tgId}` : '';
    const webInviteLink = publicUrl && tgId ? `${publicUrl}/?ref=${tgId}` : '';
    const shareDescription = sanitizeBotMessageText(
      settings?.shareDescription,
      DEFAULT_SHARE_DESCRIPTION,
      360
    );

    const lines = [
      `🤝 Invite Friends & Earn +${inviteBonus} ETB`,
      '',
      shareDescription,
      '',
      `👥 Friends Invited: ${Number(player?.referralsCount) || 0}`,
      `💵 Referral Bonus Earned: ${(Number(player?.referralBonusEarned) || 0).toFixed(2)} ETB`,
    ];
    if (botInviteLink) {
      lines.push('', '🔗 Tap or forward your invite link below:', botInviteLink);
    } else if (webInviteLink) {
      lines.push('', '🔗 Tap or forward your invite link below:', webInviteLink);
    } else if (tgId) {
      lines.push('', `🔑 Your Referral Code: ${tgId}`);
    }
    return lines.join('\n');
  }

  function buildRulesHelpText(settings) {
    const welcomeBonus = sanitizeIntBound(settings?.registrationBonus, 20, 0, 5000);
    const inviteBonus = sanitizeIntBound(settings?.inviteBonus, 10, 0, 5000);
    const firstDepositPct = sanitizeIntBound(settings?.firstDepositBonusPercent, 10, 0, 200);
    const lines = [
      '📖 FOXBINGO · Help & Rules',
      '',
      '1. Pick a Stake (10, 25, or 50 ETB) and lock up to 3 Cartellas during the 45-second intermission.',
      '2. Numbers 1–75 are drawn live every 3.5 seconds. Match Any Line, Two Lines, Four Corners, X-Pattern, or Full House to win 80% of the Derash prize pool.',
      `3. Welcome Bonus: New verified players receive ${welcomeBonus}.00 ETB in their Play Wallet upon sharing contact.`,
      `4. Invite Bonus: Earn +${inviteBonus}.00 ETB per referred friend${firstDepositPct > 0 ? `, plus +${firstDepositPct}% on your first approved deposit` : ''}.`,
      '5. Play Wallet is used first to buy cartellas; if Play Wallet runs out, Win Balance is used automatically. Withdrawals require first approved deposit when enabled.',
      '6. 🔞 18+ Only · Play Responsibly: Please play within your limits and set a personal budget.',
    ];
    if (settings.supportUsername) {
      lines.push('', `💬 Customer Support: ${settings.supportUsername}`);
    }
    if (settings.officialChannelUrl) {
      lines.push(`📢 Official Channel: ${settings.officialChannelUrl}`);
    }
    return lines.join('\n');
  }

  function buildRequestPresetMarkup() {
    return {
      inline_keyboard: [
        [
          { text: '+50 Credits', callback_data: 'usr:req_amt:50' },
          { text: '+100 Credits', callback_data: 'usr:req_amt:100' },
          { text: '+250 Credits', callback_data: 'usr:req_amt:250' },
        ],
        [
          { text: '+500 Credits', callback_data: 'usr:req_amt:500' },
          { text: '+1000 Credits', callback_data: 'usr:req_amt:1000' },
        ],
        [{ text: '📊 My Credits & Requests', callback_data: 'usr:balance' }],
      ],
    };
  }

  function formatPlayerBalanceText(player) {
    const playBal = (Number(player.playBalance ?? player.virtualCredits) || 0).toFixed(2);
    const winBal = (Number(player.winBalance) || 0).toFixed(2);
    const totalBal = (Number(playBal) + Number(winBal)).toFixed(2);
    const lines = [
      '💰 FOXBINGO · Wallet Balance',
      '',
      `Player ID: ${player.playerId}`,
      `Username: ${formatUsernameDisplay(player.username, player.displayName)}`,
      `💳 Play Wallet: ${playBal} ETB`,
      `🏆 Win Balance: ${winBal} ETB`,
      `💵 Total Balance: ${totalBal} ETB`,
      `🤝 Referrals: ${Number(player.referralsCount) || 0} (${(Number(player.referralBonusEarned) || 0).toFixed(2)} ETB earned)`,
      `Account Status: ${player.isRestricted ? 'Restricted' : 'Active'}`,
    ];
    return lines.join('\n');
  }

  function buildAdminMainMenuView() {
    const pendingCount = store.requests.filter((r) => r.status === 'PENDING').length;
    const totalPlayers = Object.keys(store.players).length;
    const snap = getRoomSnapshot();
    const adminId = getConfiguredAdminTelegramId();

    const text = [
      '🛡️ DIL BINGO · Super Admin Panel',
      'Academic Virtual-Credit Demonstration',
      '',
      `Verified Super Admin ID: ${adminId}`,
      `Pending Requests: ${pendingCount}`,
      `Tracked Players: ${totalPlayers}`,
      `Active Room: #${snap.roomNumber} (${snap.phase} · ${snap.playersCount}/${snap.maxPlayers})`,
      '',
      'Select an Admin Menu section:',
    ].join('\n');

    const reply_markup = {
      inline_keyboard: [
        [{ text: '1. 📊 Admin Dashboard', callback_data: 'adm:dash' }],
        [{ text: `2. ⏳ Pending Virtual Credit Requests (${pendingCount})`, callback_data: 'adm:pend:0' }],
        [{ text: '3. 📜 Request History', callback_data: 'adm:hist:0' }],
        [{ text: '4. 👥 Player Management', callback_data: 'adm:pl:l:0' }],
        [{ text: '5. 🎲 Game Statistics', callback_data: 'adm:stats' }],
        [{ text: '🔄 Refresh Menu', callback_data: 'adm:menu' }],
      ],
    };
    return { text, reply_markup };
  }

  function buildAdminDashboardView() {
    const snap = getRoomSnapshot();
    const pending = store.requests.filter((r) => r.status === 'PENDING').length;
    const approved = store.requests.filter((r) => r.status === 'APPROVED').length;
    const rejected = store.requests.filter((r) => r.status === 'REJECTED').length;
    const playersList = Object.values(store.players);
    const restrictedCount = playersList.filter((p) => p.isRestricted).length;
    const totalGranted = playersList.reduce((sum, p) => sum + (Number(p.totalGrantedCredits) || 0), 0);

    const text = [
      '📊 1. ADMIN DASHBOARD',
      `Super Admin ID: ${getConfiguredAdminTelegramId()}`,
      '',
      'Virtual Credit Queue (Academic Demo):',
      `• Pending Requests: ${pending}`,
      `• Approved Requests: ${approved}`,
      `• Rejected Requests: ${rejected}`,
      `• Total Virtual Credits Granted: ${totalGranted}`,
      '',
      'Players Overview:',
      `• Registered Players: ${playersList.length}`,
      `• Restricted Players: ${restrictedCount}`,
      '',
      'Live Multiplayer Room:',
      `• Room #${snap.roomNumber} · ${snap.phase} (${snap.secondsLeft}s)`,
      `• Active Seats: ${snap.playersCount} / ${snap.maxPlayers} (Humans: ${snap.humanPlayersCount})`,
      `• DERASH Pool: ${snap.derash} Virtual Credits`,
      `• Host Mode: ${snap.hostMode} (${snap.platform})`,
    ].join('\n');

    return {
      text,
      reply_markup: {
        inline_keyboard: [
          [{ text: `⏳ Review Pending (${pending})`, callback_data: 'adm:pend:0' }],
          [
            { text: '🎲 Game Statistics', callback_data: 'adm:stats' },
            { text: '🔄 Refresh', callback_data: 'adm:dash' },
          ],
          [{ text: '⬅️ Back to Admin Menu', callback_data: 'adm:menu' }],
        ],
      },
    };
  }

  function buildPendingRequestsView(page = 0) {
    const pending = store.requests.filter((r) => r.status === 'PENDING');
    const totalPages = Math.max(1, Math.ceil(pending.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = pending.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const lines = [
      `⏳ 2. PENDING VIRTUAL CREDIT REQUESTS (${pending.length})`,
      pending.length > 0 ? `Page ${safePage + 1} of ${totalPages} — tap a request to review:` : '',
    ];

    if (slice.length === 0) {
      lines.push('No pending virtual credit requests right now.');
    } else {
      for (const req of slice) {
        lines.push(
          `• ${req.id} | ${req.playerId} | ${formatUsernameDisplay(req.username, req.displayName)} | +${req.requestedCredits} Credits | ${formatUtcTimestamp(req.createdAt)} | ${req.status}`
        );
      }
    }

    const keyboard = slice.map((req) => [
      {
        text: `🔎 ${req.id} · ${formatUsernameDisplay(req.username, req.displayName)} · +${req.requestedCredits}`,
        callback_data: `adm:rq:v:${req.id}`,
      },
    ]);

    const navRow = [];
    if (safePage > 0) navRow.push({ text: '⬅️ Prev', callback_data: `adm:pend:${safePage - 1}` });
    if (safePage + 1 < totalPages) navRow.push({ text: 'Next ➡️', callback_data: `adm:pend:${safePage + 1}` });
    if (navRow.length > 0) keyboard.push(navRow);

    keyboard.push([
      { text: '🔄 Refresh', callback_data: `adm:pend:${safePage}` },
      { text: '⬅️ Admin Menu', callback_data: 'adm:menu' },
    ]);

    return {
      text: lines.filter(Boolean).join('\n'),
      reply_markup: { inline_keyboard: keyboard },
    };
  }

  function buildRequestDetailText(req) {
    const lines = [
      `📄 VIRTUAL CREDIT REQUEST · ${req.id}`,
      '',
      `Player ID: ${req.playerId}${req.telegramUserId ? ` (TG ${req.telegramUserId})` : ''}`,
      `Username: ${formatUsernameDisplay(req.username, req.displayName)}`,
      `Display Name: ${req.displayName || 'Player'}`,
      `Requested Virtual Credits: ${req.requestedCredits}`,
      `Request Date: ${formatUtcTimestamp(req.createdAt)}`,
      `Status: ${req.status}`,
    ];
    if (req.status !== 'PENDING') {
      lines.push(
        '',
        `Decision: ${req.decision || req.status}`,
        `Admin ID: ${req.reviewedByAdminId || 'N/A'}`,
        `Decision Time: ${formatUtcTimestamp(req.reviewedAt)}`
      );
    }
    return lines.join('\n');
  }

  function buildRequestDetailView(requestId) {
    const req = store.requests.find((r) => r.id === requestId);
    if (!req) {
      return {
        text: `Request ${requestId} was not found.`,
        reply_markup: {
          inline_keyboard: [[{ text: '⬅️ Back to Pending', callback_data: 'adm:pend:0' }]],
        },
      };
    }

    const keyboard = [];
    if (req.status === 'PENDING') {
      keyboard.push([
        { text: '✅ Approve', callback_data: `adm:rq:aa:${req.id}` },
        { text: '❌ Reject', callback_data: `adm:rq:ra:${req.id}` },
      ]);
      keyboard.push([{ text: '⬅️ Back to Pending', callback_data: 'adm:pend:0' }]);
    } else {
      keyboard.push([
        { text: '📜 Request History', callback_data: 'adm:hist:0' },
        { text: '🏠 Admin Menu', callback_data: 'adm:menu' },
      ]);
    }

    return {
      text: buildRequestDetailText(req),
      reply_markup: { inline_keyboard: keyboard },
    };
  }

  function buildRequestConfirmationView(requestId, actionType) {
    const req = store.requests.find((r) => r.id === requestId);
    if (!req) {
      return {
        ok: false,
        alert: `Request ${requestId} not found.`,
      };
    }
    if (req.status !== 'PENDING') {
      return {
        ok: false,
        alert: `Already ${req.status} by Admin ${req.reviewedByAdminId || 'N/A'}. Duplicate actions are blocked.`,
      };
    }

    const isApprove = actionType === 'APPROVE';
    const text = [
      isApprove ? '⚠️ CONFIRM VIRTUAL CREDIT APPROVAL' : '⚠️ CONFIRM VIRTUAL CREDIT REJECTION',
      '',
      `Request ID: ${req.id}`,
      `Player ID: ${req.playerId}`,
      `Username: ${formatUsernameDisplay(req.username, req.displayName)}`,
      `Requested Virtual Credits: ${req.requestedCredits}`,
      `Request Date: ${formatUtcTimestamp(req.createdAt)}`,
      `Current Status: ${req.status}`,
      '',
      isApprove
        ? `Confirm approving +${req.requestedCredits} virtual credits for this player?`
        : 'Confirm rejecting this virtual credit request?',
    ].join('\n');

    return {
      ok: true,
      text,
      reply_markup: {
        inline_keyboard: [
          [
            isApprove
              ? { text: `✅ Confirm Approve (+${req.requestedCredits})`, callback_data: `adm:rq:ac:${req.id}` }
              : { text: '❌ Confirm Reject', callback_data: `adm:rq:rc:${req.id}` },
          ],
          [{ text: '↩️ Cancel', callback_data: `adm:rq:v:${req.id}` }],
        ],
      },
    };
  }

  function buildRequestHistoryView(page = 0) {
    const decided = store.requests.filter((r) => r.status !== 'PENDING');
    const totalPages = Math.max(1, Math.ceil(decided.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = decided.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const lines = [
      `📜 3. REQUEST HISTORY (${decided.length})`,
      decided.length > 0 ? `Page ${safePage + 1} of ${totalPages}:` : '',
    ];

    if (slice.length === 0) {
      lines.push('No approved or rejected requests recorded yet.');
    } else {
      for (const req of slice) {
        lines.push(
          `• ${req.id} | ${req.decision || req.status} | +${req.requestedCredits} | ${formatUsernameDisplay(req.username, req.displayName)} (${req.playerId}) | Admin ${req.reviewedByAdminId || 'N/A'} | ${formatUtcTimestamp(req.reviewedAt)}`
        );
      }
    }

    const keyboard = slice.map((req) => [
      {
        text: `${req.status === 'APPROVED' ? '✅' : '❌'} ${req.id} · ${formatUsernameDisplay(req.username, req.displayName)} · ${req.requestedCredits}`,
        callback_data: `adm:rq:v:${req.id}`,
      },
    ]);

    const navRow = [];
    if (safePage > 0) navRow.push({ text: '⬅️ Prev', callback_data: `adm:hist:${safePage - 1}` });
    if (safePage + 1 < totalPages) navRow.push({ text: 'Next ➡️', callback_data: `adm:hist:${safePage + 1}` });
    if (navRow.length > 0) keyboard.push(navRow);

    keyboard.push([
      { text: '🔄 Refresh', callback_data: `adm:hist:${safePage}` },
      { text: '⬅️ Admin Menu', callback_data: 'adm:menu' },
    ]);

    return {
      text: lines.filter(Boolean).join('\n'),
      reply_markup: { inline_keyboard: keyboard },
    };
  }

  function buildPlayerListView(page = 0) {
    const players = Object.values(store.players).sort((a, b) =>
      String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || ''))
    );
    const totalPages = Math.max(1, Math.ceil(players.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = players.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const lines = [
      `👥 4. PLAYER MANAGEMENT (${players.length})`,
      players.length > 0 ? `Page ${safePage + 1} of ${totalPages} — select a player:` : '',
    ];

    if (slice.length === 0) {
      lines.push('No players recorded yet.');
    } else {
      for (const p of slice) {
        lines.push(
          `• ${p.refId} | ${p.playerId} | ${formatUsernameDisplay(p.username, p.displayName)} | Credits: ${p.virtualCredits} | ${p.isRestricted ? 'Restricted' : 'Active'}`
        );
      }
    }

    const keyboard = slice.map((p) => [
      {
        text: `${p.isRestricted ? '🚫' : '👤'} ${formatUsernameDisplay(p.username, p.displayName)} · ${p.virtualCredits} Cr`,
        callback_data: `adm:pl:v:${p.refId}`,
      },
    ]);

    const navRow = [];
    if (safePage > 0) navRow.push({ text: '⬅️ Prev', callback_data: `adm:pl:l:${safePage - 1}` });
    if (safePage + 1 < totalPages) navRow.push({ text: 'Next ➡️', callback_data: `adm:pl:l:${safePage + 1}` });
    if (navRow.length > 0) keyboard.push(navRow);

    keyboard.push([
      { text: '🔄 Refresh', callback_data: `adm:pl:l:${safePage}` },
      { text: '⬅️ Admin Menu', callback_data: 'adm:menu' },
    ]);

    return {
      text: lines.filter(Boolean).join('\n'),
      reply_markup: { inline_keyboard: keyboard },
    };
  }

  function buildPlayerDetailView(playerRef) {
    const p = findPlayerByRef(playerRef);
    if (!p) {
      return {
        text: 'Player record was not found.',
        reply_markup: {
          inline_keyboard: [[{ text: '⬅️ Back to Players', callback_data: 'adm:pl:l:0' }]],
        },
      };
    }

    const text = [
      `👤 PLAYER PROFILE · ${p.refId}`,
      '',
      `Player ID: ${p.playerId}`,
      `Telegram ID: ${p.telegramUserId || 'Browser Guest'}`,
      `Username: ${formatUsernameDisplay(p.username, p.displayName)}`,
      `Display Name: ${p.displayName}`,
      `Virtual Credits: ${p.virtualCredits}`,
      `Total Admin-Granted Credits: ${p.totalGrantedCredits}`,
      `Rounds Played: ${p.roundsPlayed}`,
      `Wins: ${p.winsCount} (Total Won: ${p.totalWonCredits})`,
      `Status: ${p.isRestricted ? '🚫 Restricted' : '✅ Active'}`,
      `Last Seen: ${formatUtcTimestamp(p.lastSeenAt)}`,
    ].join('\n');

    return {
      text,
      reply_markup: {
        inline_keyboard: [
          [
            { text: '➕ Grant +100 Virtual Credits', callback_data: `adm:pl:ga:${p.refId}` },
          ],
          [
            {
              text: p.isRestricted ? '✅ Unrestrict Player' : '🚫 Restrict Player',
              callback_data: `adm:pl:ba:${p.refId}`,
            },
          ],
          [{ text: '⬅️ Back to Players', callback_data: 'adm:pl:l:0' }],
        ],
      },
    };
  }

  function buildGameStatsView() {
    const snap = getRoomSnapshot();
    const gs = store.gameStats;
    const lines = [
      '🎲 5. GAME STATISTICS',
      '',
      'Live Room Status:',
      `• Room: #${snap.roomNumber}`,
      `• Phase: ${snap.phase} (${snap.secondsLeft}s remaining)`,
      `• Active Seats: ${snap.playersCount} / ${snap.maxPlayers} (Humans: ${snap.humanPlayersCount})`,
      `• Current Derash Pool: ${snap.derash} Virtual Credits`,
      '',
      'Cumulative Arena Metrics:',
      `• Rounds Completed: ${gs.totalRoundsCompleted}`,
      `• Total Balls Drawn: ${gs.totalBallsDrawn}`,
      `• Cartellas Locked: ${gs.totalCartellasLocked}`,
      `• Total Virtual Stakes: ${gs.totalStakesVirtualCredits}`,
      `• Total Derash Awarded: ${gs.totalDerashAwarded}`,
      `• Human Wins: ${gs.humanWins} | Bot Wins (0-human rounds): ${gs.botWins}`,
    ];

    if (Array.isArray(gs.recentWinners) && gs.recentWinners.length > 0) {
      lines.push('', 'Recent Winners:');
      for (const w of gs.recentWinners.slice(0, 3)) {
        lines.push(`• ${w.winnerName} · #${w.cartellaId} · ${w.patternName} · +${w.pot}`);
      }
    }

    return {
      text: lines.join('\n'),
      reply_markup: {
        inline_keyboard: [
          [{ text: '🔄 Refresh Stats', callback_data: 'adm:stats' }],
          [{ text: '⬅️ Back to Admin Menu', callback_data: 'adm:menu' }],
        ],
      },
    };
  }

  /* ------------------------------------------------------------------------
     Update Dispatcher (Shared by Production Polling & Unit Verification)
     ------------------------------------------------------------------------ */

  async function sendOrEditMessage(callTelegramApi, chatId, messageId, payload) {
    if (messageId) {
      try {
        await callTelegramApi('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          ...payload,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('message is not modified')) return;
      }
    }
    await callTelegramApi('sendMessage', {
      chat_id: chatId,
      ...payload,
    });
  }

  async function notifyPlayerDecision(callTelegramApi, req, decision) {
    const targetChatId = req.chatId || req.telegramUserId;
    if (!targetChatId) return false;
    const isApproved = decision === 'APPROVED';
    const text = isApproved
      ? [
          '✅ Virtual Credit Request Approved!',
          '',
          `Request ID: ${req.id}`,
          `Player ID: ${req.playerId}`,
          `Credited: +${req.requestedCredits} Virtual Credits`,
          `Decision: APPROVED`,
          `Admin ID: ${req.reviewedByAdminId}`,
          `Time: ${formatUtcTimestamp(req.reviewedAt)}`,
          '',
          'Academic virtual-credit demonstration — credits sync automatically in DIL BINGO.',
        ].join('\n')
      : [
          '❌ Virtual Credit Request Rejected',
          '',
          `Request ID: ${req.id}`,
          `Player ID: ${req.playerId}`,
          `Requested: ${req.requestedCredits} Virtual Credits`,
          `Decision: REJECTED`,
          `Admin ID: ${req.reviewedByAdminId}`,
          `Time: ${formatUtcTimestamp(req.reviewedAt)}`,
          '',
          'Academic virtual-credit demonstration.',
        ].join('\n');

    try {
      await callTelegramApi('sendMessage', {
        chat_id: targetChatId,
        text,
      });
      return true;
    } catch {
      return false;
    }
  }

  async function notifyAdminNewRequest(callTelegramApi, req) {
    const adminIds = getConfiguredAdminTelegramIds();
    if (adminIds.length === 0) return;
    const text = [
      '🔔 New Virtual Credit Request',
      '',
      `Request ID: ${req.id}`,
      `Player ID: ${req.playerId}`,
      `Username: ${formatUsernameDisplay(req.username, req.displayName)}`,
      `Requested Virtual Credits: ${req.requestedCredits}`,
      `Request Date: ${formatUtcTimestamp(req.createdAt)}`,
      `Status: ${req.status}`,
    ].join('\n');

    await Promise.allSettled(
      adminIds
        .filter((adminId) => String(req.telegramUserId) !== adminId)
        .map((adminId) =>
          callTelegramApi('sendMessage', {
            chat_id: adminId,
            text,
            reply_markup: {
              inline_keyboard: [
                [{ text: `🔎 Review ${req.id}`, callback_data: `adm:rq:v:${req.id}` }],
                [{ text: '🛡️ Open Admin Menu', callback_data: 'adm:menu' }],
              ],
            },
          })
        )
    );
  }

  async function handleTelegramMessage(message, callTelegramApi) {
    if (!message || !message.chat?.id) return;
    const chatId = message.chat.id;
    const from = message.from || {};

    const snap = getRoomSnapshot();
    const effectiveUrl = resolveEffectiveWebAppUrl(snap.publicUrl);
    const isAdmin = isAuthorizedSuperAdmin(from.id, from);

    if (message.contact && message.contact.phone_number) {
      const contactUserId = message.contact.user_id;
      if (contactUserId && String(contactUserId) !== String(from.id)) {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: '⚠️ Please share your own Telegram contact using the 📱 Share Contact button.',
          reply_markup: buildShareContactKeyboardMarkup(),
        });
        return;
      }
      const player = upsertPlayerFromTelegram(from, chatId);
      const cleanPhone = sanitizePhoneNumber(String(message.contact.phone_number));
      if (player && cleanPhone) {
        player.phoneNumber = cleanPhone;
        player.isTelegramRegistered = true;
        checkAndLinkPhone(player, cleanPhone);
        const bonusResult = awardRegistrationAndInviteBonuses(player, { queueRegGrantForWs: true });
        saveStore();

        const settings = bonusResult.settings || getAppSettings();
        const playerName =
          player.displayName || sanitizeTextField(from?.first_name, 'Player', 20);
        const regHeader = bonusResult.registrationBonusBlocked
          ? [
              '✅ Contact Synced!',
              `📱 Phone: ${cleanPhone}`,
              '⚠️ Welcome Bonus was skipped because this phone number is already associated with another account.',
            ].join('\n')
          : [
              formatBotTemplateMessage(
                settings.registrationCompleteMessage || DEFAULT_REG_COMPLETE_MESSAGE,
                settings,
                playerName
              ),
              '',
              `📱 Verified Phone: ${cleanPhone}`,
              `💳 Play Wallet Balance: ${(Number(player.playBalance) || 0).toFixed(2)} ETB`,
            ].join('\n');

        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: regHeader,
          reply_markup: { remove_keyboard: true },
        });

        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: buildMainMenuText(player, settings),
          reply_markup: buildMainMenuReplyMarkup(effectiveUrl, isAdmin, settings),
        });
      }
      return;
    }

    if (typeof message.text !== 'string') return;
    const parts = message.text.trim().split(/\s+/);
    const commandToken = parts[0].toLowerCase().split('@')[0];

    // Every admin command verifies the Telegram user ID against ADMIN_TELEGRAM_ID
    if (commandToken === '/admin') {
      if (!isAdmin) {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: '⛔ Access Denied. You are not authorized to access DIL BINGO Admin controls.',
        });
        return;
      }
      const view = buildAdminMainMenuView();
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        ...view,
      });
      return;
    }

    if (commandToken === '/start') {
      const player = upsertPlayerFromTelegram(from, chatId);
      if (player && parts.length >= 2) {
        applyReferralAttribution(player, parts[1]);
      }
      saveStore();

      const settings = getAppSettings();
      const playerName =
        player?.displayName || sanitizeTextField(from?.first_name, 'Player', 20);
      const isRegistered = Boolean(player && (player.isTelegramRegistered || player.phoneNumber));

      if (!isRegistered) {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: buildWelcomeShareContactText(settings, playerName),
          reply_markup: buildShareContactKeyboardMarkup(),
        });
        return;
      }

      awardRegistrationAndInviteBonuses(player, { queueRegGrantForWs: true });
      saveStore();

      const customWelcome = formatBotTemplateMessage(
        settings.welcomeMessage || DEFAULT_WELCOME_MESSAGE,
        settings,
        playerName
      );
      const segments = [
        customWelcome,
        `💳 Play Wallet: ${(Number(player.playBalance) || 0).toFixed(2)} ETB | 🏆 Win Balance: ${(Number(player.winBalance) || 0).toFixed(2)} ETB`,
      ].filter(Boolean);

      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: segments.join('\n\n'),
        reply_markup: buildMainMenuReplyMarkup(effectiveUrl, isAdmin, settings),
      });
      return;
    }

    if (commandToken === '/menu') {
      const player = upsertPlayerFromTelegram(from, chatId);
      const settings = getAppSettings();
      if (player && !player.isTelegramRegistered && !player.phoneNumber) {
        const playerName =
          player.displayName || sanitizeTextField(from?.first_name, 'Player', 20);
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: buildWelcomeShareContactText(settings, playerName),
          reply_markup: buildShareContactKeyboardMarkup(),
        });
        return;
      }
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: buildMainMenuText(player, settings),
        reply_markup: buildMainMenuReplyMarkup(effectiveUrl, isAdmin, settings),
      });
      return;
    }

    if (commandToken === '/phone' || commandToken === '/contact') {
      upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: '📱 Tap the button below to share and sync your contact with your FOXBINGO profile:',
        reply_markup: buildShareContactKeyboardMarkup(),
      });
      return;
    }

    if (commandToken === '/invite') {
      const player = upsertPlayerFromTelegram(from, chatId);
      const settings = getAppSettings();
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: buildInviteFriendsText(player, settings, effectiveUrl),
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (commandToken === '/rules' || commandToken === '/help') {
      const settings = getAppSettings();
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: buildRulesHelpText(settings),
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (commandToken === '/status') {
      const playRow = buildPlayKeyboardRow(effectiveUrl);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: getRoomStatusMessage(),
        reply_markup: playRow ? { inline_keyboard: [playRow] } : undefined,
      });
      return;
    }

    if (commandToken === '/url') {
      const text = effectiveUrl
        ? `FOXBINGO Mini App URL:\n${effectiveUrl}\n\nUse this HTTPS URL in @BotFather (/newapp or /setmenubutton).`
        : 'FOXBINGO Mini App HTTPS URL is not configured yet.\nSet PUBLIC_HTTPS_URL or WEBAPP_URL to a public https:// URL to enable the 🎮 Play FOX BINGO button.';
      const playRow = buildPlayKeyboardRow(effectiveUrl);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text,
        reply_markup: playRow ? { inline_keyboard: [playRow] } : undefined,
      });
      return;
    }

    if (commandToken === '/balance') {
      const player = upsertPlayerFromTelegram(from, chatId);
      if (!player) {
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: 'Could not identify your Telegram account.',
        });
        return;
      }
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: formatPlayerBalanceText(player),
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (commandToken === '/request' || commandToken === '/credits') {
      if (parts.length >= 2) {
        const result = createVirtualCreditRequest({
          from,
          chatId,
          requestedCredits: Number(parts[1]),
        });
        if (!result.ok) {
          await callTelegramApi('sendMessage', {
            chat_id: chatId,
            text: `⚠️ ${result.error}`,
          });
          return;
        }
        const req = result.request;
        await callTelegramApi('sendMessage', {
          chat_id: chatId,
          text: [
            '⏳ Virtual Credit Request Submitted',
            '',
            `Request ID: ${req.id}`,
            `Player ID: ${req.playerId}`,
            `Username: ${formatUsernameDisplay(req.username, req.displayName)}`,
            `Requested Virtual Credits: ${req.requestedCredits}`,
            `Request Date: ${formatUtcTimestamp(req.createdAt)}`,
            `Status: ${req.status}`,
            '',
            'Waiting for Super Admin approval.',
          ].join('\n'),
        });
        await notifyAdminNewRequest(callTelegramApi, req);
        return;
      }

      upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: '💎 Request Academic Virtual Credits\n\nChoose an amount below or send /request <amount> (10–5000). No real money or payment processing is used.',
        reply_markup: buildRequestPresetMarkup(),
      });
    }
  }

  async function handleCallbackQuery(callbackQuery, callTelegramApi) {
    if (!callbackQuery || !callbackQuery.id) return;
    const data = typeof callbackQuery.data === 'string' ? callbackQuery.data : '';
    const from = callbackQuery.from || {};
    const chatId = callbackQuery.message?.chat?.id ?? from.id;
    const messageId = callbackQuery.message?.message_id;

    // Strict server-side Super Admin verification on EVERY adm:* callback action
    if (data.startsWith('adm:')) {
      if (!isAuthorizedSuperAdmin(from.id, from)) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: callbackQuery.id,
          text: '⛔ Access Denied. Super Admin only.',
          show_alert: true,
        }).catch(() => {});
        if (chatId) {
          await callTelegramApi('sendMessage', {
            chat_id: chatId,
            text: '⛔ Access Denied. You are not authorized to perform DIL BINGO Admin actions.',
          }).catch(() => {});
        }
        return;
      }

      if (data === 'adm:menu') {
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildAdminMainMenuView());
        return;
      }

      if (data === 'adm:dash') {
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildAdminDashboardView());
        return;
      }

      if (data === 'adm:stats') {
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildGameStatsView());
        return;
      }

      if (data.startsWith('adm:pend:')) {
        const page = Number(data.slice('adm:pend:'.length)) || 0;
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildPendingRequestsView(page));
        return;
      }

      if (data.startsWith('adm:hist:')) {
        const page = Number(data.slice('adm:hist:'.length)) || 0;
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildRequestHistoryView(page));
        return;
      }

      if (data.startsWith('adm:rq:v:')) {
        const reqId = data.slice('adm:rq:v:'.length);
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildRequestDetailView(reqId));
        return;
      }

      if (data.startsWith('adm:rq:aa:') || data.startsWith('adm:rq:ra:')) {
        const isApprove = data.startsWith('adm:rq:aa:');
        const reqId = data.slice(isApprove ? 'adm:rq:aa:'.length : 'adm:rq:ra:'.length);
        const confirmView = buildRequestConfirmationView(reqId, isApprove ? 'APPROVE' : 'REJECT');
        if (!confirmView.ok) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: confirmView.alert,
            show_alert: true,
          }).catch(() => {});
          await sendOrEditMessage(callTelegramApi, chatId, messageId, buildRequestDetailView(reqId));
          return;
        }
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: confirmView.text,
          reply_markup: confirmView.reply_markup,
        });
        return;
      }

      if (data.startsWith('adm:rq:ac:') || data.startsWith('adm:rq:rc:')) {
        const isApprove = data.startsWith('adm:rq:ac:');
        const reqId = data.slice(isApprove ? 'adm:rq:ac:'.length : 'adm:rq:rc:'.length);
        const outcome = decideVirtualCreditRequest({
          requestId: reqId,
          decision: isApprove ? 'APPROVED' : 'REJECTED',
          adminUserId: from.id,
        });

        if (!outcome.ok) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: outcome.error,
            show_alert: true,
          }).catch(() => {});
          await sendOrEditMessage(callTelegramApi, chatId, messageId, buildRequestDetailView(reqId));
          return;
        }

        const notified = await notifyPlayerDecision(callTelegramApi, outcome.request, outcome.request.decision);
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: callbackQuery.id,
          text: `${outcome.request.id} ${outcome.request.decision}.`,
        }).catch(() => {});

        const detailText = [
          buildRequestDetailText(outcome.request),
          '',
          `Player Notification: ${notified ? 'Sent via Telegram ✅' : 'Queued for WebApp / chat unreachable'}`,
          outcome.player ? `Updated Virtual Credits: ${outcome.player.virtualCredits}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: detailText,
          reply_markup: {
            inline_keyboard: [
              [{ text: '⏳ Back to Pending Requests', callback_data: 'adm:pend:0' }],
              [
                { text: '📜 Request History', callback_data: 'adm:hist:0' },
                { text: '🏠 Admin Menu', callback_data: 'adm:menu' },
              ],
            ],
          },
        });
        return;
      }

      if (data.startsWith('adm:pl:l:')) {
        const page = Number(data.slice('adm:pl:l:'.length)) || 0;
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildPlayerListView(page));
        return;
      }

      if (data.startsWith('adm:pl:v:')) {
        const refId = data.slice('adm:pl:v:'.length);
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildPlayerDetailView(refId));
        return;
      }

      if (data.startsWith('adm:pl:ga:')) {
        const refId = data.slice('adm:pl:ga:'.length);
        const p = findPlayerByRef(refId);
        if (!p) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: 'Player not found.',
            show_alert: true,
          }).catch(() => {});
          return;
        }
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: [
            '⚠️ CONFIRM DIRECT VIRTUAL CREDIT GRANT',
            '',
            `Player ID: ${p.playerId}`,
            `Username: ${formatUsernameDisplay(p.username, p.displayName)}`,
            'Grant Amount: +100 Virtual Credits',
            '',
            'Confirm granting +100 academic virtual credits?',
          ].join('\n'),
          reply_markup: {
            inline_keyboard: [
              [{ text: '✅ Confirm +100 Credits', callback_data: `adm:pl:gc:${p.refId}` }],
              [{ text: '↩️ Cancel', callback_data: `adm:pl:v:${p.refId}` }],
            ],
          },
        });
        return;
      }

      if (data.startsWith('adm:pl:gc:')) {
        const refId = data.slice('adm:pl:gc:'.length);
        const res = adminGrantBonusCredits({ playerRef: refId, amount: 100, adminUserId: from.id });
        if (!res.ok) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: res.error,
            show_alert: true,
          }).catch(() => {});
          return;
        }
        await notifyPlayerDecision(callTelegramApi, res.auditRecord, 'APPROVED');
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: callbackQuery.id,
          text: `Granted +100 virtual credits to ${res.player.playerId}.`,
        }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildPlayerDetailView(refId));
        return;
      }

      if (data.startsWith('adm:pl:ba:')) {
        const refId = data.slice('adm:pl:ba:'.length);
        const p = findPlayerByRef(refId);
        if (!p) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: 'Player not found.',
            show_alert: true,
          }).catch(() => {});
          return;
        }
        await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
        const nextAction = p.isRestricted ? 'UNRESTRICT' : 'RESTRICT';
        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: [
            `⚠️ CONFIRM ${nextAction} PLAYER`,
            '',
            `Player ID: ${p.playerId}`,
            `Username: ${formatUsernameDisplay(p.username, p.displayName)}`,
            `Current Status: ${p.isRestricted ? 'Restricted' : 'Active'}`,
            '',
            p.isRestricted
              ? 'Restore this player’s room access?'
              : 'Restrict this player from locking cartellas or requesting credits?',
          ].join('\n'),
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: p.isRestricted ? '✅ Confirm Unrestrict' : '🚫 Confirm Restrict',
                  callback_data: `adm:pl:bc:${p.refId}`,
                },
              ],
              [{ text: '↩️ Cancel', callback_data: `adm:pl:v:${p.refId}` }],
            ],
          },
        });
        return;
      }

      if (data.startsWith('adm:pl:bc:')) {
        const refId = data.slice('adm:pl:bc:'.length);
        const res = adminTogglePlayerRestriction({ playerRef: refId, adminUserId: from.id });
        if (!res.ok) {
          await callTelegramApi('answerCallbackQuery', {
            callback_query_id: callbackQuery.id,
            text: res.error,
            show_alert: true,
          }).catch(() => {});
          return;
        }
        const targetChat = res.player.chatId || res.player.telegramUserId;
        if (targetChat) {
          await callTelegramApi('sendMessage', {
            chat_id: targetChat,
            text: res.player.isRestricted
              ? '🚫 Your DIL BINGO demo account has been restricted by the Super Admin.'
              : '✅ Your DIL BINGO demo account restriction has been lifted by the Super Admin.',
          }).catch(() => {});
        }
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: callbackQuery.id,
          text: res.player.isRestricted ? 'Player restricted.' : 'Player unrestricted.',
        }).catch(() => {});
        await sendOrEditMessage(callTelegramApi, chatId, messageId, buildPlayerDetailView(refId));
        return;
      }

      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      return;
    }

    // Player callbacks (usr:*)
    const snap = getRoomSnapshot();
    const effectiveUrl = resolveEffectiveWebAppUrl(snap.publicUrl);
    const settings = getAppSettings();
    const isAdmin = isAuthorizedSuperAdmin(from.id, from);

    if (data === 'usr:menu') {
      const player = upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      await sendOrEditMessage(callTelegramApi, chatId, messageId, {
        text: buildMainMenuText(player, settings),
        reply_markup: buildMainMenuReplyMarkup(effectiveUrl, isAdmin, settings),
      });
      return;
    }

    if (data === 'usr:req_menu') {
      upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: '💎 Request Academic Virtual Credits\n\nTap an amount below or send /request <amount> (10–5000).',
        reply_markup: buildRequestPresetMarkup(),
      });
      return;
    }

    if (data === 'usr:balance') {
      const player = upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      if (player) {
        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: formatPlayerBalanceText(player),
          reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
        });
      }
      return;
    }

    if (data === 'usr:invite') {
      const player = upsertPlayerFromTelegram(from, chatId);
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      if (player) {
        await sendOrEditMessage(callTelegramApi, chatId, messageId, {
          text: buildInviteFriendsText(player, settings, effectiveUrl),
          reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
        });
      }
      return;
    }

    if (data === 'usr:channel') {
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      const channelText = settings.officialChannelUrl
        ? `📢 Join Our Official FOXBINGO Channel:\n${settings.officialChannelUrl}`
        : '📢 Our official FOXBINGO Telegram channel link will be announced here soon.';
      await sendOrEditMessage(callTelegramApi, chatId, messageId, {
        text: channelText,
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (data === 'usr:support') {
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      const supportText = settings.supportUsername
        ? `💬 Contact FOXBINGO Customer Support:\n${settings.supportUsername}`
        : '💬 Customer Support contact is available inside the FOXBINGO Admin panel or from your agent.';
      await sendOrEditMessage(callTelegramApi, chatId, messageId, {
        text: supportText,
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (data === 'usr:rules') {
      await callTelegramApi('answerCallbackQuery', { callback_query_id: callbackQuery.id }).catch(() => {});
      await sendOrEditMessage(callTelegramApi, chatId, messageId, {
        text: buildRulesHelpText(settings),
        reply_markup: buildSubmenuNavigationMarkup(effectiveUrl),
      });
      return;
    }

    if (data.startsWith('usr:req_amt:')) {
      const amount = Number(data.slice('usr:req_amt:'.length));
      const result = createVirtualCreditRequest({
        from,
        chatId,
        requestedCredits: amount,
      });
      if (!result.ok) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: callbackQuery.id,
          text: result.error,
          show_alert: true,
        }).catch(() => {});
        return;
      }
      const req = result.request;
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: callbackQuery.id,
        text: `Request ${req.id} submitted (+${req.requestedCredits} credits).`,
      }).catch(() => {});
      await callTelegramApi('sendMessage', {
        chat_id: chatId,
        text: [
          '⏳ Virtual Credit Request Submitted',
          '',
          `Request ID: ${req.id}`,
          `Player ID: ${req.playerId}`,
          `Username: ${formatUsernameDisplay(req.username, req.displayName)}`,
          `Requested Virtual Credits: ${req.requestedCredits}`,
          `Request Date: ${formatUtcTimestamp(req.createdAt)}`,
          `Status: ${req.status}`,
          '',
          'Waiting for Super Admin approval.',
        ].join('\n'),
      });
      await notifyAdminNewRequest(callTelegramApi, req);
    }
  }

  async function processTelegramUpdate(update, callTelegramApi) {
    if (!update || typeof update !== 'object') return;
    if (update.message) {
      await handleTelegramMessage(update.message, callTelegramApi);
    } else if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, callTelegramApi);
    }
  }

  let activeStopPollingFn = null;
  let activeSyncMenuFn = null;
  let pollingInstanceSeq = 0;

  function startTelegramBotPolling({ resolveTelegramWebAppUrl }) {
    const botToken =
      typeof process.env.TELEGRAM_BOT_TOKEN === 'string'
        ? process.env.TELEGRAM_BOT_TOKEN.trim()
        : '';

    if (!botToken) {
      console.log('Telegram Bot inactive (set TELEGRAM_BOT_TOKEN to enable).');
      return;
    }

    if (typeof fetch !== 'function') {
      console.warn('Telegram Bot skipped: global fetch requires Node.js 18+.');
      return;
    }

    // Ensure no previous polling loop remains active in this process
    if (typeof activeStopPollingFn === 'function') {
      activeStopPollingFn();
    }

    const myInstanceSeq = ++pollingInstanceSeq;
    const apiBase = `https://api.telegram.org/bot${botToken}`;
    const sanitizeError = (err) => {
      const msg = err && err.message ? String(err.message) : String(err || 'Unknown error');
      return msg.replaceAll(botToken, '[REDACTED]');
    };

    async function callTelegramApi(method, payload = {}, timeoutMs = 15000, externalSignal = null) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
      }
      try {
        const response = await fetch(`${apiBase}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (!response.ok) {
          const httpErr = new Error(`Telegram API HTTP ${response.status} on ${method}`);
          httpErr.status = response.status;
          throw httpErr;
        }
        const data = await response.json();
        if (!data || !data.ok) {
          throw new Error(`Telegram API rejected ${method}`);
        }
        return data.result;
      } finally {
        clearTimeout(timer);
        if (externalSignal) {
          externalSignal.removeEventListener('abort', onExternalAbort);
        }
      }
    }

    let menuButtonSyncedState = null;
    async function syncMenuButtonIfNeeded() {
      const webAppUrl = resolveEffectiveWebAppUrl(resolveTelegramWebAppUrl());
      const targetState = webAppUrl || 'commands';
      if (targetState === menuButtonSyncedState) {
        return false;
      }
      menuButtonSyncedState = targetState;
      if (webAppUrl) {
        await callTelegramApi('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: '🎮 Play FOX BINGO',
            web_app: { url: webAppUrl },
          },
        }).catch(() => {
          menuButtonSyncedState = null;
        });
      } else {
        // Clear any previously cached ais-dev/ais-pre preview web_app button on Telegram
        await callTelegramApi('setChatMenuButton', {
          menu_button: {
            type: 'commands',
          },
        }).catch(() => {
          menuButtonSyncedState = null;
        });
      }
      return true;
    }
    activeSyncMenuFn = () => {
      syncMenuButtonIfNeeded().catch(() => {});
    };

    let offset = 0;
    let backoffMs = 2000;
    let consecutive409Count = 0;
    let conflictNoticeLogged = false;
    let pollingStarted = false;
    let activePollController = null;
    let sleepTimer = null;
    let sleepResolve = null;

    function interruptibleSleep(ms) {
      if (!pollingStarted) return Promise.resolve();
      return new Promise((resolve) => {
        sleepResolve = resolve;
        sleepTimer = setTimeout(() => {
          sleepTimer = null;
          sleepResolve = null;
          resolve();
        }, ms);
      });
    }

    activeStopPollingFn = () => {
      pollingStarted = false;
      if (activePollController) {
        try {
          activePollController.abort();
        } catch {
          // Ignore abort errors
        }
        activePollController = null;
      }
      if (sleepTimer) {
        clearTimeout(sleepTimer);
        sleepTimer = null;
      }
      if (typeof sleepResolve === 'function') {
        const resolveFn = sleepResolve;
        sleepResolve = null;
        resolveFn();
      }
    };

    async function runPollingLoop() {
      if (myInstanceSeq !== pollingInstanceSeq) return;
      pollingStarted = true;

      try {
        const botInfo = await callTelegramApi('getMe', {}).catch(() => null);
        if (botInfo && typeof botInfo.username === 'string' && botInfo.username.trim()) {
          cachedBotUsername = botInfo.username.trim().replace(/^@+/, '');
        }
        await callTelegramApi('deleteWebhook', { drop_pending_updates: false });
        await callTelegramApi('setMyCommands', {
          commands: [
            { command: 'start', description: 'Start & register for FOXBINGO' },
            { command: 'menu', description: 'Open FOXBINGO main menu' },
            { command: 'balance', description: 'Check your Play & Win Wallet' },
            { command: 'invite', description: 'Invite friends & earn bonus' },
            { command: 'rules', description: 'View help & game rules' },
            { command: 'status', description: 'View live Bingo room status' },
          ],
        }).catch(() => {});
        await syncMenuButtonIfNeeded();
      } catch (err) {
        if (pollingStarted) {
          console.warn('Telegram Bot initialization warning:', sanitizeError(err));
        }
      }

      if (!pollingStarted || myInstanceSeq !== pollingInstanceSeq) return;

      console.log(
        `Telegram Bot launcher active (polling /start, /request, /balance, /status, /url, /admin; superAdmin=${isAdminTelegramConfigured() ? 'configured' : 'not-set'}).`
      );

      while (pollingStarted && myInstanceSeq === pollingInstanceSeq) {
        try {
          await syncMenuButtonIfNeeded();
          activePollController = new AbortController();
          const updates = await callTelegramApi(
            'getUpdates',
            {
              offset,
              timeout: 25,
              allowed_updates: ['message', 'callback_query'],
            },
            35000,
            activePollController.signal
          );
          activePollController = null;
          backoffMs = 2000;
          consecutive409Count = 0;
          conflictNoticeLogged = false;
          if (Array.isArray(updates)) {
            for (const update of updates) {
              if (typeof update.update_id === 'number') {
                offset = Math.max(offset, update.update_id + 1);
              }
              await processTelegramUpdate(update, callTelegramApi).catch((err) => {
                console.warn('Telegram Bot update error:', sanitizeError(err));
              });
            }
          }
        } catch (err) {
          activePollController = null;
          if (!pollingStarted || myInstanceSeq !== pollingInstanceSeq) break;
          if (err && err.name === 'AbortError') {
            continue;
          }

          const statusCode = err && typeof err.status === 'number' ? err.status : 0;
          if (statusCode === 409) {
            consecutive409Count += 1;
            // Clear any stale webhook if one was registered externally, then back off gently
            await callTelegramApi('deleteWebhook', { drop_pending_updates: false }).catch(() => {});
            const conflictDelayMs = Math.min(60000, 3000 * Math.pow(2, Math.min(4, consecutive409Count - 1)));
            if (consecutive409Count >= 3 && !conflictNoticeLogged) {
              conflictNoticeLogged = true;
              console.log(
                'Telegram Bot polling waiting: another active bot instance is currently polling with this token (HTTP 409). Retrying automatically.'
              );
            }
            await interruptibleSleep(conflictDelayMs);
            continue;
          }

          console.warn('Telegram Bot polling error:', sanitizeError(err));
          await interruptibleSleep(backoffMs);
          backoffMs = Math.min(30000, backoffMs * 2);
        }
      }
    }

    runPollingLoop().catch((err) => {
      console.warn('Telegram Bot stopped:', sanitizeError(err));
    });
  }

  function triggerMenuButtonSync() {
    if (typeof activeSyncMenuFn === 'function') {
      activeSyncMenuFn();
    }
  }

  function stopTelegramBotPolling() {
    pollingInstanceSeq += 1;
    if (typeof activeStopPollingFn === 'function') {
      activeStopPollingFn();
    }
  }

  return {
    getStoreSnapshot: () => JSON.parse(JSON.stringify(store)),
    getBotUsername: () => cachedBotUsername || null,
    getAppSettings,
    updateAppSettings,
    clearFraudAlert,
    verifyPersistence,
    getStorageHealth,
    upsertPlayerFromTelegram,
    upsertPlayerFromWebSocket,
    syncPlayerProfile,
    isPlayerRestricted,
    hasPlayerApprovedFirstDeposit,
    getPendingGrantsForPlayer,
    acknowledgeGrantsForPlayer,
    getPlayerWalletRequests,
    getPendingWalletEffectsForPlayer,
    acknowledgeWalletEffectsForPlayer,
    createWalletTransferRequest,
    decideWalletTransferRequest,
    transferWinToPlay,
    createPromoCode,
    togglePromoCode,
    redeemPromoCode,
    recordCartellaLocked,
    recordCartellaUnlocked,
    recordBallDrawn,
    recordRoundWinner,
    createVirtualCreditRequest,
    decideVirtualCreditRequest,
    adminGrantBonusCredits,
    adminTogglePlayerRestriction,
    processTelegramUpdate,
    startTelegramBotPolling,
    triggerMenuButtonSync,
    stopTelegramBotPolling,
  };
}
