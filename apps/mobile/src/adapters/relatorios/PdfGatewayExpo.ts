import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { PdfGateway, RelatorioParaPdf } from "@px/core";
import { relatorioHtml } from "./relatorio-html";

/** Gera o PDF no aparelho e abre o menu do sistema (salvar, enviar, imprimir). */
export class PdfGatewayExpo implements PdfGateway {
  async gerar(relatorio: RelatorioParaPdf): Promise<string> {
    const { uri } = await Print.printToFileAsync({ html: relatorioHtml(relatorio) });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: relatorio.titulo,
      });
    }
    return uri;
  }
}
