import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createContaController } from "../../../application/controllers/conta.controller";
import { registrarVerificadorUsuario } from "../../../application/middleware/auth.middleware";
import { errorHandler } from "../../../application/middleware/error-handler.middleware";
import { criarUsuarioServiceComAdmins } from "../../mocks/usuario.service.mock";
import { UsuarioModel } from "../../../infraestructure/db/mongo/models/usuario.model";
import { ProdutoModel } from "../../../infraestructure/db/mongo/models/produto.model";
import { ProdutorModel } from "../../../infraestructure/db/mongo/models/produtor.model";
import type { IProdutoService } from "../../../domain/produto/entity/interfaces/produto.service.interface";
import { MAX_FOTOS } from "../../../domain/produto/entity/produto.constants";
import {
  FakeEmailSender,
  InMemoryCodigoVerificacaoRepository,
} from "../../mocks/codigo-verificacao.repository.mock";
const userId = "507f1f77bcf86cd799439011",
  producerId = "507f1f77bcf86cd799439012",
  productId = "507f1f77bcf86cd799439013";
const auth = (role = "usuario") =>
  `Bearer ${jwt.sign({ sub: userId, role }, "secret")}`;
const update = jest.fn();
const create = jest.fn();
function app(verificacao: Parameters<typeof createContaController>[3] = {}) {
  const a = express();
  registrarVerificadorUsuario(
    a,
    criarUsuarioServiceComAdmins("secret", [userId]),
  );
  a.use(express.json());
  a.use(
    "/api",
    createContaController(
      "secret",
      { update, create } as unknown as IProdutoService,
      undefined,
      verificacao,
    ),
  );
  a.use(errorHandler);
  return a;
}
afterEach(() => {
  jest.restoreAllMocks();
  update.mockReset();
  create.mockReset();
});

describe("Quando acessar rotas de conta sem a permissão necessária", () => {
  it("Deve exigir autenticação e restringir a gestão a administradores", async () => {
    expect((await request(app()).get("/api/minha-conta/produtos")).status).toBe(
      401,
    );
    expect(
      (
        await request(app())
          .get("/api/gestao/usuarios")
          .set("Authorization", auth())
      ).status,
    ).toBe(403);
  });

  it("Deve restringir a busca de produtores a administradores", async () => {
    expect(
      (
        await request(app())
          .get("/api/gestao/produtores")
          .set("Authorization", auth())
      ).status,
    ).toBe(403);
  });
});

describe("Quando o usuário listar os próprios produtos", () => {
  it("Deve resolver a conta pelo sub do token e aceitar conta sem vínculo", async () => {
    const lookup = jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId } as never);
    const result = await request(app())
      .get("/api/minha-conta/produtos")
      .set("Authorization", auth());
    expect(lookup).toHaveBeenCalledWith(userId);
    expect(result.body).toMatchObject({
      items: [],
      vinculado: false,
      hasNext: false,
    });
  });
});

describe("Quando o usuário editar um produto", () => {
  it.each(["CPF", "CNPJ"])(
    "Deve editar produtos pelo vínculo, independentemente de documento %s",
    async () => {
      jest
        .spyOn(UsuarioModel, "findById")
        .mockResolvedValue({ id: userId, produtorId: producerId } as never);
      const find = jest
        .spyOn(ProdutoModel, "findOne")
        .mockResolvedValue({ _id: productId, produtorId: producerId } as never);
      update.mockResolvedValue({
        id: productId,
        status: "PENDENTE",
        ativo: false,
      });
      const result = await request(app())
        .patch(`/api/minha-conta/produtos/${productId}`)
        .set("Authorization", auth())
        .send({ nome: "Produto atualizado", revisao: 2 });
      expect(result.status).toBe(200);
      expect(find).toHaveBeenCalledWith({
        _id: productId,
        produtorId: producerId,
      });
      expect(update).toHaveBeenCalledWith(productId, {
        nome: "Produto atualizado",
        revisao: 2,
        autorId: userId,
      });
    },
  );

  it("Deve impedir a edição de produto de outro produtor", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest.spyOn(ProdutoModel, "findOne").mockResolvedValue(null);
    const result = await request(app())
      .patch(`/api/minha-conta/produtos/${productId}`)
      .set("Authorization", auth())
      .send({ nome: "Outro", revisao: 0 });
    expect(result.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
  });

  it("Deve rejeitar campos de aprovação e transferência no endpoint do usuário", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest
      .spyOn(ProdutoModel, "findOne")
      .mockResolvedValue({ _id: productId } as never);
    const result = await request(app())
      .patch(`/api/minha-conta/produtos/${productId}`)
      .set("Authorization", auth())
      .send({ status: "APROVADO", produtorId: producerId, revisao: 0 });
    expect(result.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    { nome: "a".repeat(201) },
    { descricaoBreve: "a".repeat(201) },
    { descricao: "a".repeat(10001) },
  ])("Deve rejeitar textos acima do limite: %#", async (input) => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest
      .spyOn(ProdutoModel, "findOne")
      .mockResolvedValue({ _id: productId, produtorId: producerId } as never);
    const result = await request(app())
      .patch(`/api/minha-conta/produtos/${productId}`)
      .set("Authorization", auth())
      .send({ ...input, revisao: 2 });
    expect(result.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it.each(["fotosAvaliacao", "fotosDivulgacao"])(
    "Deve rejeitar %s acima do limite de fotos",
    async (campo) => {
      jest
        .spyOn(UsuarioModel, "findById")
        .mockResolvedValue({ id: userId, produtorId: producerId } as never);
      jest
        .spyOn(ProdutoModel, "findOne")
        .mockResolvedValue({ _id: productId, produtorId: producerId } as never);
      const foto = {
        url: "data:image/png;base64,AAAA",
        contentType: "image/png",
        nomeOriginal: "foto.png",
      };
      const result = await request(app())
        .patch(`/api/minha-conta/produtos/${productId}`)
        .set("Authorization", auth())
        .send({
          [campo]: Array.from({ length: MAX_FOTOS + 1 }, () => foto),
          revisao: 2,
        });
      expect(result.status).toBe(400);
      expect(result.body.error).toContain(`Máximo de ${MAX_FOTOS} fotos`);
      expect(update).not.toHaveBeenCalled();
    },
  );

  it.each([
    { descricaoBreve: "Descrição breve atualizada" },
    { descricao: "Descrição completa atualizada do produto" },
  ])("Deve permitir editar descrições pelo endpoint do usuário: %j", async (input) => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest
      .spyOn(ProdutoModel, "findOne")
      .mockResolvedValue({ _id: productId, produtorId: producerId } as never);
    update.mockResolvedValue({
      id: productId,
      status: "PENDENTE",
      ativo: false,
      ...input,
    });
    const result = await request(app())
      .patch(`/api/minha-conta/produtos/${productId}`)
      .set("Authorization", auth())
      .send({ ...input, revisao: 2 });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      status: "PENDENTE",
      ativo: false,
      ...input,
    });
    expect(update).toHaveBeenCalledWith(productId, {
      ...input,
      revisao: 2,
      autorId: userId,
    });
  });

  describe("Quando enviar premiações", () => {
    const premiacao = {
      nome: "Prêmio Regional",
      descricao: "Melhor mel da região",
      ano: 2024,
      comprovante: {
        url: "data:application/pdf;base64,AAAA",
        contentType: "application/pdf",
        nomeOriginal: "premio.pdf",
      },
    };

    beforeEach(() => {
      jest
        .spyOn(UsuarioModel, "findById")
        .mockResolvedValue({ id: userId, produtorId: producerId } as never);
      jest
        .spyOn(ProdutoModel, "findOne")
        .mockResolvedValue({ _id: productId, produtorId: producerId } as never);
      update.mockResolvedValue({ id: productId, status: "ALTERADO", ativo: false });
    });

    it.each([[[premiacao]], [[]]])(
      "Deve aceitar premiações e repassar ao serviço: %j",
      async (premiacoes) => {
        const result = await request(app())
          .patch(`/api/minha-conta/produtos/${productId}`)
          .set("Authorization", auth())
          .send({ premiacoes, revisao: 2 });
        expect(result.status).toBe(200);
        expect(update).toHaveBeenCalledWith(productId, {
          premiacoes,
          revisao: 2,
          autorId: userId,
        });
      },
    );

    it.each([
      { premiacao: { nome: "Prêmio", descricao: "Descrição", ano: 2024 } },
      { premiacao: { ...premiacao, extra: true } },
      { premiacao: { ...premiacao, nome: "   " } },
    ])("Deve rejeitar premiação inválida: %j", async ({ premiacao: invalida }) => {
      const result = await request(app())
        .patch(`/api/minha-conta/produtos/${productId}`)
        .set("Authorization", auth())
        .send({ premiacoes: [invalida], revisao: 2 });
      expect(result.status).toBe(400);
      expect(update).not.toHaveBeenCalled();
    });

    it("Deve rejeitar mais de 5 premiações", async () => {
      const result = await request(app())
        .patch(`/api/minha-conta/produtos/${productId}`)
        .set("Authorization", auth())
        .send({ premiacoes: Array.from({ length: 6 }, () => premiacao), revisao: 2 });
      expect(result.status).toBe(400);
      expect(update).not.toHaveBeenCalled();
    });
  });
});

describe("Quando o usuário cadastrar um novo produto", () => {
  const foto = {
    url: "data:image/png;base64,AAAA",
    contentType: "image/png",
    nomeOriginal: "foto.png",
  };
  const produto = {
    nome: "Mel de abelha",
    descricaoBreve: "Mel puro",
    descricao: "Mel puro colhido nos Campos Gerais",
    categoria: "MEL_E_DERIVADOS",
    unidadeMedida: "KG",
    registros: [{ tipo: "SELO ARTE", numero: "SA-123" }],
    fotosAvaliacao: [foto],
    fotosDivulgacao: [foto],
    premiacoes: [],
    valorCentavos: 2500,
  };

  it("Deve criar o produto pendente vinculado ao produtor aprovado da conta", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest
      .spyOn(ProdutorModel, "findById")
      .mockResolvedValue({ _id: producerId, status: "APROVADO", ativo: true } as never);
    create.mockResolvedValue({
      id: productId,
      produtorId: producerId,
      status: "PENDENTE",
    });
    const result = await request(app())
      .post("/api/minha-conta/produtos")
      .set("Authorization", auth())
      .send(produto);
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ id: productId, status: "PENDENTE" });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        nome: produto.nome,
        registros: [{ tipo: "SELO ARTE", numero: "SA-123" }],
        produtorId: producerId,
      }),
    );
  });

  it.each(["PENDENTE", "ALTERADO", "REJEITADO"])(
    "Deve recusar o cadastro quando o produtor está %s",
    async (status) => {
      jest
        .spyOn(UsuarioModel, "findById")
        .mockResolvedValue({ id: userId, produtorId: producerId } as never);
      jest
        .spyOn(ProdutorModel, "findById")
        .mockResolvedValue({ _id: producerId, status, ativo: true } as never);
      const result = await request(app())
        .post("/api/minha-conta/produtos")
        .set("Authorization", auth())
        .send(produto);
      expect(result.status).toBe(403);
      expect(result.body.error).toBe(
        "Apenas produtores aprovados podem cadastrar novos produtos",
      );
      expect(create).not.toHaveBeenCalled();
    },
  );

  it("Deve recusar o cadastro quando o produtor aprovado está inativo", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    jest
      .spyOn(ProdutorModel, "findById")
      .mockResolvedValue({ _id: producerId, status: "APROVADO", ativo: false } as never);
    const result = await request(app())
      .post("/api/minha-conta/produtos")
      .set("Authorization", auth())
      .send(produto);
    expect(result.status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });

  it("Deve exigir autenticação", async () => {
    const result = await request(app())
      .post("/api/minha-conta/produtos")
      .send(produto);
    expect(result.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("Deve recusar o cadastro quando a conta não tem produtor vinculado", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId } as never);
    const result = await request(app())
      .post("/api/minha-conta/produtos")
      .set("Authorization", auth())
      .send(produto);
    expect(result.status).toBe(403);
    expect(result.body.error).toBe(
      "Vincule um produtor à sua conta antes de cadastrar produtos",
    );
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    { ...produto, nome: "   " },
    { ...produto, fotosAvaliacao: [] },
    { ...produto, categoria: "Inexistente" },
    { ...produto, produtorId: userId },
    { ...produto, status: "APROVADO" },
  ])("Deve rejeitar corpo inválido ou com campos não permitidos: %#", async (input) => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    const result = await request(app())
      .post("/api/minha-conta/produtos")
      .set("Authorization", auth())
      .send(input);
    expect(result.status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("Quando o administrador buscar produtores", () => {
  it.each([
    "Fazenda Campos",
    "123.456.789-01",
    "12.345.678/0001-99",
    "+55 (42) 99999-9999",
  ])("Deve listar produtores por nome, WhatsApp ou documento: %s", async (busca) => {
    jest
      .spyOn(UsuarioModel, "find")
      .mockReturnValue({ select: jest.fn().mockResolvedValue([]) } as never);
    const producer = {
      _id: producerId,
      nomeEmpresa: "Fazenda Campos",
      documento: { tipo: "CPF", numero: "12345678901" },
      contato: { telefone: "+5542999999999" },
    };
    const limit = jest.fn().mockResolvedValue([producer]);
    const sort = jest.fn().mockReturnValue({ limit });
    const select = jest.fn().mockReturnValue({ sort });
    const find = jest
      .spyOn(ProdutorModel, "find")
      .mockReturnValue({ select } as never);
    const result = await request(app())
      .get("/api/gestao/produtores")
      .query({ busca })
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ items: [producer], hasNext: false });
    const digits = busca.replace(/\D/g, "");
    const numeric = digits.length > 0;
    const pattern = numeric ? digits.split("").join("\\D*") : busca;
    expect(find).toHaveBeenCalledWith({
      $or: [
        {
          nomeEmpresa: {
            $regex: busca.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            $options: "i",
          },
        },
        { "documento.numero": { $regex: pattern, $options: "i" } },
        ...(numeric ? [{ "contato.telefone": { $regex: pattern } }] : []),
      ],
    });
    if (numeric) {
      expect(new RegExp(pattern).test(busca)).toBe(true);
      expect(new RegExp(pattern).test(digits)).toBe(true);
    }
    expect(select).toHaveBeenCalledWith("nomeEmpresa documento contato.telefone");
  });

  it("Deve paginar resultados homônimos para permitir escolher o produtor correto", async () => {
    jest
      .spyOn(UsuarioModel, "find")
      .mockReturnValue({ select: jest.fn().mockResolvedValue([]) } as never);
    const limit = jest.fn().mockResolvedValue([
      { _id: producerId, nomeEmpresa: "Fazenda" },
      { _id: userId, nomeEmpresa: "Fazenda" },
    ]);
    const sort = jest.fn().mockReturnValue({ limit });
    const find = jest
      .spyOn(ProdutorModel, "find")
      .mockReturnValue({ select: jest.fn().mockReturnValue({ sort }) } as never);
    const result = await request(app())
      .get("/api/gestao/produtores")
      .query({ busca: "Fazenda", pageSize: 1, lastItemId: productId })
      .set("Authorization", auth("admin"));
    expect(result.body).toMatchObject({
      items: [{ _id: producerId }],
      nextLastItemId: producerId,
      hasNext: true,
    });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ _id: { $lt: productId } }),
    );
    expect(sort).toHaveBeenCalledWith({ _id: -1 });
    expect(limit).toHaveBeenCalledWith(2);
  });

  it("Deve retornar lista vazia quando não há produtores correspondentes", async () => {
    jest.spyOn(ProdutorModel, "find").mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest
          .fn()
          .mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
      }),
    } as never);
    const result = await request(app())
      .get("/api/gestao/produtores")
      .query({ busca: "Inexistente" })
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      items: [],
      hasNext: false,
      nextLastItemId: null,
    });
  });

  it("Deve rejeitar busca com mais de 100 caracteres", async () => {
    const find = jest.spyOn(ProdutorModel, "find");
    const result = await request(app())
      .get("/api/gestao/produtores")
      .query({ busca: "a".repeat(101) })
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(400);
    expect(find).not.toHaveBeenCalled();
  });

  it("Deve mostrar todas as contas vinculadas a cada produtor somente na busca administrativa", async () => {
    const producers = [
      { _id: producerId, nomeEmpresa: "Fazenda" },
      { _id: productId, nomeEmpresa: "Sem vínculo" },
    ];
    jest.spyOn(ProdutorModel, "find").mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest
          .fn()
          .mockReturnValue({ limit: jest.fn().mockResolvedValue(producers) }),
      }),
    } as never);
    const select = jest.fn().mockResolvedValue([
      {
        _id: userId,
        nome: "Maria",
        email: "maria@example.com",
        produtorId: producerId,
        senhaHash: "nao-expor",
      },
      {
        _id: productId,
        nome: "João",
        email: "joao@example.com",
        produtorId: producerId,
      },
    ]);
    const accounts = jest
      .spyOn(UsuarioModel, "find")
      .mockReturnValue({ select } as never);
    const result = await request(app())
      .get("/api/gestao/produtores")
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(result.body.items[0].contasVinculadas).toEqual([
      { id: userId, nome: "Maria", email: "maria@example.com" },
      { id: productId, nome: "João", email: "joao@example.com" },
    ]);
    expect(result.body.items[1].contasVinculadas).toEqual([]);
    expect(accounts).toHaveBeenCalledWith({
      produtorId: { $in: [producerId, productId] },
    });
    expect(select).toHaveBeenCalledWith("nome email produtorId");
  });
});

describe("Quando o administrador listar contas", () => {
  it("Deve aplicar o cursor na paginação de contas sem expor senhas", async () => {
    const limit = jest
      .fn()
      .mockResolvedValue([{ _id: userId }, { _id: producerId }]);
    const sort = jest.fn().mockReturnValue({ limit });
    const select = jest.fn().mockReturnValue({ sort });
    const find = jest
      .spyOn(UsuarioModel, "find")
      .mockReturnValue({ select } as never);
    const result = await request(app())
      .get("/api/gestao/usuarios")
      .query({ pageSize: 1, lastItemId: productId })
      .set("Authorization", auth("admin"));
    expect(result.body).toMatchObject({
      items: [{ _id: userId }],
      hasNext: true,
      nextLastItemId: userId,
    });
    expect(find).toHaveBeenCalledWith({ _id: { $lt: productId } });
    expect(select).toHaveBeenCalledWith(
      "nome email produtorId historicoVinculos",
    );
  });

  it.each([{ pageSize: 21 }, { lastItemId: "invalido" }])(
    "Deve validar a paginação: %j",
    async (query) => {
      const result = await request(app())
        .get("/api/gestao/usuarios")
        .query(query)
        .set("Authorization", auth("admin"));
      expect(result.status).toBe(400);
    },
  );

  it("Deve mostrar os dados do produtor vinculado na listagem administrativa de contas", async () => {
    const account = {
      _id: userId,
      nome: "Maria",
      email: "maria@example.com",
      produtorId: producerId,
      senhaHash: "nao-expor",
    };
    const producer = {
      _id: producerId,
      nomeEmpresa: "Fazenda Campos",
      documento: { tipo: "CPF", numero: "12345678901" },
      contato: { telefone: "42999999999" },
    };
    jest.spyOn(UsuarioModel, "find").mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest
          .fn()
          .mockReturnValue({ limit: jest.fn().mockResolvedValue([account]) }),
      }),
    } as never);
    const producerSelect = jest.fn().mockResolvedValue([producer]);
    const producerFind = jest
      .spyOn(ProdutorModel, "find")
      .mockReturnValue({ select: producerSelect } as never);
    const result = await request(app())
      .get("/api/gestao/usuarios")
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(result.body.items[0]).toMatchObject({
      nome: "Maria",
      email: "maria@example.com",
      produtorVinculado: producer,
    });
    expect(result.body.items[0]).not.toHaveProperty("senhaHash");
    expect(producerFind).toHaveBeenCalledWith({ _id: { $in: [producerId] } });
    expect(producerSelect).toHaveBeenCalledWith(
      "nomeEmpresa documento contato.telefone",
    );
  });
});

describe("Quando o administrador alterar o vínculo de uma conta", () => {
  it("Deve registrar a associação administrativa e o vínculo anterior", async () => {
    jest
      .spyOn(ProdutorModel, "exists")
      .mockResolvedValue({ _id: producerId } as never);
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ _id: userId } as never);
    const outraConta = jest
      .spyOn(UsuarioModel, "exists")
      .mockResolvedValue(null as never);
    const select = jest
      .fn()
      .mockResolvedValue({ _id: userId, produtorId: producerId });
    const write = jest
      .spyOn(UsuarioModel, "findOneAndUpdate")
      .mockReturnValue({ select } as never);
    const result = await request(app())
      .put(`/api/gestao/usuarios/${userId}/vinculo`)
      .set("Authorization", auth("admin"))
      .send({ produtorId: producerId });
    expect(result.status).toBe(200);
    expect(outraConta).toHaveBeenCalledWith({
      produtorId: producerId,
      _id: { $ne: userId },
    });
    expect(write).toHaveBeenCalledWith(
      { _id: userId, produtorId: null },
      expect.objectContaining({
        $set: { produtorId: producerId },
        $push: {
          historicoVinculos: expect.objectContaining({
            administradorId: userId,
            novo: producerId,
          }),
        },
      }),
      { new: true },
    );
  });

  it("Deve recusar vincular um produtor que já pertence a outra conta", async () => {
    jest
      .spyOn(ProdutorModel, "exists")
      .mockResolvedValue({ _id: producerId } as never);
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ _id: userId } as never);
    jest
      .spyOn(UsuarioModel, "exists")
      .mockResolvedValue({ _id: "507f1f77bcf86cd7994390ff" } as never);
    const write = jest.spyOn(UsuarioModel, "findOneAndUpdate");
    const result = await request(app())
      .put(`/api/gestao/usuarios/${userId}/vinculo`)
      .set("Authorization", auth("admin"))
      .send({ produtorId: producerId });
    expect(result.status).toBe(409);
    expect(result.body.error).toContain("já está vinculado a outra conta");
    expect(write).not.toHaveBeenCalled();
  });

  it("Deve responder conflito claro quando outra conta vincula o produtor ao mesmo tempo", async () => {
    jest
      .spyOn(ProdutorModel, "exists")
      .mockResolvedValue({ _id: producerId } as never);
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ _id: userId } as never);
    jest.spyOn(UsuarioModel, "exists").mockResolvedValue(null as never);
    const select = jest
      .fn()
      .mockRejectedValue(
        Object.assign(new Error("E11000 duplicate key"), { code: 11000 }),
      );
    jest
      .spyOn(UsuarioModel, "findOneAndUpdate")
      .mockReturnValue({ select } as never);
    const result = await request(app())
      .put(`/api/gestao/usuarios/${userId}/vinculo`)
      .set("Authorization", auth("admin"))
      .send({ produtorId: producerId });
    expect(result.status).toBe(409);
    expect(result.body.error).toContain("já está vinculado a outra conta");
  });

  it("Deve remover o vínculo com auditoria e refletir na próxima requisição do mesmo token", async () => {
    const lookup = jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValueOnce({ id: userId, produtorId: producerId } as never)
      .mockResolvedValueOnce({ id: userId } as never);
    const select = jest.fn().mockResolvedValue({ _id: userId });
    const write = jest
      .spyOn(UsuarioModel, "findOneAndUpdate")
      .mockReturnValue({ select } as never);
    const token = auth("admin");
    const removed = await request(app())
      .put(`/api/gestao/usuarios/${userId}/vinculo`)
      .set("Authorization", token)
      .send({ produtorId: null });
    expect(removed.status).toBe(200);
    expect(write).toHaveBeenCalledWith(
      { _id: userId, produtorId: producerId },
      expect.objectContaining({
        $unset: { produtorId: "" },
        $push: {
          historicoVinculos: expect.objectContaining({
            anterior: producerId,
            administradorId: userId,
          }),
        },
      }),
      { new: true },
    );
    const products = await request(app())
      .get("/api/minha-conta/produtos")
      .set("Authorization", token);
    expect(products.body.vinculado).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});

describe("Quando o administrador consultar a fila de aprovação de produtos", () => {
  it("Deve incluir pendentes inativos na fila e informar o total do servidor", async () => {
    const product = {
      _id: productId,
      produtorId: producerId,
      nome: "Mel",
      descricao: "Descrição",
      fotosAvaliacao: [],
      fotosDivulgacao: [],
      registros: [],
      premiacoes: [],
      ativo: false,
      status: "PENDENTE",
      origemPendencia: "ALTERACAO",
    };
    const limit = jest.fn().mockResolvedValue([product]);
    const sort = jest.fn().mockReturnValue({ limit });
    const find = jest
      .spyOn(ProdutoModel, "find")
      .mockReturnValue({ sort } as never);
    jest.spyOn(ProdutoModel, "countDocuments").mockResolvedValue(23);
    jest
      .spyOn(ProdutorModel, "find")
      .mockReturnValue({ select: jest.fn().mockResolvedValue([]) } as never);
    const result = await request(app())
      .get("/api/gestao/aprovacoes")
      .set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(find).toHaveBeenCalledWith({ status: { $in: ["PENDENTE", "ALTERADO"] } });
    expect(result.body).toMatchObject({
      total: 23,
      items: [{ id: productId, ativo: false, origemPendencia: "ALTERACAO" }],
    });
  });

  it.each([
    ["PENDENTE", { status: "PENDENTE", origemPendencia: { $ne: "ALTERACAO" } }],
    ["ALTERADO", { $or: [{ status: "ALTERADO" }, { status: "PENDENTE", origemPendencia: "ALTERACAO" }] }],
  ])("Deve separar a fila de produtos por status %s antes de paginar", async (status, filter) => {
    const find = jest.spyOn(ProdutoModel, "find").mockReturnValue({ sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }) } as never);
    const count = jest.spyOn(ProdutoModel, "countDocuments").mockResolvedValue(0);
    jest.spyOn(ProdutorModel, "find").mockReturnValue({ select: jest.fn().mockResolvedValue([]) } as never);
    const result = await request(app()).get("/api/gestao/aprovacoes")
      .query({ status }).set("Authorization", auth("admin"));
    expect(result.status).toBe(200);
    expect(find).toHaveBeenCalledWith(filter);
    expect(count).toHaveBeenCalledWith(filter);
  });
});

describe("Quando a conta consultar ou verificar um pré-cadastro", () => {
  const documento = { tipo: "CPF", numero: "12345678901" };
  const producer = {
    _id: producerId,
    nomeEmpresa: "Fazenda",
    documento,
    contato: { telefone: "+5542999999999", email: "joao.silva@gmail.com" },
    historia: "História",
    endereco: { cidade: "Ponta Grossa" },
    updatedAt: new Date("2026-01-01"),
  };

  it("Deve exigir autenticação para consultar e verificar", async () => {
    const consulta = await request(app())
      .post("/api/minha-conta/pre-cadastro/consultar")
      .send(documento);
    const verificacao = await request(app())
      .post("/api/minha-conta/pre-cadastro/verificar")
      .send({ verificacaoId: "desafio-1", codigo: "123456" });
    expect(consulta.status).toBe(401);
    expect(verificacao.status).toBe(401);
  });

  it("Deve recusar consulta e verificação de conta que já tem vínculo", async () => {
    const lookup = jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId, produtorId: producerId } as never);
    const consulta = await request(app())
      .post("/api/minha-conta/pre-cadastro/consultar")
      .set("Authorization", auth())
      .send(documento);
    const verificacao = await request(app())
      .post("/api/minha-conta/pre-cadastro/verificar")
      .set("Authorization", auth())
      .send({ verificacaoId: "desafio-1", codigo: "123456" });
    expect(consulta.status).toBe(409);
    expect(verificacao.status).toBe(409);
    expect(lookup).toHaveBeenCalledWith(userId);
  });

  it("Deve emitir a confirmação presa à conta autenticada", async () => {
    jest
      .spyOn(UsuarioModel, "findById")
      .mockResolvedValue({ id: userId } as never);
    jest.spyOn(UsuarioModel, "exists").mockResolvedValue(null as never);
    jest
      .spyOn(ProdutorModel, "find")
      .mockReturnValue({
        limit: jest.fn().mockResolvedValue([producer]),
      } as never);
    jest.spyOn(ProdutorModel, "findById").mockResolvedValue(producer as never);
    const emailSender = new FakeEmailSender();
    const server = app({
      emailSender,
      codigosVerificacao: new InMemoryCodigoVerificacaoRepository(),
    });

    const consulta = await request(server)
      .post("/api/minha-conta/pre-cadastro/consultar")
      .set("Authorization", auth())
      .send(documento);
    expect(consulta.status).toBe(200);
    const codigo = emailSender.enviados[0]?.text.match(/\d{6}/)?.[0];
    const verificacao = await request(server)
      .post("/api/minha-conta/pre-cadastro/verificar")
      .set("Authorization", auth())
      .send({ verificacaoId: consulta.body.verificacaoId, codigo });

    expect(verificacao.status).toBe(200);
    expect(jwt.decode(verificacao.body.confirmacaoToken)).toMatchObject({
      sub: userId,
      aud: "vinculo-pre-cadastro",
    });
  });
});
