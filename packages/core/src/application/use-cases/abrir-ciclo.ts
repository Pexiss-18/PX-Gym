import type { AcompanhamentoGateway, IdGenerator, NovoCiclo } from "../../domain/contracts";
import { CicloAvaliacao, MAX_HORAS_POR_TREINO } from "../../domain/entities/ciclo-avaliacao";
import type { UsuarioAutenticado } from "../../domain/value-objects/sessao";
import { falha, falhaDoErro, sucesso, type Resultado } from "./resultado";

const DIA_MS = 24 * 60 * 60 * 1000;

/** O aluno abre um ciclo de treino com o personal dele. */
export class AbrirCicloUseCase {
  constructor(
    private readonly gateway: AcompanhamentoGateway,
    private readonly ids: IdGenerator,
  ) {}

  async execute(input: {
    usuario: UsuarioAutenticado;
    titulo: string;
    personalNome: string;
    academia: string;
    inicio: string;
    fim: string;
    horasMinimas: number;
  }): Promise<Resultado<{ cicloId: string }>> {
    const { usuario } = input;
    if (usuario.papel !== "aluno") return falha("sem-permissao", "Só o aluno abre um ciclo.");
    const personalNome = input.personalNome.trim();
    const academia = input.academia.trim();
    if (personalNome.length < 2) return falha("dados-invalidos", "Diga o nome do personal.");
    if (academia.length < 2) return falha("dados-invalidos", "Diga a academia.");
    if (!Number.isFinite(input.horasMinimas) || input.horasMinimas <= 0) {
      return falha("dados-invalidos", "Diga as horas mínimas do ciclo (ex.: 12).");
    }

    const novo: NovoCiclo = {
      titulo: input.titulo.trim(),
      personalNome,
      academia,
      inicio: input.inicio,
      fim: input.fim,
      horasMinimas: input.horasMinimas,
      horasPeriodo: tetoDoPeriodo(input.inicio, input.fim),
    };
    try {
      // As regras são do agregado; o id aqui só serve pra essa conferência.
      CicloAvaliacao.abrir({
        ...novo,
        id: this.ids.next(),
        acompanhamentoId: "novo",
        alunoId: usuario.id,
        personalId: "novo",
      });
      const cicloId = await this.gateway.abrirCiclo({ id: usuario.id, nome: usuario.nome }, novo);
      return sucesso({ cicloId });
    } catch (erro) {
      return falhaDoErro(erro);
    }
  }
}

/** O máximo de horas que cabe no ciclo: um treino no limite por dia. */
function tetoDoPeriodo(inicio: string, fim: string): number {
  const dias = Math.round((Date.parse(fim) - Date.parse(inicio)) / DIA_MS) + 1;
  return Number.isFinite(dias) ? Math.max(0, dias) * MAX_HORAS_POR_TREINO : 0;
}
