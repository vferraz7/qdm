import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { idempotencia } from '../../db/schema/index.js';
import { TransacaoService } from '../../db/transacao.js';

export const CABECALHO_IDEMPOTENCIA = 'idempotency-key';
const TAMANHO_MAXIMO_CHAVE = 255;
const METODOS_DE_ESCRITA = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** O que o interceptor usa da requisição do Express. `usuario` é preenchido pela autenticação. */
export interface RequisicaoAutenticada {
  method: string;
  originalUrl: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  usuario?: { id: string };
}

interface Response {
  statusCode: number;
  status(codigo: number): unknown;
}

interface RespostaSalva {
  status: number;
  corpo: unknown;
}

/**
 * Escritas com `Idempotency-Key` executam uma vez só. A chave é travada (advisory lock) numa
 * transação que envolve o handler: a mudança, a auditoria e a resposta salva entram juntas ou
 * nenhuma entra. Repetições, inclusive simultâneas, recebem a mesma resposta sem reexecutar.
 * Se o handler falhar, nada é guardado e a mesma chave pode ser tentada de novo.
 */
@Injectable()
export class IdempotenciaInterceptor implements NestInterceptor {
  constructor(private readonly transacao: TransacaoService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest<RequisicaoAutenticada>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const cabecalho = req.headers[CABECALHO_IDEMPOTENCIA];
    if (!METODOS_DE_ESCRITA.has(req.method) || cabecalho === undefined) return next.handle();

    const chave = Array.isArray(cabecalho) ? cabecalho[0] : cabecalho;
    if (!chave || chave.length > TAMANHO_MAXIMO_CHAVE) {
      throw new BadRequestException(
        `O cabeçalho Idempotency-Key deve ter de 1 a ${String(TAMANHO_MAXIMO_CHAVE)} caracteres.`,
      );
    }
    const usuarioId = req.usuario?.id;
    if (!usuarioId) {
      throw new UnauthorizedException('Faça login para enviar uma requisição com Idempotency-Key.');
    }
    const hash = hashDaRequisicao(req);

    return from(
      this.transacao.executar(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`);
        const [existente] = await tx
          .select()
          .from(idempotencia)
          .where(eq(idempotencia.chave, chave));

        if (existente) {
          if (existente.usuario_id !== usuarioId) {
            throw new ConflictException('Esta Idempotency-Key já foi usada por outro usuário.');
          }
          if (existente.hash_requisicao !== hash) {
            throw new UnprocessableEntityException(
              'Esta Idempotency-Key já foi usada numa requisição diferente. Gere uma chave nova.',
            );
          }
          const salva = existente.resposta as RespostaSalva;
          res.status(salva.status);
          return salva.corpo;
        }

        const corpo: unknown =
          (await lastValueFrom(next.handle(), { defaultValue: undefined })) ?? null;
        const resposta: RespostaSalva = { status: res.statusCode, corpo };
        await tx
          .insert(idempotencia)
          .values({ chave, usuario_id: usuarioId, hash_requisicao: hash, resposta });
        return corpo;
      }),
    );
  }
}

/** Método, rota e corpo: a mesma chave só vale para a mesma requisição. */
function hashDaRequisicao(req: RequisicaoAutenticada): string {
  const corpo = req.body ?? null;
  return createHash('sha256')
    .update(`${req.method} ${req.originalUrl}\n${JSON.stringify(corpo)}`)
    .digest('hex');
}
