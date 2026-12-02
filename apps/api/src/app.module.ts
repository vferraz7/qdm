import { Module, type DynamicModule, type Type } from '@nestjs/common';
import { AuditoriaModule } from './auditoria/auditoria.module.js';
import { IdempotenciaModule } from './comum/idempotencia/idempotencia.module.js';
import { ConfigModule } from './config/config.module.js';
import type { Config } from './config/config.js';
import { BancoModule } from './db/banco.module.js';
import { HealthModule } from './health/health.module.js';

@Module({})
export class AppModule {
  /** `modulosExtras`: só para os testes registrarem rotas próprias. */
  static com(config: Config, modulosExtras: Type[] = []): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.comValores(config),
        BancoModule,
        AuditoriaModule,
        IdempotenciaModule,
        HealthModule,
        ...modulosExtras,
      ],
    };
  }
}
