import { PrismaClient } from "@prisma/client";
import { appDbUrl } from "./db-url.mjs";

const g = globalThis as unknown as { prisma?: PrismaClient };
const url = appDbUrl();
export const db = g.prisma ?? new PrismaClient(url ? { datasourceUrl: url } : undefined);
if (process.env.NODE_ENV !== "production") g.prisma = db;
