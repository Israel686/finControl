import "dotenv/config";
import { validarEnv, validarSegredoJwt } from "./envSchema.ts";

export const env = validarEnv(process.env);

// Apenas a API assina tokens. A CLI do Prisma e o teste de conexão usam só o banco.
export function carregarSegredoJwt() {
    return validarSegredoJwt(process.env.JWT_SECRET);
}
