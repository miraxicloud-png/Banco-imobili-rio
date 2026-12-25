import { describe, expect, it } from 'vitest';
import { validateClientMessage, validateLeaderMessage } from '../../src/net/protocol';
import {
  QRChunkAccumulator,
  decodeSignalPayload,
  encodeSignalPayload,
  splitSignalIntoQRChunks,
  type OfferSignalPayload,
} from '../../src/net/signaling';

describe('WebRTC Signaling Compression & Protocol Validation', () => {
  it('compresses/decompresses offer payloads and reassembles sequential QR chunks', () => {
    const sampleSdp = [
      'v=0',
      'o=- 123456 2 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 192.168.1.15',
      'a=ice-ufrag:abcd',
      'a=ice-pwd:supersecretpassword123456',
      'a=fingerprint:sha-256 00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF',
      'a=candidate:1 1 UDP 2122260223 192.168.1.15 54321 typ host',
    ].join('\r\n');

    const offer: OfferSignalPayload = {
      v: 1,
      kind: 'offer',
      roomId: 'room-123',
      shortCode: 'ABC-123',
      roomName: 'Mesa de Sexta',
      leaderName: 'Rafael',
      inviteId: 'inv-1',
      inviteSecret: 'sec-1',
      mode: 'join',
      sdp: sampleSdp,
      candidates: [],
    };

    const encoded = encodeSignalPayload(offer);
    expect(encoded.startsWith('SBI1:')).toBe(true);
    const decoded = decodeSignalPayload(encoded) as OfferSignalPayload;
    expect(decoded.roomName).toBe('Mesa de Sexta');
    expect(decoded.sdp).toBe(sampleSdp);

    // Force multi-part sequential QR splitting
    const chunks = splitSignalIntoQRChunks(encoded, 80);
    expect(chunks.length).toBeGreaterThan(1);

    const acc = new QRChunkAccumulator();
    let assembled = '';
    // Feed in reverse order to test out-of-order QR scanning resilience
    for (let i = chunks.length - 1; i >= 0; i--) {
      const res = acc.feed(chunks[i]!);
      if (res.complete && res.assembled) {
        assembled = res.assembled;
      }
    }
    expect(assembled).toBe(encoded);
  });

  it('rejects malformed, negative, or non-integer protocol messages', () => {
    expect(validateClientMessage('not-json')).toBeNull();
    expect(validateClientMessage(JSON.stringify({ type: 'UNKNOWN' }))).toBeNull();
    expect(
      validateClientMessage(
        JSON.stringify({
          type: 'COMMAND',
          command: {
            action: 'TRANSFER',
            clientRequestId: 'r1',
            toPlayerId: 'p2',
            amount: -500,
            kind: 'TRANSFER',
          },
        })
      )
    ).toBeNull();
    expect(
      validateClientMessage(
        JSON.stringify({
          type: 'COMMAND',
          command: {
            action: 'TRANSFER',
            clientRequestId: 'r1',
            toPlayerId: 'p2',
            amount: 12.34,
            kind: 'TRANSFER',
          },
        })
      )
    ).toBeNull();

    expect(
      validateClientMessage(
        JSON.stringify({
          type: 'COMMAND',
          command: {
            action: 'TRANSFER',
            clientRequestId: 'r1',
            toPlayerId: 'p2',
            amount: 1500,
            kind: 'TRANSFER',
          },
        })
      )
    ).not.toBeNull();

    expect(validateLeaderMessage('bad')).toBeNull();
  });
});
