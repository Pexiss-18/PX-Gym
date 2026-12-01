import { and, eq, notInArray } from "drizzle-orm";
import type { CicloJson } from "@px/core";
import type { CiclosLocais } from "@/adapters/relatorios/CicloRepositorySincronizado";
import type { Db } from "./index";
import { ciclosLocais } from "./schema";

/** Relatórios do ciclo no SQLite, separados por conta. */
export class DrizzleCiclosLocais implements CiclosLocais {
  constructor(private readonly db: Db) {}

  async listar(dono: string): Promise<CicloJson[]> {
    const rows = await this.db.select().from(ciclosLocais).where(eq(ciclosLocais.dono, dono));
    return rows.map((r) => JSON.parse(r.payload) as CicloJson);
  }

  async obter(dono: string, id: string): Promise<CicloJson | null> {
    const [row] = await this.db
      .select()
      .from(ciclosLocais)
      .where(and(eq(ciclosLocais.dono, dono), eq(ciclosLocais.id, id)));
    return row ? (JSON.parse(row.payload) as CicloJson) : null;
  }

  async gravar(dono: string, ciclo: CicloJson): Promise<void> {
    const payload = JSON.stringify(ciclo);
    await this.db
      .insert(ciclosLocais)
      .values({ dono, id: ciclo.id, payload })
      .onConflictDoUpdate({ target: [ciclosLocais.dono, ciclosLocais.id], set: { payload } });
  }

  async manterSo(dono: string, ids: string[]): Promise<void> {
    await this.db
      .delete(ciclosLocais)
      .where(
        ids.length > 0
          ? and(eq(ciclosLocais.dono, dono), notInArray(ciclosLocais.id, ids))
          : eq(ciclosLocais.dono, dono),
      );
  }
}
