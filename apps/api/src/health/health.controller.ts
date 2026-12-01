import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Pool } from 'pg';
import { POOL } from '../db/banco.module.js';

const TIMEOUT_MS = 2_000;

export interface Saude {
  status: 'ok' | 'erro';
  banco: 'ok' | 'indisponivel';
}

@ApiTags('saude')
@Controller('health')
export class HealthController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  @Get()
  @ApiResponse({ status: 200, description: 'API e banco respondendo.' })
  @ApiResponse({ status: 503, description: 'Banco indisponível.' })
  async verificar(): Promise<Saude> {
    if (await this.bancoResponde()) return { status: 'ok', banco: 'ok' };
    const corpo: Saude = { status: 'erro', banco: 'indisponivel' };
    throw new ServiceUnavailableException(corpo);
  }

  private async bancoResponde(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const limite = new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        resolve(false);
      }, TIMEOUT_MS);
    });
    const consulta = this.pool.query('SELECT 1').then(
      () => true,
      () => false,
    );
    try {
      return await Promise.race([consulta, limite]);
    } finally {
      clearTimeout(timer);
    }
  }
}
