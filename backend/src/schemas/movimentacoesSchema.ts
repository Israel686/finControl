import { z } from "zod";

const idSchema = z.int32("Informe um ID inteiro válido").positive("O ID deve ser positivo");

export const movimentacaoParamsSchema = z.object({
    id: z.string().regex(/^\d+$/, "O ID deve conter apenas dígitos")
        .transform(Number).pipe(idSchema)
});

export const movimentacaoSchema = z.object({
    nome: z.string("Informe o nome da movimentação").trim()
        .min(1, "Informe o nome da movimentação")
        .max(50, "O nome deve ter até 50 caracteres"),
    tipo: z.enum(["receita", "despesa"], "O tipo deve ser receita ou despesa"),
    valor: z.number("O valor deve ser um número")
        .positive("O valor deve ser maior que zero")
        .max(9_999_999_999.99, "O valor excede o limite permitido")
        .multipleOf(0.01, "Use no máximo duas casas decimais"),
    data: z.iso.date("Informe uma data válida no formato AAAA-MM-DD")
        .refine(data => !data.startsWith("0000-"), "O ano deve ser maior que zero"),
    categoria_id: idSchema
}, "Informe os dados da movimentação");

export type DadosMovimentacao = z.infer<typeof movimentacaoSchema>;
