import { z } from "zod";
export const sourceInfoSchema = z.object({
  format: z.literal("ifc"),
  expressId: z.number().int().nonnegative(),
  type: z.string().max(100),
});
export const commercialSchema = z.object({
  sku: z.string().max(120).optional(),
  manufacturer: z.string().max(160).optional(),
  unitPrice: z.number().finite().min(0).max(1e8).optional(),
  url: z
    .string()
    .max(1500)
    .refine((s) => !s || /^https?:\/\//i.test(s), "Usa un enlace http o https")
    .optional(),
  include: z.boolean().optional(),
});
export const budgetSchema = z.object({
  currency: z.enum(["EUR", "USD", "GBP"]),
  tax: z.number().min(0).max(100),
  floorRate: z.number().min(0).max(1e6),
  wallRate: z.number().min(0).max(1e6),
  reference: z.string().max(120),
  notes: z.string().max(2000),
});
export const defaultBudget: z.infer<typeof budgetSchema> = {
  currency: "EUR",
  tax: 0,
  floorRate: 0,
  wallRate: 0,
  reference: "",
  notes: "",
};
