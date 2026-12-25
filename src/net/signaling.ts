import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

export interface OfferSignalPayload {
  v: 1;
  kind: 'offer';
  roomId: string;
  shortCode: string;
  roomName: string;
  leaderName: string;
  inviteId: string;
  inviteSecret: string;
  mode: 'join' | 'reconnect' | 'recover';
  targetPlayerId?: string;
  targetPlayerName?: string;
  sdp: string;
  candidates: string[];
}

export interface AnswerSignalPayload {
  v: 1;
  kind: 'answer';
  roomId: string;
  inviteId: string;
  sdp: string;
  candidates: string[];
}

export type SignalPayload = OfferSignalPayload | AnswerSignalPayload;

const PREFIX = 'SBI1:';
export const DEFAULT_QR_CHUNK_SIZE = 700;

function uint8ToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUint8(str: string): Uint8Array {
  const clean = str.trim();
  const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((clean.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function encodeSignalPayload(payload: SignalPayload): string {
  const json = JSON.stringify(payload);
  const compressed = deflateSync(strToU8(json), { level: 9 });
  return `${PREFIX}${uint8ToBase64Url(compressed)}`;
}

export function decodeSignalPayload(raw: string): SignalPayload {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(PREFIX)) {
    throw new Error('Código de sinalização inválido: prefixo não reconhecido.');
  }
  const body = trimmed.slice(PREFIX.length);
  let decompressed: Uint8Array;
  try {
    const bytes = base64UrlToUint8(body);
    decompressed = inflateSync(bytes);
  } catch {
    throw new Error('Não foi possível descompactar os dados de conexão WebRTC.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(strFromU8(decompressed));
  } catch {
    throw new Error('Payload de sinalização corrompido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Payload de sinalização inválido.');
  }

  const obj = parsed as Partial<SignalPayload>;
  if (obj.v !== 1 || (obj.kind !== 'offer' && obj.kind !== 'answer')) {
    throw new Error('Versão ou tipo de sinalização incompatível.');
  }
  if (
    typeof obj.roomId !== 'string' ||
    typeof obj.inviteId !== 'string' ||
    typeof obj.sdp !== 'string'
  ) {
    throw new Error('Dados obrigatórios de sessão WebRTC ausentes.');
  }
  if (obj.kind === 'offer') {
    if (
      typeof obj.inviteSecret !== 'string' ||
      typeof obj.shortCode !== 'string' ||
      typeof obj.roomName !== 'string'
    ) {
      throw new Error('Dados do convite ausentes na oferta WebRTC.');
    }
  }
  return obj as SignalPayload;
}

/**
 * Splits a long encoded signal into sequential QR chunks when it exceeds single-QR density.
 * Format: "SBIC:<transferId>:<index>/<total>:<chunk>"
 */
export function splitSignalIntoQRChunks(
  encoded: string,
  maxChunkLen = DEFAULT_QR_CHUNK_SIZE
): string[] {
  if (encoded.length <= maxChunkLen) {
    return [encoded];
  }
  const transferId = Math.random().toString(36).slice(2, 6).toUpperCase();
  const total = Math.ceil(encoded.length / maxChunkLen);
  const chunks: string[] = [];
  for (let i = 0; i < total; i++) {
    const slice = encoded.slice(i * maxChunkLen, (i + 1) * maxChunkLen);
    chunks.push(`SBIC:${transferId}:${i + 1}/${total}:${slice}`);
  }
  return chunks;
}

export interface ChunkProgress {
  complete: boolean;
  receivedCount: number;
  total: number;
  assembled?: string;
  transferId?: string;
}

export class QRChunkAccumulator {
  private transferId: string | null = null;
  private total = 0;
  private parts = new Map<number, string>();

  feed(frame: string): ChunkProgress {
    const trimmed = frame.trim();
    if (trimmed.startsWith(PREFIX)) {
      this.reset();
      return {
        complete: true,
        receivedCount: 1,
        total: 1,
        assembled: trimmed,
      };
    }

    const match = /^SBIC:([A-Z0-9]+):(\d+)\/(\d+):(.+)$/.exec(trimmed);
    if (!match) {
      throw new Error('QR Code não pertence a esta maquininha.');
    }

    const [, tid, indexStr, totalStr, data] = match;
    const index = Number.parseInt(indexStr!, 10);
    const total = Number.parseInt(totalStr!, 10);
    if (!tid || !data || index < 1 || index > total || total > 20) {
      throw new Error('Fragmento de QR Code sequencial inválido.');
    }

    if (this.transferId !== tid || this.total !== total) {
      this.transferId = tid;
      this.total = total;
      this.parts.clear();
    }

    this.parts.set(index, data);

    if (this.parts.size === this.total) {
      let assembled = '';
      for (let i = 1; i <= this.total; i++) {
        assembled += this.parts.get(i) ?? '';
      }
      return {
        complete: true,
        receivedCount: this.total,
        total: this.total,
        assembled,
        transferId: tid,
      };
    }

    return {
      complete: false,
      receivedCount: this.parts.size,
      total: this.total,
      transferId: tid,
    };
  }

  reset(): void {
    this.transferId = null;
    this.total = 0;
    this.parts.clear();
  }
}
