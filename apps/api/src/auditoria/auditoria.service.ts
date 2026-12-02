import { Injectable } from '@nestjs/common';
import { eventoAuditoria } from '../db/schema/index.js';
import { TransacaoService } from '../db/transacao.js';

export interface EventoAuditoria {
  /** Quem fez a mudança; `null` = o próprio sistema. */
  atorId: string | null;
  /** Ex.: 'preco.criar', 'quintal.suspender'. */
  acao: string;
  entidade: string;
  entidadeId: string;
  antes: unknown;
  depois: unknown;
}

/**
 * Regra 3: toda mudança de dados gera `evento_auditoria` na mesma transação. O evento só é
 * gravado dentro de `TransacaoService.executar`; fora dela, `registrar` falha.
 */
@Injectable()
export class AuditoriaService {
  constructor(private readonly transacao: TransacaoService) {}

  async registrar(evento: EventoAuditoria): Promise<void> {
    const tx = this.transacao.atual();
    await tx.insert(eventoAuditoria).values({
      ator_id: evento.atorId,
      acao: evento.acao,
      entidade: evento.entidade,
      entidade_id: evento.entidadeId,
      antes: evento.antes ?? null,
      depois: evento.depois ?? null,
    });
  }
}
