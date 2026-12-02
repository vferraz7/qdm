import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Injectable } from '@nestjs/common';
import { DB, type Banco } from './tokens.js';

/** Transação do Drizzle: mesma API de consulta do `Banco`. */
export type Transacao = Parameters<Parameters<Banco['transaction']>[0]>[0];

/**
 * Guarda a transação corrente no contexto assíncrono da requisição. Quem muda dados roda dentro
 * de `executar` e usa `atual()`; assim a mudança, o evento de auditoria (regra 3) e a chave de
 * idempotência caem na mesma transação sem passar `tx` de mão em mão.
 */
@Injectable()
export class TransacaoService {
  private readonly contexto = new AsyncLocalStorage<Transacao>();

  constructor(@Inject(DB) private readonly db: Banco) {}

  /** Roda `fn` numa transação. Se já houver uma ativa, reaproveita a mesma. */
  executar<T>(fn: (tx: Transacao) => Promise<T>): Promise<T> {
    const ativa = this.contexto.getStore();
    if (ativa) return fn(ativa);
    return this.db.transaction((tx) => this.contexto.run(tx, () => fn(tx)));
  }

  /** A transação ativa. Fora de `executar` é erro de programação. */
  atual(): Transacao {
    const tx = this.contexto.getStore();
    if (!tx)
      throw new Error('Sem transação ativa: rode a escrita dentro de TransacaoService.executar.');
    return tx;
  }
}
