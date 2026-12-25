import { formatMoney } from '../domain/money';
import type { CurrencySymbol, RoomStatus, Transaction, TransactionType } from '../domain/types';

export function formatDateTime(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatTimeShort(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(ts));
}

export function getTransactionTypeLabel(type: TransactionType): string {
  switch (type) {
    case 'TRANSFER':
      return 'Transferência';
    case 'RENT':
      return 'Aluguel';
    case 'BANK_PAYMENT':
      return 'Pagamento ao Banco';
    case 'BANK_CREDIT':
      return 'Crédito do Banco';
    case 'REVERSAL':
      return 'Estorno';
  }
}

export function getRoomStatusLabel(status: RoomStatus): string {
  switch (status) {
    case 'lobby':
      return 'Sala de espera';
    case 'active':
      return 'Em andamento';
    case 'paused':
      return 'Pausada';
    case 'ended':
      return 'Encerrada';
  }
}

export function formatReceiptText(
  tx: Transaction,
  roomName: string,
  shortCode: string,
  symbol: CurrencySymbol
): string {
  return [
    '=== COMPROVANTE BANCO DIGITAL ===',
    `Partida: ${roomName} (${shortCode})`,
    `Transação: ${tx.id}`,
    `Seq: #${tx.seq}`,
    `Data/Hora: ${formatDateTime(tx.createdAt)}`,
    `Operação: ${getTransactionTypeLabel(tx.type)}`,
    `De: ${tx.fromName}`,
    `Para: ${tx.toName}`,
    `Valor: ${formatMoney(tx.amount, symbol)}`,
    `Descrição: ${tx.description}`,
    `Estado: ${tx.status === 'REVERSED' ? 'ESTORNADA' : 'CONFIRMADA'}`,
    tx.reversalOfTxId ? `Estorno de: ${tx.reversalOfTxId}` : null,
    tx.reversedByTxId ? `Estornada por: ${tx.reversedByTxId}` : null,
    '=================================',
  ]
    .filter(Boolean)
    .join('\n');
}
