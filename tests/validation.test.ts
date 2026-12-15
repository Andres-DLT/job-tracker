import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDaysISO, diffDaysISO, isISODate, todayISO } from "@/lib/dates";
import { applicationSchema, loginSchema, registerSchema } from "@/lib/validation";

const app = (over: Record<string, string> = {}) => ({
  company: "Acme",
  position: "QA Engineer",
  status: "applied",
  location: "",
  jobUrl: "",
  salary: "",
  contact: "",
  appliedOn: "",
  notes: "",
  ...over,
});

describe("registro y acceso", () => {
  it("normaliza el email a minúsculas y sin espacios", () => {
    const r = registerSchema.parse({ name: " Ana ", email: "  Ana@Example.COM ", password: "12345678" });
    assert.equal(r.email, "ana@example.com");
    assert.equal(r.name, "Ana");
  });

  it("exige entre 8 y 72 caracteres de contraseña (límite de bcrypt)", () => {
    const base = { name: "Ana", email: "ana@example.com" };
    assert.equal(registerSchema.safeParse({ ...base, password: "1234567" }).success, false);
    assert.equal(registerSchema.safeParse({ ...base, password: "x".repeat(73) }).success, false);
    assert.equal(registerSchema.safeParse({ ...base, password: "x".repeat(72) }).success, true);
  });

  it("rechaza emails inválidos y contraseñas vacías en el acceso", () => {
    assert.equal(loginSchema.safeParse({ email: "no-es-email", password: "x" }).success, false);
    assert.equal(loginSchema.safeParse({ email: "a@b.co", password: "" }).success, false);
  });
});

describe("postulaciones", () => {
  it("convierte los opcionales vacíos en null", () => {
    const r = applicationSchema.parse(app());
    assert.equal(r.location, null);
    assert.equal(r.jobUrl, null);
    assert.equal(r.appliedOn, null);
  });

  it("añade https:// a las URLs sin esquema y rechaza esquemas peligrosos", () => {
    assert.equal(applicationSchema.parse(app({ jobUrl: "jobs.example.com/1" })).jobUrl, "https://jobs.example.com/1");
    assert.equal(applicationSchema.safeParse(app({ jobUrl: "javascript:alert(1)" })).success, false);
    assert.equal(applicationSchema.safeParse(app({ jobUrl: "ftp://example.com" })).success, false);
    assert.equal(applicationSchema.safeParse(app({ jobUrl: "https://localhost" })).success, false);
  });

  it("valida el estado y la fecha", () => {
    assert.equal(applicationSchema.safeParse(app({ status: "hacked" })).success, false);
    assert.equal(applicationSchema.safeParse(app({ appliedOn: "2026-02-30" })).success, false);
    assert.equal(applicationSchema.parse(app({ appliedOn: "2026-02-28" })).appliedOn, "2026-02-28");
  });
});

describe("fechas", () => {
  it("valida fechas ISO reales", () => {
    assert.equal(isISODate("2024-02-29"), true);
    assert.equal(isISODate("2025-02-29"), false);
    assert.equal(isISODate("2025-1-01"), false);
  });

  it("suma y resta días cruzando meses y años", () => {
    assert.equal(addDaysISO("2026-12-30", 3), "2027-01-02");
    assert.equal(diffDaysISO("2026-12-30", "2027-01-02"), 3);
  });

  it("calcula hoy en la zona horaria indicada", () => {
    const instant = new Date("2026-12-15T03:00:00Z");
    assert.equal(todayISO(instant, "UTC"), "2026-12-15");
    assert.equal(todayISO(instant, "America/Mexico_City"), "2026-12-14");
  });
});
