import { UsuarioService } from "../../domain/usuario/service/usuario.service";
import { InMemoryUsuarioRepository } from "./usuario.repository.mock";

export function criarUsuarioServiceComAdmins(
  jwtSecret: string,
  adminIds: string[],
): UsuarioService {
  const repository = new InMemoryUsuarioRepository();

  for (const id of adminIds) {
    repository.seed({ id, email: `admin-${id}@amcg.org`, role: "admin" });
  }

  return new UsuarioService({
    readRepository: repository,
    writeRepository: repository,
    jwtSecret,
  });
}
