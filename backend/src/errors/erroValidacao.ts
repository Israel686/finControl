import type { ZodError } from "zod";

export function erroValidacao(erro: ZodError, mensagem = "Dados inválidos") {
    return {
        mensagem,
        erros: erro.issues.map(issue => ({
            campo: issue.path.join(".") || "body",
            mensagem: issue.message
        }))
    };
}
