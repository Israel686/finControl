import "dotenv/config";
import { defineConfig } from "prisma/config";
import { validarEnv } from "./backend/src/config/envSchema.ts";

function urlPostgres() {
    const env = validarEnv(process.env);
    const host = env.DB_HOST.includes(":") && !env.DB_HOST.startsWith("[")
        ? `[${env.DB_HOST}]` : env.DB_HOST;
    const usuario = encodeURIComponent(env.DB_USER);
    const senha = encodeURIComponent(env.DB_PASSWORD);
    const banco = encodeURIComponent(env.DB_NAME);
    return `postgresql://${usuario}:${senha}@${host}:${env.DB_PORT}/${banco}?schema=public`;
}

// Validar o modelo e gerar o cliente não exige um banco configurado.
export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: { path: "prisma/migrations" },
    datasource: process.env.DB_HOST ? { url: urlPostgres() } : undefined
});
