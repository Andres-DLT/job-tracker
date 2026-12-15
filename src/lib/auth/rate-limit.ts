import "server-only";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { authAttempts } from "@/lib/db/schema";

/** Límites por ventana de 15 minutos. */
export const AUTH_LIMITS = {
  loginPerEmail: { max: 10, windowSec: 900 },
  loginPerIp: { max: 30, windowSec: 900 },
  registerPerIp: { max: 5, windowSec: 900 },
} as const;

export type Limit = { max: number; windowSec: number };

/**
 * Suma un intento a `key` y dice si sigue dentro del límite. El contador vive en
 * PostgreSQL para que funcione igual con varias instancias serverless.
 */
export async function consume(key: string, { max, windowSec }: Limit) {
  const window = sql`make_interval(secs => ${windowSec})`;
  const [row] = await db
    .insert(authAttempts)
    .values({ key, count: 1, resetAt: sql`now() + ${window}` })
    .onConflictDoUpdate({
      target: authAttempts.key,
      set: {
        count: sql`case when ${authAttempts.resetAt} <= now() then 1 else ${authAttempts.count} + 1 end`,
        resetAt: sql`case when ${authAttempts.resetAt} <= now() then now() + ${window} else ${authAttempts.resetAt} end`,
      },
    })
    .returning({ count: authAttempts.count, resetAt: authAttempts.resetAt });

  const retryAfterSec = Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000));
  return { allowed: row.count <= max, retryAfterSec };
}

export async function reset(key: string) {
  await db.delete(authAttempts).where(eq(authAttempts.key, key));
}

/** IP del cliente según el proxy de la plataforma (Vercel fija x-real-ip y x-forwarded-for). */
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export function tooManyAttempts(retryAfterSec: number) {
  const minutes = Math.ceil(retryAfterSec / 60);
  return `Demasiados intentos. Vuelve a intentarlo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}
