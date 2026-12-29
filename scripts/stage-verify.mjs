/**
 * Run the canonical repository verification graph for stage verification.
 * Stage names as arguments run only those stages, which is how CI shares them between jobs.
 */
import { runVerificationGraph, selectStages } from "./verification-graph.mjs";

try {
  runVerificationGraph(selectStages(process.argv.slice(2)));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
