export interface MeasureOptions {
  set: string;
  model: string;
  secondModel?: string;
  engines: ("substance" | "tone")[];
  runs: number;
  maxRequests?: number;
  out: string;
}

export interface MeasurePlan {
  documents: number;
  characters: number;
  calls: number;
  provider: string;
  refused: string[];
}

export declare function parseArguments(argv: string[]): MeasureOptions;
export declare function describePlan(
  plan: MeasurePlan,
  options: MeasureOptions,
  maxRequests: number,
): string;
