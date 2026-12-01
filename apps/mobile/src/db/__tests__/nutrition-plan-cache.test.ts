import type { NutritionPlan } from "@px/core";
import { DrizzleNutritionPlanCache } from "../nutrition-plan-cache";
import { createTestDb } from "./sqlite-test-db";

const MACRO = { grams: 100, rationale: "." };
const DIETA: NutritionPlan = {
  id: "d-1",
  assessmentId: "a-1",
  userId: "u1",
  caloriesTarget: 2200,
  macros: { protein: MACRO, carbs: MACRO, fat: MACRO },
  micros: [],
  dietGuidance: "Coma bem.",
  meals: [],
  model: "gemini",
  createdAt: new Date("2026-11-16T10:00:00Z"),
};

describe("DrizzleNutritionPlanCache (SQLite real)", () => {
  it("guarda, substitui e apaga só a dieta da pessoa", async () => {
    const { db, close } = createTestDb();
    const cache = new DrizzleNutritionPlanCache(db);

    await cache.put(DIETA);
    expect(await cache.latestForUser("u1")).toEqual(DIETA);

    await cache.put({ ...DIETA, id: "d-2" });
    await cache.put({ ...DIETA, userId: "u2" });
    expect((await cache.latestForUser("u1"))?.id).toBe("d-2");

    await cache.clear("u1");
    expect(await cache.latestForUser("u1")).toBeNull();
    expect((await cache.latestForUser("u2"))?.userId).toBe("u2");
    close();
  });
});
