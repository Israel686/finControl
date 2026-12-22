import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";
import pool from "./db.ts";

export const prisma = new PrismaClient({
    adapter: new PrismaPg(pool)
});
