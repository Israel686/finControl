import "dotenv/config";
import { validarEnv } from "./envSchema.ts";

export const env = validarEnv(process.env);
