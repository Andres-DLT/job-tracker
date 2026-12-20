import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it, type TestContext } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { applications, reminders, statusChanges, users } from "@/lib/db/schema";
import { getDashboard, listApplications } from "@/lib/queries";

async function createTestUser(t: TestContext) {
  const id = randomUUID();
  await db.insert(users).values({
    id,
    name: "Prueba",
    email: `${id}@example.invalid`,
    passwordHash: "disabled",
  });
  // Las claves foráneas eliminan también las postulaciones y sus datos asociados.
  t.after(async () => {
    await db.delete(users).where(eq(users.id, id));
  });
  return id;
}

describe("consultas de postulaciones", { skip: !process.env.DATABASE_URL && "sin DATABASE_URL" }, () => {
  after(async () => {
    await db.$client.end();
  });

  it("muestra el primer recordatorio pendiente solo en la postulación correspondiente", async (t) => {
    const userId = await createTestUser(t);
    const [a, b] = await db.insert(applications).values([
      { userId, company: "A", position: "QA" },
      { userId, company: "B", position: "QA" },
    ]).returning();
    const reminder = { userId, applicationId: a.id, message: "Seguimiento" };
    await db.insert(reminders).values([
      { ...reminder, dueOn: "2099-01-03" },
      { ...reminder, dueOn: "2099-01-01", sentAt: new Date() },
      { ...reminder, dueOn: "2099-01-02" },
    ]);

    const items = await listApplications(userId);
    assert.equal(items.find((item) => item.id === a.id)?.nextReminder, "2099-01-02");
    assert.equal(items.find((item) => item.id === b.id)?.nextReminder, null);
  });

  it("excluye de la tasa de respuesta las ofertas devueltas a Por postular", async (t) => {
    const userId = await createTestUser(t);
    const [a, b] = await db.insert(applications).values([
      { userId, company: "A", position: "QA", status: "applied" },
      { userId, company: "B", position: "QA", status: "interviewing" },
    ]).returning();
    await db.insert(statusChanges).values([
      { applicationId: a.id, toStatus: "applied" },
      { applicationId: b.id, toStatus: "interviewing" },
    ]);
    assert.equal((await getDashboard(userId)).responseRate, 50);

    await db.update(applications).set({ status: "wishlist" }).where(eq(applications.id, b.id));
    await db.insert(statusChanges).values({
      applicationId: b.id, fromStatus: "interviewing", toStatus: "wishlist",
    });
    const dashboard = await getDashboard(userId);
    assert.equal(dashboard.sent, 1);
    assert.equal(dashboard.responseRate, 0);
  });
});
