import { z } from "zod";
import { idParamsSchema } from "./idSchema.ts";
import { movimentacaoSchema } from "./movimentacoesSchema.ts";

const inteiroPositivo = z.string("Informe um inteiro positivo")
    .regex(/^\d+$/, "Use apenas dígitos decimais").transform(Number)
    .pipe(z.int32("Informe um inteiro de 32 bits").positive("O valor deve ser positivo"));

export const extratoSchema = z.object({
    inicio: movimentacaoSchema.shape.data.optional(),
    fim: movimentacaoSchema.shape.data.optional(),
    categoria_id: idParamsSchema.shape.id.optional(),
    tipo: movimentacaoSchema.shape.tipo.optional(),
    pagina: inteiroPositivo.optional(),
    limite: inteiroPositivo.pipe(z.number().max(100, "O limite máximo é 100")).optional()
}).refine(({ inicio, fim }) => !inicio || !fim || inicio <= fim, {
    path: ["fim"], message: "A data final deve ser igual ou posterior à inicial"
});

export type FiltrosExtrato = z.infer<typeof extratoSchema>;
