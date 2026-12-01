import type {
  AcompanhamentoGateway,
  CicloAvaliacaoRepository,
  CodigoPersonal,
} from "../../domain/contracts";
import type { UsuarioAutenticado } from "../../domain/value-objects/sessao";
import { falha, falhaDoErro, sucesso, type Resultado } from "./resultado";

type Entrada = { usuario: UsuarioAutenticado; cicloId: string };

/** O aluno gera (ou cancela) o código com que o personal entra sem conta. */
export class CodigoPersonalUseCase {
  constructor(
    private readonly ciclos: CicloAvaliacaoRepository,
    private readonly gateway: AcompanhamentoGateway,
  ) {}

  /** Código novo; os anteriores deixam de valer. */
  emitir(input: Entrada): Promise<Resultado<CodigoPersonal>> {
    return this.comAcompanhamento(input, (id) => this.gateway.emitirCodigo(id));
  }

  revogar(input: Entrada): Promise<Resultado<void>> {
    return this.comAcompanhamento(input, (id) => this.gateway.revogarCodigo(id));
  }

  private async comAcompanhamento<T>(
    { usuario, cicloId }: Entrada,
    acao: (acompanhamentoId: string) => Promise<T>,
  ): Promise<Resultado<T>> {
    const ciclo = await this.ciclos.porId(cicloId);
    if (!ciclo) return falha("nao-encontrado", "Ciclo não encontrado.");
    if (usuario.papel !== "aluno" || ciclo.alunoId !== usuario.id) {
      return falha("sem-permissao", "Só o aluno do ciclo gera o código do personal.");
    }
    try {
      return sucesso(await acao(ciclo.acompanhamentoId));
    } catch (erro) {
      return falhaDoErro(erro);
    }
  }
}
