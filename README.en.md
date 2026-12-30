# Job Tracker

[Open the live site](https://job-tracker-gilt-chi.vercel.app) · [Documentación en español](README.md) · [Portfolio](https://andres-dlt.github.io/?lang=en)

Separate saved jobs from submitted applications and identify which follow-ups are due.

## Try it

Open the public landing page or inspect the [dashboard screenshot](docs/dashboard.png). Saving entries requires an account. With sample data, move one opportunity from pending to submitted and check the history.

## How it works

Server actions record state changes in PostgreSQL. The dashboard can distinguish a saved opportunity from an application that should count toward the response rate. Test the empty case first, as a new user has no submissions yet.

## Verify locally

Run `npm ci` followed by `npm test` for validation and date checks. The integration cases require `DATABASE_URL` pointing to a disposable PostgreSQL database. Run `npm run db:migrate` there before repeating the tests.

## Read the source

- [`src/actions/applications.ts`](src/actions/applications.ts)
- [`src/lib/queries.ts`](src/lib/queries.ts)
- [`src/actions/reminders.ts`](src/actions/reminders.ts)
- [`tests/queries.test.ts`](tests/queries.test.ts)
