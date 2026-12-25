# Banco Digital — Maquininha Multiplayer (Super Banco Imobiliário)

Aplicação web progressiva (**PWA**) mobile-first para substituir a maquininha física do **Super Banco Imobiliário (Estrela)** usando apenas os navegadores dos celulares conectados na mesma rede Wi-Fi.

- **100% estático e gratuito** (compatível com **GitHub Pages** em `https://miraxicloud-png.github.io/Banco-imobili-rio/`).
- **Sem backend, sem banco em nuvem, sem Firebase/Supabase e sem servidores de sinalização externos**.
- **Comunicação P2P real via WebRTC Data Channels** (`iceServers: []`, priorizando candidatos locais na rede Wi-Fi).
- **Autoridade financeira no celular do líder** com persistência local em **IndexedDB** e histórico imutável.

---

## Sumário

1. [Arquitetura e Segurança](#arquitetura-e-segurança)
2. [Instalação e Desenvolvimento Local](#instalação-e-desenvolvimento-local)
3. [Publicação no GitHub Pages](#publicação-no-github-pages)
4. [Guia de Conexão entre Celulares](#guia-de-conexão-entre-celulares)
5. [Guia de Recuperação de Salas e Jogadores](#guia-de-recuperação-de-salas-e-jogadores)
6. [Guia de Backup e Restauração](#guia-de-backup-e-restauração)
7. [Testes Automatizados e Roteiro em Dois Celulares Reais](#testes-automatizados-e-roteiro-em-dois-celulares-reais)
8. [Limitações Técnicas Conhecidas](#limitações-técnicas-conhecidas)

---

## Arquitetura e Segurança

- **Líder (Banqueiro Autoritativo)**:
  - Cria salas, define configurações, aprova créditos solicitados ao Banco, valida todas as transações com aritmética estritamente inteira, previne pagamentos duplicados (idempotência via `clientRequestId`), grava cada operação confirmada no IndexedDB **antes** de transmitir aos clientes e é o único autorizado a realizar **estornos** (sem apagar o registro original).
- **Clientes (Jogadores)**:
  - Cada navegador gera um par de chaves criptográficas **ECDSA P-256** via WebCrypto API (`src/auth/identity.ts`), armazenado localmente em IndexedDB.
  - Ao conectar ou reconectar via WebRTC, o líder envia um desafio aleatório (`AUTH_CHALLENGE`) que o cliente assina com sua chave privada. Ninguém consegue assumir o cartão de outro jogador apenas digitando o nome ou o código visual da sala.
- **Organização Modular (`src/`)**:
  - `src/domain/`: tipos, constantes/temas de cartões, validação inteira (`money.ts`) e motor financeiro autoritativo (`ledger.ts`).
  - `src/auth/`: geração de identidade ECDSA P-256, assinatura e verificação de desafios (`identity.ts`).
  - `src/storage/`: IndexedDB com versionamento e migrações (`db.ts`), repositório do líder (`leaderStore.ts`), repositório do cliente (`clientStore.ts`) e backups JSON com checksum SHA-256 (`backup.ts`).
  - `src/net/`: compressão de sinalização WebRTC com `fflate` + divisão em QR Codes sequenciais (`signaling.ts`), validação estrita do protocolo (`protocol.ts`) e gerenciamento de sessões P2P (`webrtcManager.ts`).
  - `src/ui/`: componentes reutilizáveis (`VirtualCard`, `POSKeypad`, `QRDisplay`, `QRScanner`, `ConnectionBadge`, `AlertDialog`, `AppShell`) e todas as 16 telas do sistema.

---

## Instalação e Desenvolvimento Local

Requisitos: **Node.js 22+** e **npm**.

```bash
git clone https://github.com/miraxicloud-png/Banco-imobili-rio.git
cd Banco-imobili-rio
npm install
npm run dev
```

Comandos úteis:

- `npm run typecheck` — Verificação estrita de tipos TypeScript.
- `npm test` — Executa a suíte de testes unitários e de integração em Vitest.
- `npm run build` — Gera o bundle estático pronto para publicação em `dist/` (incluindo Service Worker com lista de precache atualizada).
- `npm run test:e2e` — Executa o teste ponta a ponta em Google Chrome real (dois contextos WebRTC independentes + persistência em IndexedDB).

> **Observação para jogadores finais**: nenhum jogador precisa instalar Node.js ou rodar comandos de terminal. Basta acessar a URL publicada no navegador do celular (e, opcionalmente, instalar na tela inicial como PWA).

---

## Publicação no GitHub Pages

O projeto já está configurado com `base: './'` no `vite.config.ts`, caminhos relativos no `manifest.webmanifest` e Service Worker (`public/sw.js`), além do workflow automatizado em `.github/workflows/deploy.yml`.

Para ativar no repositório `miraxicloud-png/Banco-imobili-rio`:

1. No GitHub, acesse **Settings → Pages**.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
3. Faça `push` na branch `main` (ou execute manualmente o workflow **Deploy Static App to GitHub Pages** na aba **Actions**).
4. O site ficará disponível em:
   `https://miraxicloud-png.github.io/Banco-imobili-rio/`

---

## Guia de Conexão entre Celulares

Como não existe servidor de sinalização nem STUN/TURN externo, o pareamento é feito manualmente entre os celulares:

1. Conecte todos os celulares na **mesma rede Wi-Fi**.
2. No celular do **Líder**, crie ou abra a sala e toque em **Adicionar jogador (QR)** (ou no Painel do Líder → **Conectar novo jogador via QR Code**).
3. O sistema coleta os candidatos ICE locais e exibe o **QR Code de convite** (ou código em texto `SBI1:...`). Se a oferta for longa, o sistema divide automaticamente em QR Codes sequenciais (`Parte 1 de N`).
4. No celular do **Jogador**, abra o site, toque em **Entrar em sala** e escaneie o QR Code (ou cole o texto).
5. Informe seu nome e a cor do cartão e toque em **Gerar código de resposta**.
6. O celular do **Líder** escaneia o QR Code de resposta (ou cola o texto).
7. A conexão WebRTC Data Channel é estabelecida diretamente na rede local e o jogador passa a ver seu cartão e saldo em tempo real.

> **Importante**: o código curto da sala (ex.: `ABC-123`) serve apenas para identificação visual. Sem servidor externo, um código curto sozinho não descobre outros aparelhos na rede.

---

## Guia de Recuperação de Salas e Jogadores

### Se o líder fechar o navegador ou recarregar a página
1. Os dados da sala continuam salvos no **IndexedDB** do navegador do líder.
2. Ao abrir o site novamente, acesse **Minhas salas** e toque em **Continuar** na partida desejada.
3. O estado, os saldos e o histórico completo são restaurados imediatamente.
4. Como os canais WebRTC não sobrevivem ao fechamento da aba, gere novos convites no modo **Reconectar** para cada jogador voltar à sessão ativa.

### Se um jogador recarregar ou fechar o navegador (mesmo aparelho/navegador)
1. O navegador do jogador guarda sua identidade criptográfica (`ECDSA P-256`) no IndexedDB.
2. No celular do líder, acesse **Painel do Líder → Reconectar** ao lado do nome do jogador.
3. O jogador lê o QR de reconexão em **Entrar em sala**; o navegador assina o desafio automaticamente provando ser o titular legítimo.

### Se um jogador limpar os dados do navegador ou trocar de celular
1. No celular do líder, acesse **Painel do Líder → Recuperar celular** ao lado do jogador correspondente.
2. Gere o QR Code de recuperação (vinculado exclusivamente àquele `playerId`).
3. O novo celular lê o convite e vincula uma nova chave criptográfica ao cartão existente, **revogando a chave anterior**.

---

## Guia de Backup e Restauração

- **Exportar partida**: em **Minhas salas** ou **Backup e recuperação**, toque em **Exportar backup** para baixar um arquivo `.json` contendo sala, configurações, jogadores, identidades autorizadas, saldos, solicitações e histórico completo com checksum **SHA-256**.
- **Importar partida**: em **Backup e recuperação**, selecione o arquivo `.json`. O sistema valida o formato, o checksum SHA-256 e a integridade matemática do livro-razão antes de restaurar no IndexedDB.
- **Backup de chave do dispositivo**: também é possível exportar/restaurar sua chave ECDSA P-256 pessoal na tela **Backup e recuperação**.

---

## Testes Automatizados e Roteiro em Dois Celulares Reais

### O que foi executado automaticamente neste ambiente
- **Testes unitários (`npm test`)**: criação de sala, persistência IndexedDB, migrações de esquema, restauração, backup JSON e adulteração de checksum, cadastro de jogadores e limite máximo, transferências, débitos, créditos com autorização do líder, saldo insuficiente, idempotência contra cliques repetidos, reconexão e rotação de chave, estornos sem duplicação, permissões, integridade do histórico e compressão/validação de sinalização WebRTC.
- **Teste E2E em navegador real (`npm run test:e2e`)**: dois contextos independentes do Google Chrome conectando via WebRTC Data Channel real no servidor estático (`vite preview`), autenticando via ECDSA P-256, realizando transferência, solicitação e aprovação de crédito, estorno, recarregamento completo da página do líder com restauração via IndexedDB e reconexão autenticada do jogador.

### Limitação e Roteiro de Teste em Dois Celulares Físicos
Neste ambiente de servidor Linux não existem dois celulares físicos conectados a um roteador Wi-Fi real nem câmera física apontada para outra tela. Recomenda-se validar em campo seguindo este roteiro:

1. Acesse `https://miraxicloud-png.github.io/Banco-imobili-rio/` em dois celulares (ex.: Android Chrome e iOS Safari) conectados ao mesmo Wi-Fi doméstico.
2. Celular A cria a sala e gera o convite em QR Code.
3. Celular B entra na sala usando a câmera para ler o QR Code do Celular A e exibe o QR Code de resposta.
4. Celular A usa a câmera para ler o QR Code de resposta do Celular B.
5. Teste uma transferência, uma cobrança entre jogadores, um pagamento ao banco, um crédito aprovado pelo líder e um estorno.
6. Feche a aba do Celular A (líder), reabra em **Minhas salas → Continuar** e valide o fluxo de **Reconectar** com o Celular B.
7. Ative o modo avião temporariamente após carregar a PWA para confirmar o acesso offline ao histórico e à tela de fallback.

---

## Limitações Técnicas Conhecidas

1. **Dependência da rede Wi-Fi local (sem STUN/TURN)**: como o sistema não utiliza servidores STUN/TURN externos nem sinalização na nuvem, conexões P2P podem falhar em redes com **isolamento de clientes (AP Isolation)**, redes corporativas/públicas com firewall restritivo ou quando os celulares estão em redes/dados móveis diferentes.
2. **Privacidade mDNS em navegadores modernos**: alguns navegadores ocultam o IP local por candidatos `.local` (mDNS). Caso o pareamento falhe em redes restritas, utilize Wi-Fi doméstico padrão ou permita permissões de rede local quando solicitadas pelo navegador.
3. **Suspensão em segundo plano pelo sistema operacional**: navegadores móveis (especialmente iOS Safari e Android com economia agressiva de bateria) podem suspender abas em segundo plano. Se o celular do líder dormir ou trocar de aplicativo por muito tempo, o canal WebRTC será encerrado até que o líder retorne ao app e os jogadores reconectem.
4. **Capacidade de QR Code**: ofertas/respostas WebRTC comprimidas com `fflate` cabem normalmente em um único QR Code, mas dispositivos com muitas interfaces de rede (VPNs/IPv6 múltiplos) geram payloads maiores — nesses casos, o app alterna automaticamente para QR Codes sequenciais ou cópia em texto.