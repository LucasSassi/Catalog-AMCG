import type { RoleUsuario } from "../usuario.constants";
import type {
  AtualizarUsuarioInput,
  GarantirAdminInput,
  CadastrarUsuarioInput,
  GarantirAdminResult,
  LoginUsuarioInput,
  LoginUsuarioResult,
  UsuarioPublico,
} from "../usuario.entity";

export interface IUsuarioService {
  cadastrar(input: CadastrarUsuarioInput): Promise<UsuarioPublico>;
  login(input: LoginUsuarioInput): Promise<LoginUsuarioResult>;
  list(): Promise<UsuarioPublico[]>;
  getById(id: string): Promise<UsuarioPublico>;
  update(id: string, input: AtualizarUsuarioInput): Promise<UsuarioPublico>;
  remove(actorId: string, targetId: string): Promise<void>;
  alterarRole(
    actorId: string,
    targetId: string,
    role: RoleUsuario,
  ): Promise<UsuarioPublico>;
  garantirAdmin(input: GarantirAdminInput): Promise<GarantirAdminResult>;
}
