/** What each arithmetic check found, and how much it could read. */
export interface FigureDifference {
  readonly kind: "date" | "sum" | "table" | "claim";
  /** A value given twice, or a period whose kind of day is not clear. */
  readonly question?: "twice" | "basis";
  readonly start: number;
  readonly end: number;
  /** States the working. Never says which figure is right. */
  readonly message: string;
}

export interface FigureCheck {
  readonly differences: readonly FigureDifference[];
  readonly read: number;
  /** Looked like working, and could not be read one way only. */
  readonly unread: number;
}

export const NOTHING: FigureCheck = { differences: [], read: 0, unread: 0 };
