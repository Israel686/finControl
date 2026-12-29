import { randomBytes } from "node:crypto";

// O Node executa cada arquivo de teste em um processo separado.
// Defina os dados fictícios antes que a aplicação crie o pool.
Object.assign(process.env, {
    NODE_ENV: "test",
    JWT_SECRET: randomBytes(32).toString("hex"),
    PORT: "3333",
    DB_HOST: "postgres.invalid",
    DB_PORT: "5432",
    DB_USER: "teste",
    DB_PASSWORD: "ficticia",
    DB_NAME: "fincontrol_test"
});
