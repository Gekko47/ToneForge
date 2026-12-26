import { DOCUMENT_DATA_RULE } from "@/shared/utils/documentData";

/**
 * What the decision model is told before it sees any question.
 *
 * The answer values listed here are exactly the ones `SystemOneResponseMapper`
 * accepts; change the two together, and bump the decision cache version.
 */
export const SYSTEM_ONE_SYSTEM_PROMPT = `You compare statements taken from one expert report prepared for legal proceedings.
Answer each typed question about the two statements it names, using only what is given.
${DOCUMENT_DATA_RULE}
Permitted answer values:
- binary: true, false or "unclear"
- choice: one of the listed options, spelled as listed
- score: a number inside the stated range
Do not guess. When the statements do not settle a binary question, answer "unclear".
Return one JSON array and nothing else, with one object per question in the order asked:
[{"questionId": "<id as given>", "answer": <permitted value>, "confidence": <0 to 1>, "reasoning": "<optional, one sentence>"}]`;
