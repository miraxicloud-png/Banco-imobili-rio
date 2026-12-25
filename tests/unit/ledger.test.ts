import { describe, expect, it } from 'vitest';
import { generateDeviceIdentity } from '../../src/auth/identity';
import { DEFAULT_ROOM_SETTINGS } from '../../src/domain/constants';
import {
  LedgerError,
  createPaymentRequest,
  createRoom,
  executeBankPayment,
  executeTransfer,
  registerPlayerJoin,
  removePlayerFromRoom,
  requestOrExecuteBankCredit,
  resolveBankCreditRequest,
  resolvePaymentRequest,
  reverseTransaction,
  updateRoomStatus,
  verifyLedgerIntegrity,
} from '../../src/domain/ledger';
import { formatMoney, parseIntegerInput } from '../../src/domain/money';

async function setupTwoPlayerRoom() {
  const leaderId = await generateDeviceIdentity(1000);
  const playerId = await generateDeviceIdentity(1001);

  const initial = createRoom({
    name: 'Partida Teste',
    leaderName: 'Rafael',
    leaderPublicKeyJwk: leaderId.publicKeyJwk,
    leaderKeyFingerprint: leaderId.keyFingerprint,
    settings: {
      ...DEFAULT_ROOM_SETTINGS,
      initialBalance: 10_000,
      passGoBonus: 2_000,
      maxPlayers: 4,
    },
    now: 1000,
  });

  const joined = registerPlayerJoin(initial, {
    name: 'Camila',
    publicKeyJwk: playerId.publicKeyJwk,
    keyFingerprint: playerId.keyFingerprint,
    now: 1001,
  });

  return {
    room: updateRoomStatus(joined.room, initial.leaderPlayerId, 'active', 1002),
    leaderPlayerId: initial.leaderPlayerId,
    guestPlayerId: joined.player.id,
  };
}

describe('Strict Integer Money Helpers', () => {
  it('parses integer amounts and K/M suffixes while rejecting decimals and negatives', () => {
    expect(parseIntegerInput('25000')).toBe(25000);
    expect(parseIntegerInput('25.000')).toBe(25000);
    expect(parseIntegerInput('2M')).toBe(2_000_000);
    expect(parseIntegerInput('500K')).toBe(500_000);
    expect(parseIntegerInput('10,50')).toBeNull();
    expect(parseIntegerInput('-100')).toBeNull();
    expect(parseIntegerInput('0')).toBeNull();
    expect(formatMoney(25_000_000, 'R$')).toContain('25.000.000');
  });
});

describe('Authoritative Financial Ledger', () => {
  it('creates a room with leader initial balance and registers players up to maxPlayers', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();
    expect(room.players).toHaveLength(2);
    expect(room.players.find((p) => p.id === leaderPlayerId)?.balance).toBe(10_000);
    expect(room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(10_000);
    expect(room.shortCode).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);

    const extra1 = await generateDeviceIdentity();
    const extra2 = await generateDeviceIdentity();
    const extra3 = await generateDeviceIdentity();
    let r = registerPlayerJoin(room, {
      name: 'Lucas',
      publicKeyJwk: extra1.publicKeyJwk,
      keyFingerprint: extra1.keyFingerprint,
    }).room;
    r = registerPlayerJoin(r, {
      name: 'Marina',
      publicKeyJwk: extra2.publicKeyJwk,
      keyFingerprint: extra2.keyFingerprint,
    }).room;

    expect(() =>
      registerPlayerJoin(r, {
        name: 'Extra',
        publicKeyJwk: extra3.publicKeyJwk,
        keyFingerprint: extra3.keyFingerprint,
      })
    ).toThrowError(LedgerError);
  });

  it('executes transfers, bank debits, and prevents insufficient funds & float amounts', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();

    const t1 = executeTransfer(room, {
      actorPlayerId: guestPlayerId,
      fromPlayerId: guestPlayerId,
      toPlayerId: leaderPlayerId,
      amount: 3_500,
      kind: 'RENT',
      description: 'Aluguel Av. Paulista',
      clientRequestId: 'req-1',
    });

    expect(t1.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(6_500);
    expect(t1.room.players.find((p) => p.id === leaderPlayerId)?.balance).toBe(13_500);

    const b1 = executeBankPayment(t1.room, {
      actorPlayerId: guestPlayerId,
      playerId: guestPlayerId,
      amount: 1_500,
      description: 'Imposto',
      clientRequestId: 'req-2',
    });
    expect(b1.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(5_000);

    expect(() =>
      executeTransfer(b1.room, {
        actorPlayerId: guestPlayerId,
        fromPlayerId: guestPlayerId,
        toPlayerId: leaderPlayerId,
        amount: 5_001,
        kind: 'TRANSFER',
        clientRequestId: 'req-fail-funds',
      })
    ).toThrowError(/Saldo insuficiente/);

    expect(() =>
      executeTransfer(b1.room, {
        actorPlayerId: guestPlayerId,
        fromPlayerId: guestPlayerId,
        toPlayerId: leaderPlayerId,
        amount: 10.5,
        kind: 'TRANSFER',
        clientRequestId: 'req-fail-float',
      })
    ).toThrowError(/inteiro positivo/);

    expect(verifyLedgerIntegrity(b1.room).valid).toBe(true);
  });

  it('enforces idempotency against duplicate clientRequestId clicks', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();

    const first = executeTransfer(room, {
      actorPlayerId: leaderPlayerId,
      fromPlayerId: leaderPlayerId,
      toPlayerId: guestPlayerId,
      amount: 2_000,
      kind: 'TRANSFER',
      clientRequestId: 'dup-key-123',
    });
    const second = executeTransfer(first.room, {
      actorPlayerId: leaderPlayerId,
      fromPlayerId: leaderPlayerId,
      toPlayerId: guestPlayerId,
      amount: 2_000,
      kind: 'TRANSFER',
      clientRequestId: 'dup-key-123',
    });

    expect(second.deduplicated).toBe(true);
    expect(second.room.transactions).toHaveLength(1);
    expect(second.room.players.find((p) => p.id === leaderPlayerId)?.balance).toBe(8_000);
    expect(second.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(12_000);
  });

  it('requires leader authorization for client bank credits and supports payment requests', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();

    const reqRes = requestOrExecuteBankCredit(room, {
      actorPlayerId: guestPlayerId,
      targetPlayerId: guestPlayerId,
      amount: 2_000,
      reason: 'Passou pelo Início',
      clientRequestId: 'crd-1',
    });
    expect(reqRes.creditRequest?.status).toBe('PENDING');
    expect(reqRes.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(10_000);

    // Client cannot self-approve
    expect(() =>
      resolveBankCreditRequest(reqRes.room, {
        actorPlayerId: guestPlayerId,
        creditRequestId: reqRes.creditRequest!.id,
        decision: 'APPROVED',
      })
    ).toThrowError(/Somente o líder/);

    const approved = resolveBankCreditRequest(reqRes.room, {
      actorPlayerId: leaderPlayerId,
      creditRequestId: reqRes.creditRequest!.id,
      decision: 'APPROVED',
    });
    expect(approved.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(12_000);

    // Player charge request
    const charge = createPaymentRequest(approved.room, {
      actorPlayerId: leaderPlayerId,
      fromPlayerId: leaderPlayerId,
      toPlayerId: guestPlayerId,
      amount: 3_000,
      kind: 'RENT',
      description: 'Aluguel Morumbi',
      clientRequestId: 'chg-1',
    });

    const paid = resolvePaymentRequest(charge.room, {
      actorPlayerId: guestPlayerId,
      paymentRequestId: charge.paymentRequest!.id,
      decision: 'ACCEPTED',
    });
    expect(paid.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(9_000);
    expect(paid.room.players.find((p) => p.id === leaderPlayerId)?.balance).toBe(13_000);
    expect(verifyLedgerIntegrity(paid.room).valid).toBe(true);
  });

  it('performs immutable reversals (estorno) by leader only and blocks duplicate reversals', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();

    const t1 = executeTransfer(room, {
      actorPlayerId: leaderPlayerId,
      fromPlayerId: leaderPlayerId,
      toPlayerId: guestPlayerId,
      amount: 4_000,
      kind: 'TRANSFER',
      clientRequestId: 'tx-orig',
    });

    // Non-leader cannot reverse
    expect(() =>
      reverseTransaction(t1.room, {
        actorPlayerId: guestPlayerId,
        transactionId: t1.transaction!.id,
      })
    ).toThrowError(/Somente o líder/);

    const rev = reverseTransaction(t1.room, {
      actorPlayerId: leaderPlayerId,
      transactionId: t1.transaction!.id,
    });

    expect(rev.room.transactions).toHaveLength(2);
    expect(rev.room.transactions[0]!.status).toBe('REVERSED');
    expect(rev.room.transactions[1]!.type).toBe('REVERSAL');
    expect(rev.room.transactions[1]!.reversalOfTxId).toBe(t1.transaction!.id);
    expect(rev.room.players.find((p) => p.id === leaderPlayerId)?.balance).toBe(10_000);
    expect(rev.room.players.find((p) => p.id === guestPlayerId)?.balance).toBe(10_000);

    // Duplicate reversal blocked
    expect(() =>
      reverseTransaction(rev.room, {
        actorPlayerId: leaderPlayerId,
        transactionId: t1.transaction!.id,
      })
    ).toThrowError(/já foi estornada/);

    expect(verifyLedgerIntegrity(rev.room).valid).toBe(true);
  });

  it('enforces permissions for debiting others, paused rooms, and player removal', async () => {
    const { room, leaderPlayerId, guestPlayerId } = await setupTwoPlayerRoom();

    expect(() =>
      executeTransfer(room, {
        actorPlayerId: guestPlayerId,
        fromPlayerId: leaderPlayerId,
        toPlayerId: guestPlayerId,
        amount: 1_000,
        kind: 'TRANSFER',
        clientRequestId: 'hijack-1',
      })
    ).toThrowError(/não pode debitar/);

    const paused = updateRoomStatus(room, leaderPlayerId, 'paused');
    expect(() =>
      executeBankPayment(paused, {
        actorPlayerId: guestPlayerId,
        playerId: guestPlayerId,
        amount: 500,
        clientRequestId: 'paused-pay',
      })
    ).toThrowError(/pausada/);

    const activeAgain = updateRoomStatus(paused, leaderPlayerId, 'active');
    const afterRemove = removePlayerFromRoom(activeAgain, leaderPlayerId, guestPlayerId);
    expect(afterRemove.players.find((p) => p.id === guestPlayerId)?.status).toBe('removed');
  });

  it('detects ledger tampering via verifyLedgerIntegrity', async () => {
    const { room, leaderPlayerId } = await setupTwoPlayerRoom();
    const tampered = {
      ...room,
      players: room.players.map((p) =>
        p.id === leaderPlayerId ? { ...p, balance: 999_999 } : p
      ),
    };
    const check = verifyLedgerIntegrity(tampered);
    expect(check.valid).toBe(false);
    expect(check.errors.length).toBeGreaterThan(0);
  });
});
