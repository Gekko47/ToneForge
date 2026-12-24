/** Expert-report coverage categories (Batch 49 / D16). Internal metadata. */
import { z } from "zod";

export const X_COVERAGE_CATEGORIES = ["X1", "X2", "X3", "X4", "X5", "X6", "X7", "X8"] as const;

export const XCoverageCategorySchema = z.enum(X_COVERAGE_CATEGORIES);

export type XCoverageCategory = z.infer<typeof XCoverageCategorySchema>;
