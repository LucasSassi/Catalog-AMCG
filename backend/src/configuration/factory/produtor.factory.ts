import { ProdutorService } from "../../domain/produtor/service/produtor.service";
import { ProdutoRepositoryWrite } from "../../infraestructure/repository/produto/produto.repository.write";
import { ProdutorRepositoryRead } from "../../infraestructure/repository/produtor/produtor.repository.read";
import { ProdutorRepositoryWrite } from "../../infraestructure/repository/produtor/produtor.repository.write";

export function createProdutorService(): ProdutorService {
  return new ProdutorService({
    readRepository: new ProdutorRepositoryRead(),
    writeRepository: new ProdutorRepositoryWrite(),
    produtoWriteRepository: new ProdutoRepositoryWrite(),
  });
}
