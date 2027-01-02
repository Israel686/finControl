import { z } from "zod";

export const idSchema = z.int32("Informe um ID inteiro válido").positive("O ID deve ser positivo");
export const mensagemId = "O ID deve ser um número inteiro positivo";

export const idParamsSchema = z.object({
    id: z.string().regex(/^\d+$/, "O ID deve conter apenas dígitos")
        .transform(Number).pipe(idSchema)
});
