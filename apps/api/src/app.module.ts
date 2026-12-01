import { Module, type DynamicModule } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import type { Config } from './config/config.js';
import { BancoModule } from './db/banco.module.js';
import { HealthModule } from './health/health.module.js';

@Module({})
export class AppModule {
  static com(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.comValores(config), BancoModule, HealthModule],
    };
  }
}
