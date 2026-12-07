export interface RoomSnapshotInfo {
  roomNumber: number;
  phase: 'INTERMISSION' | 'LIVE';
  secondsLeft: number;
  playersCount: number;
  humanPlayersCount: number;
  maxPlayers: number;
  derash: number;
  hostMode: 'public-https' | 'preview-or-proxy' | 'local';
  platform: string;
  publicUrl: string | null;
}

export interface CreditGrantPayload {
  grantId: string;
  amount: number;
  label: string;
  decidedAt: string;
  adminId: string | null;
  totalVirtualCredits: number;
}

export interface PaymentAccountConfig {
  accountHolderName: string;
  accountNumber: string;
  instructions: string;
}

export interface PaymentAccountsMap {
  telebirr: PaymentAccountConfig;
  cbe: PaymentAccountConfig;
  cbe_birr: PaymentAccountConfig;
  awash: PaymentAccountConfig;
}

export interface AppSettings {
  registrationBonus: number;
  inviteBonus: number;
  firstDepositBonusPercent: number;
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  maxWithdraw: number;
  requireFirstApprovedDeposit: boolean;
  minWinToPlayTransfer: number;
  botTargetCartellas: number;
  welcomeMessage: string;
  registrationCompleteMessage: string;
  officialChannelUrl: string;
  supportUsername: string;
  shareDescription: string;
  paymentAccounts: PaymentAccountsMap;
}

export interface WalletTransferEffectPayload {
  effectId: string;
  requestId: string;
  requestType: 'DEPOSIT' | 'WITHDRAWAL';
  status: 'approved' | 'rejected';
  amount: number;
  firstDepositBonus?: number;
  firstDepositBonusPercent?: number;
  hasApprovedFirstDeposit?: boolean;
  balanceBucket?: 'PLAY' | 'WIN';
  playBalance?: number | null;
  winBalance?: number | null;
  paymentMethod?: string;
  paymentMethodName: string;
  accountNumber: string;
  reference: string;
  decidedAt: string;
  adminId: string | null;
}

export interface BotAdminServiceOptions {
  stateFilePath?: string;
  getRoomSnapshot?: () => RoomSnapshotInfo;
  getRoomStatusMessage?: () => string;
  pushPlayerCreditsWs?: (playerId: string, grants: CreditGrantPayload[]) => boolean;
  pushPlayerWalletDecisionWs?: (
    playerId: string,
    effects: WalletTransferEffectPayload[],
    playerRequests?: Array<Record<string, unknown>>
  ) => boolean;
  pushPlayerRestrictionWs?: (playerId: string, isRestricted: boolean) => void;
  telegramPushSender?: (params: {
    chatId: number | string;
    text: string;
    replyMarkup?: Record<string, unknown>;
  }) => Promise<boolean | unknown>;
}

export interface StorageHealthInfo {
  status: 'ok' | 'degraded';
  engine: string;
  writable: boolean;
  playersCount: number;
  requestsCount: number;
}

export interface BotAdminService {
  getStoreSnapshot: () => Record<string, unknown>;
  getBotUsername: () => string | null;
  getAppSettings: () => AppSettings;
  updateAppSettings: (params: {
    settings: Partial<AppSettings>;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  clearFraudAlert: (params: {
    alertId?: string | null;
    playerRef?: string | null;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  verifyPersistence: () => boolean;
  getStorageHealth: () => StorageHealthInfo;
  upsertPlayerFromTelegram: (from: Record<string, unknown>, chatId: number | string) => unknown;
  upsertPlayerFromWebSocket: (params: {
    playerId: string;
    playerName: string;
    username?: string;
  }) => unknown;
  syncPlayerProfile: (params: {
    playerId: string;
    telegramUserId?: string | null;
    username?: string;
    displayName?: string;
    phoneNumber?: string;
    language?: string | null;
    referredBy?: string;
  }) => Record<string, unknown>;
  isPlayerRestricted: (playerId: string) => boolean;
  hasPlayerApprovedFirstDeposit: (playerId: string) => boolean;
  getPendingGrantsForPlayer: (playerId: string) => CreditGrantPayload[];
  acknowledgeGrantsForPlayer: (playerId: string, grantIds: string[]) => void;
  getPlayerWalletRequests: (playerId: string) => Array<Record<string, unknown>>;
  getPendingWalletEffectsForPlayer: (playerId: string) => WalletTransferEffectPayload[];
  acknowledgeWalletEffectsForPlayer: (playerId: string, effectIds: string[]) => void;
  createWalletTransferRequest: (params: {
    playerId: string;
    telegramUserId?: string | null;
    username?: string;
    displayName?: string;
    type: 'deposit' | 'withdraw' | 'DEPOSIT' | 'WITHDRAWAL';
    amount: number;
    paymentMethod: string;
    paymentMethodName?: string;
    accountNumber: string;
    reference: string;
    availableWinBalance?: number;
    availableBalance?: number;
    idempotencyKey?: string;
  }) => Record<string, unknown>;
  decideWalletTransferRequest: (params: {
    requestId: string;
    decision: 'APPROVED' | 'REJECTED';
    adminUserId: number | string;
  }) => Record<string, unknown>;
  transferWinToPlay: (params: {
    playerId: string;
    telegramUserId?: string | null;
    username?: string;
    displayName?: string;
    amount: number;
    idempotencyKey?: string;
  }) => Record<string, unknown>;
  createPromoCode: (params: {
    code: string;
    bonusAmount: number;
    maxUses?: number;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  togglePromoCode: (params: {
    code: string;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  redeemPromoCode: (params: {
    playerId: string;
    telegramUserId?: string | null;
    username?: string;
    displayName?: string;
    code: string;
  }) => Record<string, unknown>;
  recordCartellaLocked: (params: {
    playerId?: string;
    stake: number;
    isBot: boolean;
    stakeFromPlay?: number | null;
    stakeFromWin?: number | null;
  }) => { stakeFromPlay: number; stakeFromWin: number };
  recordCartellaUnlocked: (params: {
    playerId: string;
    stake: number;
    stakeFromPlay?: number | null;
    stakeFromWin?: number | null;
  }) => void;
  recordBallDrawn: () => void;
  recordRoundWinner: (params: {
    winnerPeerId: string;
    winnerName: string;
    cartellaId: number;
    pot: number;
    patternName: string;
    isBot: boolean;
  }) => void;
  createVirtualCreditRequest: (params: {
    from: Record<string, unknown>;
    chatId: number | string;
    requestedCredits: number;
  }) => Record<string, unknown>;
  decideVirtualCreditRequest: (params: {
    requestId: string;
    decision: 'APPROVED' | 'REJECTED';
    adminUserId: number | string;
  }) => Record<string, unknown>;
  adminGrantBonusCredits: (params: {
    playerRef: string;
    amount: number;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  adminTogglePlayerRestriction: (params: {
    playerRef: string;
    adminUserId: number | string;
  }) => Record<string, unknown>;
  processTelegramUpdate: (
    update: Record<string, unknown>,
    callTelegramApi: (method: string, payload?: Record<string, unknown>) => Promise<unknown>
  ) => Promise<void>;
  startTelegramBotPolling: (params: { resolveTelegramWebAppUrl: () => string | null }) => void;
  triggerMenuButtonSync?: () => void;
  stopTelegramBotPolling?: () => void;
}

export const PUBLIC_HTTPS_URL: string;
export const WEBAPP_URL: string;
export function sanitizePublicHttpsUrl(rawUrl: string): string | null;
export function getConfiguredAdminTelegramIds(): string[];
export function getConfiguredAdminTelegramId(): string | null;
export function isAdminTelegramConfigured(): boolean;
export function isAuthorizedSuperAdmin(
  telegramUserId: number | string | null | undefined,
  fromObj?: Record<string, unknown> | null
): boolean;
export function createBotAdminService(options?: BotAdminServiceOptions): BotAdminService;
