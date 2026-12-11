import {
  ConsoleEmailSender,
  type IEmailSender,
} from "../../application/services/email/email-sender";
import { RecuperacaoSenhaService } from "../../application/services/recuperacao-senha.service";
import type { ICodigoVerificacaoRepository } from "../../application/services/verificacao/codigo-verificacao.repository";
import type { IUsuarioService } from "../../domain/usuario/entity/interfaces/usuario.service.interface";
import { UsuarioRepositoryRead } from "../../infraestructure/repository/usuario/usuario.repository.read";
import { CodigoVerificacaoRepository } from "../../infraestructure/repository/verificacao/codigo-verificacao.repository";

export interface CreateRecuperacaoSenhaServiceOptions {
  jwtSecret: string;
  usuarioService: IUsuarioService;
  emailSender?: IEmailSender;
  codigos?: ICodigoVerificacaoRepository;
}

export function createRecuperacaoSenhaService(
  options: CreateRecuperacaoSenhaServiceOptions,
): RecuperacaoSenhaService {
  return new RecuperacaoSenhaService({
    jwtSecret: options.jwtSecret,
    usuarios: new UsuarioRepositoryRead(),
    usuarioService: options.usuarioService,
    emailSender: options.emailSender ?? new ConsoleEmailSender(),
    codigos: options.codigos ?? new CodigoVerificacaoRepository(),
  });
}
