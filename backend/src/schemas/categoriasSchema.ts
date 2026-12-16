import { z } from "zod";

export const categoriaSchema = z.object({
    nome: z.string("Informe o nome da categoria").trim()
        .min(1, "Informe o nome da categoria")
        .max(50, "O nome deve ter até 50 caracteres")
}, "Informe os dados da categoria");

export type DadosCategoria = z.infer<typeof categoriaSchema>;
