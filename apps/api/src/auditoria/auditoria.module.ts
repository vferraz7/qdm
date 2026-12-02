import { Global, Module } from '@nestjs/common';
import { AuditoriaService } from './auditoria.service.js';

/** Global: todo módulo que muda dados registra auditoria. */
@Global()
@Module({ providers: [AuditoriaService], exports: [AuditoriaService] })
export class AuditoriaModule {}
