import type { CardColorId, ConnectionState, RoomSettings } from './types';

export const SCHEMA_VERSION = 1;
export const MAX_AMOUNT = 1_000_000_000_000;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_PROCESSED_REQUEST_IDS = 500;
export const INVITE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export const BANK_ACTOR_ID = 'BANK';
export const BANK_ACTOR_NAME = 'Banco Central';

export interface BalancePreset {
  id: string;
  label: string;
  description: string;
  initialBalance: number;
  passGoBonus: number;
  currencySymbol: 'R$' | 'M$';
}

export const BALANCE_PRESETS: BalancePreset[] = [
  {
    id: 'super-estrela',
    label: 'Super Banco Imobiliário',
    description: 'Saldo inicial R$ 25.000.000 e pró-labore R$ 2.000.000',
    initialBalance: 25_000_000,
    passGoBonus: 2_000_000,
    currencySymbol: 'R$',
  },
  {
    id: 'classico',
    label: 'Clássico Compacto',
    description: 'Saldo inicial R$ 25.000 e pró-labore R$ 2.000',
    initialBalance: 25_000,
    passGoBonus: 2_000,
    currencySymbol: 'R$',
  },
  {
    id: 'milhar',
    label: 'Edição Milhares',
    description: 'Saldo inicial M$ 15.000 e pró-labore M$ 2.000',
    initialBalance: 15_000,
    passGoBonus: 2_000,
    currencySymbol: 'M$',
  },
];

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  maxPlayers: 6,
  initialBalance: 25_000_000,
  passGoBonus: 2_000_000,
  currencySymbol: 'R$',
  allowPlayerCharges: true,
  requireLeaderApprovalForCredits: true,
  allowNegativeBalance: false,
};

export interface CardTheme {
  id: CardColorId;
  label: string;
  gradient: string;
  accentHex: string;
  swatchHex: string;
  textTone: 'light' | 'dark';
}

export const CARD_THEMES: Record<CardColorId, CardTheme> = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian Black',
    gradient: 'linear-gradient(135deg, #11161d 0%, #1e2733 55%, #0c1015 100%)',
    accentHex: '#10b981',
    swatchHex: '#1c2430',
    textTone: 'light',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Private',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #022c22 100%)',
    accentHex: '#6ee7b7',
    swatchHex: '#059669',
    textTone: 'light',
  },
  cobalt: {
    id: 'cobalt',
    label: 'Cobalt Vault',
    gradient: 'linear-gradient(135deg, #172554 0%, #1d4ed8 55%, #0f172a 100%)',
    accentHex: '#93c5fd',
    swatchHex: '#2563eb',
    textTone: 'light',
  },
  gold: {
    id: 'gold',
    label: 'Bullion Gold',
    gradient: 'linear-gradient(135deg, #78350f 0%, #b45309 50%, #451a03 100%)',
    accentHex: '#fcd34d',
    swatchHex: '#d97706',
    textTone: 'light',
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson Reserve',
    gradient: 'linear-gradient(135deg, #4c0519 0%, #be123c 55%, #270711 100%)',
    accentHex: '#fda4af',
    swatchHex: '#e11d48',
    textTone: 'light',
  },
  slate: {
    id: 'slate',
    label: 'Titanium Slate',
    gradient: 'linear-gradient(135deg, #334155 0%, #475569 52%, #1e293b 100%)',
    accentHex: '#cbd5e1',
    swatchHex: '#475569',
    textTone: 'light',
  },
  copper: {
    id: 'copper',
    label: 'Brushed Copper',
    gradient: 'linear-gradient(135deg, #431407 0%, #9a3412 52%, #2a0d05 100%)',
    accentHex: '#fdba74',
    swatchHex: '#c2410c',
    textTone: 'light',
  },
  teal: {
    id: 'teal',
    label: 'Nordic Teal',
    gradient: 'linear-gradient(135deg, #134e4a 0%, #0f766e 52%, #082f2d 100%)',
    accentHex: '#5eead4',
    swatchHex: '#0d9488',
    textTone: 'light',
  },
};

export const CARD_COLOR_LIST: CardTheme[] = Object.values(CARD_THEMES);

export const CONNECTION_STATE_LABELS: Record<
  ConnectionState,
  { label: string; description: string; tone: 'neutral' | 'amber' | 'emerald' | 'rose' }
> = {
  awaiting_connection: {
    label: 'Aguardando conexão',
    description: 'Pronto para iniciar pareamento local via QR Code.',
    tone: 'neutral',
  },
  preparing_invite: {
    label: 'Preparando convite',
    description: 'Coletando candidatos ICE locais na rede Wi-Fi...',
    tone: 'amber',
  },
  awaiting_answer: {
    label: 'Aguardando resposta',
    description: 'Mostre o QR Code ao jogador e escaneie a resposta dele.',
    tone: 'amber',
  },
  connecting: {
    label: 'Conectando',
    description: 'Estabelecendo canal direto WebRTC entre os celulares...',
    tone: 'amber',
  },
  connected: {
    label: 'Conectado',
    description: 'Canal P2P ativo e sincronizado em tempo real.',
    tone: 'emerald',
  },
  reconnecting: {
    label: 'Reconectando',
    description: 'Tentando restabelecer conexão com a sala...',
    tone: 'amber',
  },
  disconnected: {
    label: 'Desconectado',
    description: 'Sem conexão ativa no momento. Você pode reconectar.',
    tone: 'neutral',
  },
  failed: {
    label: 'Falha na conexão',
    description: 'Não foi possível conectar na rede atual. Verifique o Wi-Fi ou gere novo convite.',
    tone: 'rose',
  },
};
