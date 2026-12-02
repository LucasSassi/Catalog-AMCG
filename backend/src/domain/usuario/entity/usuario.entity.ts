import type { RoleUsuario } from "./usuario.constants";

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  produtorId?: string;
  role: RoleUsuario;
  createdAt: Date;
  updatedAt: Date;
}

export type UsuarioPublico = Omit<Usuario, "senhaHash">;

export interface CadastrarUsuarioInput {
  nome: string;
  email: string;
  senha: string;
}

export interface LoginUsuarioInput {
  email: string;
  senha: string;
}

export interface AtualizarUsuarioInput {
  nome?: string;
  email?: string;
  senha?: string;
}

export interface AlterarRoleUsuarioInput {
  role: RoleUsuario;
}

export interface GarantirAdminInput {
  email: string;
  nome?: string;
  senha?: string;
}

export type AcaoGarantirAdmin = "criado" | "promovido" | "inalterado";

export interface GarantirAdminResult {
  usuario: UsuarioPublico;
  acao: AcaoGarantirAdmin;
}

export interface LoginUsuarioResult {
  usuario: UsuarioPublico;
  token: string;
}
