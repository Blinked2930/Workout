/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as api_ from "../api.js";
import type * as cardio from "../cardio.js";
import type * as cardioSettings from "../cardioSettings.js";
import type * as crons from "../crons.js";
import type * as demo from "../demo.js";
import type * as exercises from "../exercises.js";
import type * as files from "../files.js";
import type * as http from "../http.js";
import type * as lib_fit from "../lib/fit.js";
import type * as lib_heartRateZones from "../lib/heartRateZones.js";
import type * as lib_muscleWeights from "../lib/muscleWeights.js";
import type * as lifts from "../lifts.js";
import type * as migrate from "../migrate.js";
import type * as seed from "../seed.js";
import type * as summary from "../summary.js";
import type * as users from "../users.js";
import type * as wahoo from "../wahoo.js";
import type * as weeklyGoals from "../weeklyGoals.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  api: typeof api_;
  cardio: typeof cardio;
  cardioSettings: typeof cardioSettings;
  crons: typeof crons;
  demo: typeof demo;
  exercises: typeof exercises;
  files: typeof files;
  http: typeof http;
  "lib/fit": typeof lib_fit;
  "lib/heartRateZones": typeof lib_heartRateZones;
  "lib/muscleWeights": typeof lib_muscleWeights;
  lifts: typeof lifts;
  migrate: typeof migrate;
  seed: typeof seed;
  summary: typeof summary;
  users: typeof users;
  wahoo: typeof wahoo;
  weeklyGoals: typeof weeklyGoals;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
