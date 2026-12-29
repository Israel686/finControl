import { z } from "zod";

const porta = z.string()
    .trim()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(65535));

const textoObrigatorio = z.string().trim().min(1);

export function validarSegredoJwt(valor: string | undefined) {
    if (!valor || !/^[a-f0-9]{64}$/i.test(valor)) {
        throw new Error("JWT_SECRET deve conter 64 caracteres hexadecimais.");
    }
    return Buffer.from(valor, "hex");
}

export const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: porta.default(3333),
    DB_HOST: textoObrigatorio,
    DB_PORT: porta,
    DB_USER: textoObrigatorio,
    // Espaços nas pontas podem fazer parte da senha.
    DB_PASSWORD: z.string().refine(senha => senha.trim().length > 0),
    DB_NAME: textoObrigatorio
});

export function validarEnv(variaveis: NodeJS.ProcessEnv) {
    const resultado = envSchema.safeParse(variaveis);
    if (!resultado.success) {
        const campos = resultado.error.issues.map(erro => erro.path[0]);
        throw new Error(`Variáveis de ambiente ausentes ou inválidas: ${campos.join(", ")}`);
    }

    return resultado.data;
}
