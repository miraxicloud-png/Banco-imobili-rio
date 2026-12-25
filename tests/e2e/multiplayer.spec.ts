import { expect, test } from '@playwright/test';

test('real WebRTC P2P multiplayer flow, transactions, credit approval, reversal, and IndexedDB reload', async ({
  browser,
}) => {
  const leaderCtx = await browser.newContext();
  const playerCtx = await browser.newContext();
  const leaderPage = await leaderCtx.newPage();
  const playerPage = await playerCtx.newPage();

  try {
    // 1. Leader creates room
    await leaderPage.goto('/');
    await leaderPage.getByRole('button', { name: /Criar sala/i }).click();
    await leaderPage.getByLabel(/Nome da partida/i).fill('Mesa E2E WebRTC');
    await leaderPage.getByLabel(/Seu nome/i).fill('Rafael');
    await leaderPage.getByRole('button', { name: /Criar sala e abrir painel/i }).click();

    await expect(leaderPage.getByText('Mesa E2E WebRTC').first()).toBeVisible();

    // 2. Leader generates WebRTC invite offer
    await leaderPage.getByRole('button', { name: /Adicionar jogador/i }).click();
    await leaderPage.getByRole('button', { name: /Gerar QR Code de convite/i }).click();

    await expect(leaderPage.getByText(/Passo 1: Jogador lê este QR Code/i)).toBeVisible({
      timeout: 10_000,
    });
    await leaderPage.locator('summary', { hasText: /Visualizar \/ selecionar texto/i }).click();
    const offerCode = await leaderPage.locator('textarea[readonly]').inputValue();
    expect(offerCode.startsWith('SBI1:')).toBe(true);

    // 3. Player joins room with Offer code
    await playerPage.goto('/');
    await playerPage.getByRole('button', { name: /Entrar em sala/i }).click();
    await playerPage.locator('textarea').first().fill(offerCode);
    await playerPage.getByRole('button', { name: /Validar código/i }).click();

    await expect(playerPage.getByText('Convite validado')).toBeVisible();
    await playerPage.getByLabel(/Seu nome na partida/i).fill('Camila');
    await playerPage.getByRole('button', { name: /Gerar código de resposta/i }).click();

    await expect(playerPage.getByText(/Passo 2: Mostre este QR Code ao líder/i)).toBeVisible({
      timeout: 10_000,
    });
    await playerPage.locator('summary', { hasText: /Visualizar \/ selecionar texto/i }).click();
    const answerCode = await playerPage.locator('textarea[readonly]').inputValue();
    expect(answerCode.startsWith('SBI1:')).toBe(true);

    // 4. Leader accepts Answer -> real WebRTC DataChannel connects
    await leaderPage.locator('textarea[placeholder*="resposta"]').fill(answerCode);
    await leaderPage.getByRole('button', { name: /Validar código/i }).click();

    await expect(leaderPage.getByText('Jogador conectado!')).toBeVisible({ timeout: 10_000 });
    await expect(playerPage.getByText('R$ 25.000.000').first()).toBeVisible({ timeout: 10_000 });

    // 5. Leader starts match
    await leaderPage.getByRole('button', { name: /Concluir/i }).click();
    await leaderPage.getByRole('button', { name: /Iniciar partida/i }).click();

    // 6. Camila transfers R$ 1.500.000 to Rafael via POS keypad
    await playerPage.getByRole('button', { name: /Transferir/i }).click();
    await playerPage.getByRole('button', { name: /Rafael/i }).click();
    await playerPage.getByRole('button', { name: '+1M', exact: true }).click();
    await playerPage.getByRole('button', { name: '+500K', exact: true }).click();
    await playerPage.getByRole('button', { name: /Continuar para confirmação/i }).click();
    await playerPage.getByRole('button', { name: /Confirmar operação/i }).click();

    await expect(playerPage.getByText('Comprovante Digital')).toBeVisible({ timeout: 10_000 });
    await playerPage.getByRole('button', { name: /Concluir/i }).click();

    await expect(playerPage.getByText('R$ 23.500.000').first()).toBeVisible();
    await expect(leaderPage.getByText('R$ 26.500.000').first()).toBeVisible({ timeout: 10_000 });

    // 7. Camila requests R$ 2.000.000 Pass Go credit -> Leader authorizes in Leader Panel
    await playerPage.getByRole('button', { name: /Passar Início/i }).click();
    await expect(playerPage.getByText(/Solicitação de pró-labore enviada ao líder/i)).toBeVisible({
      timeout: 10_000,
    });

    await leaderPage.getByRole('button', { name: 'Líder' }).click();
    await expect(leaderPage.getByText(/Camila pediu crédito ao Banco/i)).toBeVisible({
      timeout: 10_000,
    });
    await leaderPage.getByRole('button', { name: /Autorizar crédito/i }).click();
    await expect(leaderPage.getByText('Comprovante Digital')).toBeVisible({ timeout: 10_000 });
    await leaderPage.getByRole('button', { name: /Concluir/i }).click();

    await expect(playerPage.getByText('R$ 25.500.000').first()).toBeVisible({ timeout: 10_000 });

    // 8. Leader reverses Camila's R$ 1.500.000 transfer in History
    await leaderPage.getByRole('button', { name: 'Extrato' }).click();
    await leaderPage
      .locator('article', { hasText: '1.500.000' })
      .getByRole('button', { name: /Estornar/i })
      .click();
    await leaderPage.getByRole('button', { name: /Confirmar estorno/i }).click();
    await expect(leaderPage.getByText('Comprovante Digital')).toBeVisible({ timeout: 10_000 });
    await leaderPage.getByRole('button', { name: /Concluir/i }).click();

    // After reversal: Rafael returns to R$ 25.000.000, Camila goes to R$ 27.000.000
    await expect(playerPage.getByText('R$ 27.000.000').first()).toBeVisible({ timeout: 10_000 });
    await leaderPage.getByRole('button', { name: 'Maquininha' }).click();
    await expect(leaderPage.getByText('R$ 25.000.000').first()).toBeVisible();

    // 9. Leader reloads page completely -> restores room & transactions from IndexedDB
    await leaderPage.reload();
    await leaderPage.getByRole('button', { name: /Minhas salas/i }).click();
    await expect(leaderPage.getByText('Mesa E2E WebRTC')).toBeVisible();
    await leaderPage.getByRole('button', { name: /Continuar/i }).click();
    await expect(leaderPage.getByText('R$ 25.000.000').first()).toBeVisible();

    // 10. Leader generates Reconnect invite and Camila reconnects after reload using persisted ECDSA key
    await leaderPage.getByRole('button', { name: 'Líder' }).click();
    await leaderPage.getByRole('button', { name: /Reconectar/i }).first().click();
    await leaderPage.getByRole('button', { name: /Gerar QR Code de convite/i }).click();
    await expect(leaderPage.getByText(/Passo 1: Jogador lê este QR Code/i)).toBeVisible({
      timeout: 10_000,
    });
    await leaderPage.locator('summary', { hasText: /Visualizar \/ selecionar texto/i }).click();
    const reconnectOffer = await leaderPage.locator('textarea[readonly]').inputValue();

    await playerPage.reload();
    await playerPage.getByRole('button', { name: /Entrar em sala/i }).click();
    await playerPage.locator('textarea').first().fill(reconnectOffer);
    await playerPage.getByRole('button', { name: /Validar código/i }).click();
    await playerPage.getByRole('button', { name: /Gerar código de resposta/i }).click();
    await expect(playerPage.getByText(/Passo 2: Mostre este QR Code ao líder/i)).toBeVisible({
      timeout: 10_000,
    });
    await playerPage.locator('summary', { hasText: /Visualizar \/ selecionar texto/i }).click();
    const reconnectAnswer = await playerPage.locator('textarea[readonly]').inputValue();

    await leaderPage.locator('textarea[placeholder*="resposta"]').fill(reconnectAnswer);
    await leaderPage.getByRole('button', { name: /Validar código/i }).click();

    await expect(leaderPage.getByText('Jogador conectado!')).toBeVisible({ timeout: 10_000 });
    await expect(playerPage.getByText('R$ 27.000.000').first()).toBeVisible({ timeout: 10_000 });
  } finally {
    await leaderCtx.close();
    await playerCtx.close();
  }
});
