import { z } from "zod";

export const cadastroUsuarioSchema = z.object({
    nome: z.string("Informe o nome").trim().min(1, "Informe o nome")
        .refine(nome => Array.from(nome).length <= 100, "O nome deve ter até 100 caracteres")
        .regex(/^[^\u0000\p{Surrogate}]*$/u, "O nome contém um caractere inválido"),
    email: z.string("Informe o e-mail").trim().toLowerCase()
        .max(254, "O e-mail deve ter até 254 caracteres")
        .pipe(z.email("Informe um e-mail válido")),
    senha: z.string("Informe a senha")
        .refine(senha => {
            const tamanho = Array.from(senha).length;
            return tamanho >= 15 && tamanho <= 128;
        }, "A senha deve ter de 15 a 128 caracteres")
        .regex(/\S/u, "A senha deve conter algum caractere além de espaços")
        .regex(/^[^\p{Surrogate}]*$/u, "A senha contém um caractere inválido")
}, "Informe os dados do usuário");

export type DadosCadastro = z.infer<typeof cadastroUsuarioSchema>;

export const loginSchema = z.object({
    email: cadastroUsuarioSchema.shape.email,
    senha: z.string("Informe a senha").min(1, "Informe a senha")
        .refine(senha => Array.from(senha).length <= 128, "A senha deve ter até 128 caracteres")
        .regex(/^[^\p{Surrogate}]*$/u, "A senha contém um caractere inválido")
}, "Informe o e-mail e a senha");

export type DadosLogin = z.infer<typeof loginSchema>;

export const identidadeSchema = z.object({
    sub: z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.int32().positive())
});
