import { describe, expect, it } from 'vitest';
import {
  generateDeviceIdentity,
  signChallenge,
  verifyChallengeSignature,
} from '../../src/auth/identity';
import { DEFAULT_ROOM_SETTINGS } from '../../src/domain/constants';
import {
  applyPlayerRecoveryKey,
  createRoom,
  registerPlayerJoin,
} from '../../src/domain/ledger';

describe('Cryptographic Device Identity & Recovery', () => {
  it('signs and verifies ECDSA P-256 challenges and rejects impersonators', async () => {
    const genuine = await generateDeviceIdentity();
    const attacker = await generateDeviceIdentity();

    const challenge = 'RECONNECT:room-1:player-1:dev-1:nonce-abc';
    const validSig = await signChallenge(genuine.privateKeyJwk, challenge);
    const attackerSig = await signChallenge(attacker.privateKeyJwk, challenge);

    expect(
      await verifyChallengeSignature(genuine.publicKeyJwk, challenge, validSig)
    ).toBe(true);

    // Impersonator attempting to reuse player name with different key fails verification
    expect(
      await verifyChallengeSignature(genuine.publicKeyJwk, challenge, attackerSig)
    ).toBe(false);
    expect(
      await verifyChallengeSignature(genuine.publicKeyJwk, `${challenge}:tampered`, validSig)
    ).toBe(false);
  });

  it('rotates player public key during leader-authorized recovery and revokes old key', async () => {
    const leaderId = await generateDeviceIdentity();
    const oldDevice = await generateDeviceIdentity();
    const newDevice = await generateDeviceIdentity();

    const room0 = createRoom({
      name: 'Sala Recuperação',
      leaderName: 'Líder',
      leaderPublicKeyJwk: leaderId.publicKeyJwk,
      leaderKeyFingerprint: leaderId.keyFingerprint,
      settings: DEFAULT_ROOM_SETTINGS,
    });

    const joined = registerPlayerJoin(room0, {
      name: 'João',
      publicKeyJwk: oldDevice.publicKeyJwk,
      keyFingerprint: oldDevice.keyFingerprint,
    });

    const recovered = applyPlayerRecoveryKey(joined.room, {
      targetPlayerId: joined.player.id,
      newPublicKeyJwk: newDevice.publicKeyJwk,
      newKeyFingerprint: newDevice.keyFingerprint,
    });

    const challenge = 'RECONNECT:room:player:nonce';
    const oldSig = await signChallenge(oldDevice.privateKeyJwk, challenge);
    const newSig = await signChallenge(newDevice.privateKeyJwk, challenge);

    expect(
      await verifyChallengeSignature(recovered.player.publicKeyJwk, challenge, oldSig)
    ).toBe(false);
    expect(
      await verifyChallengeSignature(recovered.player.publicKeyJwk, challenge, newSig)
    ).toBe(true);
  });
});
