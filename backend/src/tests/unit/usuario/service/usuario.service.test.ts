import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { UsuarioService } from "../../../../domain/usuario/service/usuario.service";
import { InMemoryUsuarioRepository } from "../../../mocks/usuario.repository.mock";

const JWT_SECRET = "test-secret";

describe("Quando usar o UsuarioService", () => {
  let repository: InMemoryUsuarioRepository;
  let service: UsuarioService;

  beforeEach(() => {
    repository = new InMemoryUsuarioRepository();
    service = new UsuarioService({
      readRepository: repository,
      writeRepository: repository,
      jwtSecret: JWT_SECRET,
    });
  });

  describe("Quando cadastrar", () => {
    it("Deve criar usuário com senha hasheada e sem expor senhaHash", async () => {
      const usuario = await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });

      expect(usuario).toMatchObject({
        nome: "Ana",
        email: "ana@amcg.org",
        role: "usuario",
      });
      expect(usuario).not.toHaveProperty("senhaHash");

      const stored = await repository.findByEmail("ana@amcg.org");
      expect(stored).not.toBeNull();
      expect(stored!.role).toBe("usuario");
      expect(stored!.senhaHash).not.toBe("senha123");
      expect(await bcrypt.compare("senha123", stored!.senhaHash)).toBe(true);
    });

    it("Deve lançar conflito quando o e-mail já existe", async () => {
      await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });

      await expect(
        service.cadastrar({
          nome: "Outra",
          email: "ANA@amcg.org",
          senha: "outra456",
        }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("Deve rejeitar senha curta", async () => {
      await expect(
        service.cadastrar({
          nome: "Ana",
          email: "ana@amcg.org",
          senha: "123",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("Quando fazer login", () => {
    beforeEach(async () => {
      await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });
    });

    it("Deve retornar token JWT e dados públicos", async () => {
      const result = await service.login({
        email: "ana@amcg.org",
        senha: "senha123",
      });

      expect(result.usuario.email).toBe("ana@amcg.org");
      expect(result.usuario.role).toBe("usuario");
      expect(result.usuario).not.toHaveProperty("senhaHash");

      const payload = jwt.verify(result.token, JWT_SECRET) as {
        sub: string;
        email: string;
        role: string;
      };
      expect(payload.email).toBe("ana@amcg.org");
      expect(payload.sub).toBe(result.usuario.id);
      expect(payload.role).toBe("usuario");
    });

    it("Deve rejeitar senha incorreta", async () => {
      await expect(
        service.login({
          email: "ana@amcg.org",
          senha: "errada",
        }),
      ).rejects.toMatchObject({ statusCode: 401 });
    });

    it("Deve rejeitar e-mail inexistente", async () => {
      await expect(
        service.login({
          email: "outro@amcg.org",
          senha: "senha123",
        }),
      ).rejects.toMatchObject({ statusCode: 401 });
    });
  });

  describe("Quando executar CRUD", () => {
    it("Deve listar, buscar, atualizar e remover usuário", async () => {
      const criado = await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });

      const lista = await service.list();
      expect(lista).toHaveLength(1);

      const encontrado = await service.getById(criado.id);
      expect(encontrado.nome).toBe("Ana");

      const atualizado = await service.update(criado.id, {
        nome: "Ana Silva",
        senha: "novaSenha1",
      });
      expect(atualizado.nome).toBe("Ana Silva");

      await expect(
        service.login({ email: "ana@amcg.org", senha: "novaSenha1" }),
      ).resolves.toMatchObject({ usuario: { id: criado.id } });

      await service.remove("admin-externo", criado.id);
      await expect(service.getById(criado.id)).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("Deve impedir atualizar para e-mail já usado", async () => {
      const primeiro = await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });
      await service.cadastrar({
        nome: "Bruno",
        email: "bruno@amcg.org",
        senha: "senha123",
      });

      await expect(
        service.update(primeiro.id, { email: "bruno@amcg.org" }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe("Quando alterar role", () => {
    it("Deve promover outro usuário a admin", async () => {
      const admin = await service.cadastrar({
        nome: "Admin",
        email: "admin@amcg.org",
        senha: "senha123",
      });
      await repository.update(admin.id, { role: "admin" });

      const alvo = await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });

      const atualizado = await service.alterarRole(admin.id, alvo.id, "admin");
      expect(atualizado.role).toBe("admin");
    });

    it("Deve recusar alterar a própria role", async () => {
      const admin = await service.cadastrar({
        nome: "Admin",
        email: "admin@amcg.org",
        senha: "senha123",
      });
      await repository.update(admin.id, { role: "admin" });

      await expect(
        service.alterarRole(admin.id, admin.id, "usuario"),
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("Deve recusar rebaixar o último administrador", async () => {
      repository.seed({ id: "a1", email: "a1@amcg.org", role: "admin" });

      await expect(
        service.alterarRole("outro", "a1", "usuario"),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: "Não é permitido excluir ou rebaixar o último administrador",
      });
      expect((await repository.findById("a1"))!.role).toBe("admin");
    });

    it("Deve permitir rebaixar um administrador quando houver outro", async () => {
      repository.seed({ id: "a1", email: "a1@amcg.org", role: "admin" });
      repository.seed({ id: "a2", email: "a2@amcg.org", role: "admin" });

      const atualizado = await service.alterarRole("a1", "a2", "usuario");
      expect(atualizado.role).toBe("usuario");
    });
  });

  describe("Quando remover usuário", () => {
    it("Deve recusar excluir o próprio usuário", async () => {
      repository.seed({ id: "a1", email: "a1@amcg.org", role: "admin" });
      repository.seed({ id: "a2", email: "a2@amcg.org", role: "admin" });

      await expect(service.remove("a1", "a1")).rejects.toMatchObject({
        statusCode: 400,
        message: "Não é permitido excluir o próprio usuário",
      });
      expect(await repository.findById("a1")).not.toBeNull();
    });

    it("Deve recusar excluir o último administrador", async () => {
      repository.seed({ id: "a1", email: "a1@amcg.org", role: "admin" });

      await expect(service.remove("outro", "a1")).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(await repository.findById("a1")).not.toBeNull();
    });

    it("Deve excluir um administrador quando houver outro", async () => {
      repository.seed({ id: "a1", email: "a1@amcg.org", role: "admin" });
      repository.seed({ id: "a2", email: "a2@amcg.org", role: "admin" });

      await service.remove("a1", "a2");
      expect(await repository.findById("a2")).toBeNull();
    });

    it("Deve lançar 404 para usuário inexistente", async () => {
      await expect(service.remove("a1", "999")).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("Quando garantir administrador", () => {
    it("Deve criar o administrador com senha hasheada quando não existir", async () => {
      const resultado = await service.garantirAdmin({
        nome: "Admin",
        email: "ADMIN@amcg.org",
        senha: "senha123",
      });

      expect(resultado.acao).toBe("criado");
      expect(resultado.usuario).toMatchObject({
        email: "admin@amcg.org",
        role: "admin",
      });
      expect(resultado.usuario).not.toHaveProperty("senhaHash");

      const stored = await repository.findByEmail("admin@amcg.org");
      expect(await bcrypt.compare("senha123", stored!.senhaHash)).toBe(true);
    });

    it("Deve aplicar as mesmas validações de senha do cadastro", async () => {
      await expect(
        service.garantirAdmin({
          nome: "Admin",
          email: "admin@amcg.org",
          senha: "12",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(await repository.findByEmail("admin@amcg.org")).toBeNull();
    });

    it("Deve exigir nome e senha para criar um novo administrador", async () => {
      await expect(
        service.garantirAdmin({ email: "admin@amcg.org" }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("Deve promover usuário existente sem alterar a senha", async () => {
      const usuario = await service.cadastrar({
        nome: "Ana",
        email: "ana@amcg.org",
        senha: "senha123",
      });

      const resultado = await service.garantirAdmin({
        email: "ana@amcg.org",
        senha: "outraSenha",
      });

      expect(resultado).toMatchObject({
        acao: "promovido",
        usuario: { id: usuario.id, role: "admin" },
      });
      const stored = await repository.findById(usuario.id);
      expect(await bcrypt.compare("senha123", stored!.senhaHash)).toBe(true);
    });

    it("Deve ser idempotente quando o usuário já é administrador", async () => {
      await service.garantirAdmin({
        nome: "Admin",
        email: "admin@amcg.org",
        senha: "senha123",
      });

      const resultado = await service.garantirAdmin({
        nome: "Admin",
        email: "admin@amcg.org",
        senha: "senha123",
      });

      expect(resultado.acao).toBe("inalterado");
      expect(await service.list()).toHaveLength(1);
    });
  });
});
