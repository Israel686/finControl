import { z } from "zod";
import { idParamsSchema } from "./idSchema.ts";
import { movimentacaoSchema } from "./movimentacoesSchema.ts";

export const extratoSchema = z.object({
    inicio: movimentacaoSchema.shape.data.optional(),
    fim: movimentacaoSchema.shape.data.optional(),
    categoria_id: idParamsSchema.shape.id.optional(),
    tipo: movimentacaoSchema.shape.tipo.optional()
}).refine(({ inicio, fim }) => !inicio || !fim || inicio <= fim, {
    path: ["fim"], message: "A data final deve ser igual ou posterior à inicial"
});

export type FiltrosExtrato = z.infer<typeof extratoSchema>;
