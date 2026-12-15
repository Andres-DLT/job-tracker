import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

// Prueba de integración: necesita PostgreSQL con las migraciones aplicadas.
const hasDb = Boolean(process.env.DATABASE_URL);

describe("límite de intentos de acceso", { skip: !hasDb && "sin DATABASE_URL" }, async () => {
  const { consume, reset } = await import("@/lib/auth/rate-limit");
  const key = `test:${process.pid}:${Date.now()}`;

  after(async () => {
    await reset(key);
    // Cierra el pool compartido para que el proceso termine.
    await (globalThis as unknown as { pgPool?: { end(): Promise<void> } }).pgPool?.end();
  });

  it("permite hasta el máximo y bloquea el siguiente intento", async () => {
    const limit = { max: 3, windowSec: 60 };
    for (let i = 0; i < 3; i++) assert.equal((await consume(key, limit)).allowed, true);
    const blocked = await consume(key, limit);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec > 0 && blocked.retryAfterSec <= 60);
  });

  it("reset vuelve a abrir la ventana", async () => {
    await reset(key);
    assert.equal((await consume(key, { max: 1, windowSec: 60 })).allowed, true);
  });

  it("una ventana vencida reinicia el contador", async () => {
    await reset(key);
    await consume(key, { max: 1, windowSec: 1 });
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal((await consume(key, { max: 1, windowSec: 1 })).allowed, true);
  });
});
