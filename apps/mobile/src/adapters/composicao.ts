import {
  AbrirCicloUseCase,
  AcessarViaTokenUseCase,
  AprovarRelatorioUseCase,
  AtualizarNomeUseCase,
  AssinarRelatorioUseCase,
  AutenticarUsuarioUseCase,
  AvaliarDesempenhoUseCase,
  ChangePasswordUseCase,
  CodigoPersonalUseCase,
  ConsultarRelatorioUseCase,
  DevolverRelatorioUseCase,
  EncerrarSessaoUseCase,
  GerarPdfUseCase,
  ListarRelatoriosUseCase,
  RealizarAutoAvaliacaoUseCase,
  RecoverPasswordUseCase,
  RegistrarAtividadesUseCase,
  RestaurarSessaoUseCase,
  SignUpUseCase,
  SincronizarFilaUseCase,
  type AcompanhamentoGateway,
  type AcompanhamentoRepository,
  type AuthGateway,
  type CicloAvaliacaoRepository,
  type Clock,
  type ConnectivityStatus,
  type IdGenerator,
  type PdfGateway,
  type SessionStorage,
  type SincronizacaoGateway,
  type TokenPersonalRepository,
} from "@px/core";
import { criarDadosDemo } from "./memoria/dados-demo";
import {
  AuthGatewayStub,
  PdfGatewaySimulado,
  SincronizacaoGatewaySimulado,
  conectividadeSimulada,
} from "./memoria/gateways-simulados";
import {
  AcompanhamentoGatewayMemoria,
  AcompanhamentoRepositoryMemoria,
  CicloAvaliacaoRepositoryMemoria,
  TokenPersonalRepositoryMemoria,
} from "./memoria/repositorios";

/*
 * Composition root: o ÚNICO lugar que conhece as classes concretas. Monta
 * cada use case com suas dependências e entrega tudo pronto pros Providers.
 * Sem `relatorios`, o relatório do ciclo vive em Map com dados de demonstração
 * (modo mock e testes).
 */

export type ServicosAuth = {
  autenticar: Pick<AutenticarUsuarioUseCase, "execute">;
  restaurar: Pick<RestaurarSessaoUseCase, "execute">;
  encerrar: Pick<EncerrarSessaoUseCase, "execute">;
  acessarViaToken: Pick<AcessarViaTokenUseCase, "execute">;
  cadastrar: Pick<SignUpUseCase, "execute">;
  trocarSenha: Pick<ChangePasswordUseCase, "execute">;
  recuperarSenha: Pick<RecoverPasswordUseCase, "request" | "verify" | "setPassword" | "cancel">;
  atualizarNome: Pick<AtualizarNomeUseCase, "execute">;
};

export type CasosDeUso = {
  abrirCiclo: Pick<AbrirCicloUseCase, "execute">;
  codigoPersonal: Pick<CodigoPersonalUseCase, "emitir" | "revogar">;
  registrarAtividades: Pick<RegistrarAtividadesUseCase, "execute">;
  avaliarDesempenho: Pick<AvaliarDesempenhoUseCase, "execute">;
  realizarAutoAvaliacao: Pick<RealizarAutoAvaliacaoUseCase, "execute">;
  assinarRelatorio: Pick<AssinarRelatorioUseCase, "execute">;
  aprovarRelatorio: Pick<AprovarRelatorioUseCase, "execute">;
  devolverRelatorio: Pick<DevolverRelatorioUseCase, "execute">;
  gerarPdf: Pick<GerarPdfUseCase, "execute">;
  sincronizarFila: Pick<SincronizarFilaUseCase, "execute">;
  listarRelatorios: Pick<ListarRelatoriosUseCase, "execute">;
  consultarRelatorio: Pick<ConsultarRelatorioUseCase, "execute">;
};

/** Infraestrutura do relatório do ciclo. */
export type DependenciasRelatorios = {
  ciclos: CicloAvaliacaoRepository;
  acompanhamentos: AcompanhamentoRepository;
  gateway: AcompanhamentoGateway;
  tokens: TokenPersonalRepository;
  sincronizacao: SincronizacaoGateway;
  conectividade: ConnectivityStatus;
  pdf: PdfGateway;
};

function relatoriosEmMemoria(clock: Clock, ids: IdGenerator, latenciaMs?: number): DependenciasRelatorios {
  const demo = criarDadosDemo(clock.now());
  const ciclos = new CicloAvaliacaoRepositoryMemoria(demo.ciclos);
  const acompanhamentos = new AcompanhamentoRepositoryMemoria(demo.acompanhamentos);
  const tokens = new TokenPersonalRepositoryMemoria(demo.tokens);
  return {
    ciclos,
    acompanhamentos,
    tokens,
    gateway: new AcompanhamentoGatewayMemoria(ciclos, acompanhamentos, tokens, ids, clock),
    sincronizacao: new SincronizacaoGatewaySimulado(latenciaMs),
    conectividade: conectividadeSimulada,
    pdf: new PdfGatewaySimulado(latenciaMs),
  };
}

export function criarComposicao(deps: {
  clock: Clock;
  ids: IdGenerator;
  sessoes: SessionStorage;
  /** Stub nesta fase; o SupabaseAuthGateway entra quando o backend entrar. */
  auth?: AuthGateway;
  /** Relatórios de verdade (modo real); sem isto, em memória. */
  relatorios?: DependenciasRelatorios;
  /** Atraso dos gateways simulados (0 nos testes). */
  latenciaMs?: number;
}): { auth: ServicosAuth; casos: CasosDeUso } {
  const { ciclos, acompanhamentos, gateway, tokens, sincronizacao, conectividade, pdf } =
    deps.relatorios ?? relatoriosEmMemoria(deps.clock, deps.ids, deps.latenciaMs);
  const lat = deps.latenciaMs;
  const auth = deps.auth ?? new AuthGatewayStub(lat);

  return {
    auth: {
      autenticar: new AutenticarUsuarioUseCase(auth, deps.sessoes),
      restaurar: new RestaurarSessaoUseCase(deps.sessoes, deps.clock, auth),
      encerrar: new EncerrarSessaoUseCase(auth, deps.sessoes),
      acessarViaToken: new AcessarViaTokenUseCase(tokens, acompanhamentos, deps.sessoes, deps.clock),
      cadastrar: new SignUpUseCase(auth),
      trocarSenha: new ChangePasswordUseCase(auth),
      recuperarSenha: new RecoverPasswordUseCase(auth),
      atualizarNome: new AtualizarNomeUseCase(auth, deps.sessoes),
    },
    casos: {
      abrirCiclo: new AbrirCicloUseCase(gateway, deps.ids),
      codigoPersonal: new CodigoPersonalUseCase(ciclos, gateway),
      registrarAtividades: new RegistrarAtividadesUseCase(ciclos, deps.ids),
      avaliarDesempenho: new AvaliarDesempenhoUseCase(ciclos, deps.clock),
      realizarAutoAvaliacao: new RealizarAutoAvaliacaoUseCase(ciclos, deps.clock),
      assinarRelatorio: new AssinarRelatorioUseCase(ciclos, deps.clock),
      aprovarRelatorio: new AprovarRelatorioUseCase(ciclos, deps.clock),
      devolverRelatorio: new DevolverRelatorioUseCase(ciclos, deps.clock),
      gerarPdf: new GerarPdfUseCase(ciclos, acompanhamentos, pdf),
      sincronizarFila: new SincronizarFilaUseCase(
        ciclos,
        sincronizacao,
        conectividade,
      ),
      listarRelatorios: new ListarRelatoriosUseCase(ciclos),
      consultarRelatorio: new ConsultarRelatorioUseCase(ciclos),
    },
  };
}
