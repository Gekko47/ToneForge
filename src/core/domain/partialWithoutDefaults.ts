import { z } from "zod";

type Bare<Field> =
  Field extends z.ZodDefault<infer Inner>
    ? Inner
    : Field extends z.ZodPrefault<infer Inner>
      ? Inner
      : Field;

type PartialShape<Shape> = { [Key in keyof Shape]: z.ZodOptional<Bare<Shape[Key]> & z.ZodType> };

/**
 * Every field optional, and an absent field stays absent.
 *
 * Zod 4's `.partial()` keeps each field's default, so an override or a model
 * answer that left a field out would be read as having chosen the default.
 */
export function partialWithoutDefaults<Shape extends z.ZodRawShape>(
  schema: z.ZodObject<Shape>,
): z.ZodObject<PartialShape<Shape>> {
  const entries = Object.entries(schema.shape as unknown as Record<string, z.ZodType>).map(
    ([key, field]) => {
      const bare =
        field instanceof z.ZodDefault || field instanceof z.ZodPrefault
          ? (field.unwrap() as z.ZodType)
          : field;
      return [key, bare.optional()] as const;
    },
  );
  return z.object(Object.fromEntries(entries)) as unknown as z.ZodObject<PartialShape<Shape>>;
}
