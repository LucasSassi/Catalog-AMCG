import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../common/errors/app-error";
import {
  BCRYPT_SALT_ROUNDS,
  JWT_EXPIRES_IN,
  MIN_SENHA_LENGTH,
  ROLE_PADRAO,
  ROLE_USUARIO,
  type RoleUsuario,
} from "../entity/usuario.constants";
import type { IUsuarioService } from "../entity/interfaces/usuario.service.interface";
import type {
  AtualizarUsuarioInput,
  CadastrarUsuarioInput,
  GarantirAdminInput,
  GarantirAdminResult,
  LoginUsuarioInput,
  LoginUsuarioResult,
  Usuario,
  UsuarioPublico,
} from "../entity/usuario.entity";
import type { IUsuarioRepositoryRead } from "../repository/usuario.repository.read";
import type { IUsuarioRepositoryWrite } from "../repository/usuario.repository.write";

export interface UsuarioServiceDeps {
  readRepository: IUsuarioRepositoryRead;
  writeRepository: IUsuarioRepositoryWrite;
  jwtSecret: string;
}

export class UsuarioService implements IUsuarioService {
  private readonly readRepository: IUsuarioRepositoryRead;
  private readonly writeRepository: IUsuarioRepositoryWrite;
  private readonly jwtSecret: string;

  constructor(deps: UsuarioServiceDeps) {
    this.readRepository = deps.readRepository;
    this.writeRepository = deps.writeRepository;
    this.jwtSecret = deps.jwtSecret;
  }

  async cadastrar(input: CadastrarUsuarioInput): Promise<UsuarioPublico> {
    const usuario = await this.criar(input, ROLE_PADRAO);
    return this.toPublico(usuario);
  }

  async garantirAdmin(input: GarantirAdminInput): Promise<GarantirAdminResult> {
    this.assertEmailValido(input.email);

    const existente = await this.readRepository.findByEmail(
      this.normalizeEmail(input.email),
    );

    if (existente) {
      if (existente.role === "admin") {
        return { usuario: this.toPublico(existente), acao: "inalterado" };
      }

      const promovido = await this.writeRepository.update(existente.id, {
        role: "admin",
      });

      if (!promovido) {
        throw new NotFoundError("Usuário não encontrado");
      }

      return { usuario: this.toPublico(promovido), acao: "promovido" };
    }

    if (input.nome === undefined || input.senha === undefined) {
      throw new ValidationError(
        "Nome e senha são obrigatórios para criar um novo administrador",
      );
    }

    const criado = await this.criar(
      { nome: input.nome, email: input.email, senha: input.senha },
      "admin",
    );

    return { usuario: this.toPublico(criado), acao: "criado" };
  }

  private async criar(
    input: CadastrarUsuarioInput,
    role: RoleUsuario,
  ): Promise<Usuario> {
    this.assertSenhaValida(input.senha);
    this.assertNomeValido(input.nome);
    this.assertEmailValido(input.email);

    const email = this.normalizeEmail(input.email);
    const existing = await this.readRepository.findByEmail(email);

    if (existing) {
      throw new ConflictError("E-mail já cadastrado");
    }

    const senhaHash = await bcrypt.hash(input.senha, BCRYPT_SALT_ROUNDS);
    return this.writeRepository.create({
      nome: input.nome.trim(),
      email,
      senhaHash,
      role,
    });
  }

  async login(input: LoginUsuarioInput): Promise<LoginUsuarioResult> {
    this.assertEmailValido(input.email);

    const email = this.normalizeEmail(input.email);
    const usuario = await this.readRepository.findByEmail(email);

    if (!usuario) {
      throw new UnauthorizedError("Credenciais inválidas");
    }

    const senhaValida = await bcrypt.compare(input.senha, usuario.senhaHash);

    if (!senhaValida) {
      throw new UnauthorizedError("Credenciais inválidas");
    }

    const token = jwt.sign(
      { sub: usuario.id, email: usuario.email, role: usuario.role },
      this.jwtSecret,
      { expiresIn: JWT_EXPIRES_IN },
    );

    return {
      usuario: this.toPublico(usuario),
      token,
    };
  }

  async list(): Promise<UsuarioPublico[]> {
    const usuarios = await this.readRepository.list();
    return usuarios.map((usuario) => this.toPublico(usuario));
  }

  async getById(id: string): Promise<UsuarioPublico> {
    const usuario = await this.readRepository.findById(id);

    if (!usuario) {
      throw new NotFoundError("Usuário não encontrado");
    }

    return this.toPublico(usuario);
  }

  async update(
    id: string,
    input: AtualizarUsuarioInput,
  ): Promise<UsuarioPublico> {
    if (
      input.nome === undefined &&
      input.email === undefined &&
      input.senha === undefined
    ) {
      throw new ValidationError("Nenhum campo para atualizar");
    }

    const atual = await this.readRepository.findById(id);

    if (!atual) {
      throw new NotFoundError("Usuário não encontrado");
    }

    const data: {
      nome?: string;
      email?: string;
      senhaHash?: string;
    } = {};

    if (input.nome !== undefined) {
      this.assertNomeValido(input.nome);
      data.nome = input.nome.trim();
    }

    if (input.email !== undefined) {
      this.assertEmailValido(input.email);
      const email = this.normalizeEmail(input.email);

      if (email !== atual.email) {
        const existing = await this.readRepository.findByEmail(email);
        if (existing) {
          throw new ConflictError("E-mail já cadastrado");
        }
      }

      data.email = email;
    }

    if (input.senha !== undefined) {
      this.assertSenhaValida(input.senha);
      data.senhaHash = await bcrypt.hash(input.senha, BCRYPT_SALT_ROUNDS);
    }

    const atualizado = await this.writeRepository.update(id, data);

    if (!atualizado) {
      throw new NotFoundError("Usuário não encontrado");
    }

    return this.toPublico(atualizado);
  }

  async remove(actorId: string, targetId: string): Promise<void> {
    if (actorId === targetId) {
      throw new ValidationError("Não é permitido excluir o próprio usuário");
    }

    const alvo = await this.readRepository.findById(targetId);

    if (!alvo) {
      throw new NotFoundError("Usuário não encontrado");
    }

    if (alvo.role === "admin") {
      await this.assertNaoEhUltimoAdmin();
    }

    const deleted = await this.writeRepository.delete(targetId);

    if (!deleted) {
      throw new NotFoundError("Usuário não encontrado");
    }
  }

  async alterarRole(
    actorId: string,
    targetId: string,
    role: RoleUsuario,
  ): Promise<UsuarioPublico> {
    this.assertRoleValida(role);

    if (actorId === targetId) {
      throw new ForbiddenError("Não é permitido alterar a própria role");
    }

    const alvo = await this.readRepository.findById(targetId);

    if (!alvo) {
      throw new NotFoundError("Usuário não encontrado");
    }

    if (alvo.role === "admin" && role !== "admin") {
      await this.assertNaoEhUltimoAdmin();
    }

    const atualizado = await this.writeRepository.update(targetId, { role });

    if (!atualizado) {
      throw new NotFoundError("Usuário não encontrado");
    }

    return this.toPublico(atualizado);
  }

  private toPublico(usuario: Usuario): UsuarioPublico {
    return {
      id: usuario.id,
      produtorId: usuario.produtorId,
      nome: usuario.nome,
      email: usuario.email,
      role: usuario.role,
      createdAt: usuario.createdAt,
      updatedAt: usuario.updatedAt,
    };
  }

  private normalizeEmail(email: string): string {
    return email.toLowerCase().trim();
  }

  private assertNomeValido(nome: string): void {
    if (!nome.trim()) {
      throw new ValidationError("Nome é obrigatório");
    }
  }

  private assertEmailValido(email: string): void {
    if (!email.trim() || !email.includes("@")) {
      throw new ValidationError("E-mail inválido");
    }
  }

  private assertSenhaValida(senha: string): void {
    if (senha.length < MIN_SENHA_LENGTH) {
      throw new ValidationError(
        `Senha deve ter no mínimo ${MIN_SENHA_LENGTH} caracteres`,
      );
    }
  }

  private async assertNaoEhUltimoAdmin(): Promise<void> {
    const totalAdmins = await this.readRepository.countByRole("admin");

    if (totalAdmins <= 1) {
      throw new ConflictError(
        "Não é permitido excluir ou rebaixar o último administrador",
      );
    }
  }

  private assertRoleValida(role: string): asserts role is RoleUsuario {
    if (!(ROLE_USUARIO as readonly string[]).includes(role)) {
      throw new ValidationError("Role inválida");
    }
  }
}
