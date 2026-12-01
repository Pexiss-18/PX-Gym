import { eq } from "drizzle-orm";
import type { NutritionPlan, NutritionPlanCache } from "@px/core";
import type { Db } from "./index";
import { nutritionPlanCache } from "./schema";

type Payload = Omit<NutritionPlan, "createdAt"> & { createdAt: string };

/** Implementação SQLite do port NutritionPlanCache: a dieta ativa em JSON. */
export class DrizzleNutritionPlanCache implements NutritionPlanCache {
  constructor(private readonly db: Db) {}

  async latestForUser(userId: string): Promise<NutritionPlan | null> {
    const [row] = await this.db
      .select()
      .from(nutritionPlanCache)
      .where(eq(nutritionPlanCache.userId, userId));
    if (!row) return null;
    const payload = JSON.parse(row.payload) as Payload;
    return { ...payload, createdAt: new Date(payload.createdAt) };
  }

  async put(plan: NutritionPlan): Promise<void> {
    const payload = JSON.stringify({ ...plan, createdAt: plan.createdAt.toISOString() });
    await this.db
      .insert(nutritionPlanCache)
      .values({ userId: plan.userId, planId: plan.id, payload, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: nutritionPlanCache.userId,
        set: { planId: plan.id, payload, updatedAt: new Date() },
      });
  }

  async clear(userId: string): Promise<void> {
    await this.db.delete(nutritionPlanCache).where(eq(nutritionPlanCache.userId, userId));
  }
}
