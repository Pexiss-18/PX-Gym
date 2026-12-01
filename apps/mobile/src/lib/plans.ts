import {
  GenerateDietPlanUseCase,
  GenerateWorkoutPlanUseCase,
  LoadActiveNutritionPlanUseCase,
  LoadActiveWorkoutPlanUseCase,
  ResumeQueuedPlansUseCase,
  SaveTrainingProfileUseCase,
} from "@px/core";
import {
  SupabasePlanGenerationGateway,
  SupabasePlanGenerationLog,
  SupabaseTrainingProfileRepository,
  SupabaseWorkoutPlanRepository,
} from "@px/db";
import { db } from "@/db";
import { DrizzleNutritionPlanCache } from "@/db/nutrition-plan-cache";
import { DrizzleWorkoutPlanCache } from "@/db/workout-plan-cache";
import { assessmentRepository, nutritionPlanRepository } from "./remote";
import { supabase } from "./supabase";
import { netInfoConnectivity, systemClock } from "./system";

/*
 * Composition root do treino gerado por IA: perfil e treino ativo no
 * Supabase, geração pela Edge Function generate-plan e a cópia do treino e da
 * dieta no SQLite pra abrir sem internet.
 */

export const trainingProfileRepository = new SupabaseTrainingProfileRepository(supabase);

export const saveTrainingProfileUseCase = new SaveTrainingProfileUseCase(
  trainingProfileRepository,
  systemClock,
);

const workoutPlanCache = new DrizzleWorkoutPlanCache(db);
const nutritionPlanCache = new DrizzleNutritionPlanCache(db);
const planGenerationGateway = new SupabasePlanGenerationGateway(supabase);

export const generateWorkoutPlanUseCase = new GenerateWorkoutPlanUseCase(
  assessmentRepository,
  trainingProfileRepository,
  planGenerationGateway,
  workoutPlanCache,
  netInfoConnectivity,
);

export const loadActiveWorkoutPlanUseCase = new LoadActiveWorkoutPlanUseCase(
  new SupabaseWorkoutPlanRepository(supabase),
  workoutPlanCache,
  netInfoConnectivity,
);

export const generateDietPlanUseCase = new GenerateDietPlanUseCase(
  assessmentRepository,
  trainingProfileRepository,
  planGenerationGateway,
  nutritionPlanCache,
  netInfoConnectivity,
);

export const loadActiveNutritionPlanUseCase = new LoadActiveNutritionPlanUseCase(
  nutritionPlanRepository,
  nutritionPlanCache,
  netInfoConnectivity,
);

export const resumeQueuedPlansUseCase = new ResumeQueuedPlansUseCase(
  new SupabasePlanGenerationLog(supabase),
  planGenerationGateway,
  netInfoConnectivity,
);
