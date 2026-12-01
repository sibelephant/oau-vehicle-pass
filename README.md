# OAU Vehicle Pass

OAU Vehicle Pass manages vehicle registration and campus gate access. The
repository contains an Expo mobile app for drivers and gate officers, a React
web dashboard for security staff, and an Express API backed by PostgreSQL.

## What the system does

### Drivers

- Create an account and register vehicles with supporting documents.
- Track whether a vehicle is pending, approved, rejected, or blacklisted.
- Issue or renew a signed QR pass for an approved vehicle. Passes expire after
  30 days, and issuing a new pass revokes the previous active pass.

### Gate officers

- Scan QR passes with the device camera.
- Check plates with the camera, choose a photo, or enter a plate number by hand.
- Review grant or deny decisions and record a manual override with a reason.
- Review the day's access log.
- Download a whitelist and blacklist snapshot for offline checks. The app
  stores offline access records and syncs them when it can reach the API.

### Administrators and security staff

- View access totals, peak hours, and recent gate activity in the web dashboard.
- Review vehicle applications and approve or reject them.
- Add vehicles to the blacklist and remove blacklist status.
- Filter access reports and export report data as CSV.

The gate app checks cached vehicle data when the API is unavailable. Offline
decisions use the last downloaded snapshot, so the snapshot can be out of date.

## Repository layout

```text
mobile/                 Expo Router app for drivers and gate officers
server/apps/server/     Express API and application configuration
server/packages/auth/   Better Auth setup and allowed-origin rules
server/packages/db/     PostgreSQL schema, migrations, and Drizzle config
web/                    React dashboard for administrators and security staff
```

## Technology

- TypeScript across the apps and server
- Expo, React Native, and Expo Router for mobile
- React, Vite, and React Router for the web dashboard
- Express, Better Auth, Drizzle ORM, and PostgreSQL for the API
- Turborepo for server workspace tasks

## Run locally

You need Node.js, pnpm 9, and a PostgreSQL database. The repository does not
include a local database container, so provide a PostgreSQL database before
starting the API.

1. Install workspace dependencies:

   ```bash
   pnpm install
   ```

2. Create `server/apps/server/.env` with the values required by
   [`server/apps/server/.env.schema`](server/apps/server/.env.schema):

   ```dotenv
   NODE_ENV=development
   DATABASE_URL=postgres://postgres:your-password@localhost:5432/oau_vehicle_pass?sslmode=disable
   BETTER_AUTH_SECRET=replace-with-a-unique-secret-at-least-32-characters-long
   BETTER_AUTH_URL=http://localhost:3000
   CORS_ORIGIN=http://localhost:3001
   ```

   Use a unique secret for your local environment. Keep `.env` files and
   database credentials out of Git. The server requires TLS by default when a
   database URL does not set `sslmode`. The example disables TLS for a local
   PostgreSQL instance. Use the SSL mode your database provider requires for a
   remote database.

3. Create the database tables:

   ```bash
   pnpm --dir server db:push
   ```

4. For local admin accounts, run the seed script:

   ```bash
   pnpm --dir server db:seed
   ```

   The seed script creates development admin accounts. Find their credentials
   in [`server/apps/server/src/seed.ts`](server/apps/server/src/seed.ts), and use
   them only for local development. Public mobile sign-up creates driver
   accounts. Gate workflows require a separately provisioned account with the
   `gate_officer` or `admin` role.

5. Start each app in a separate terminal:

   ```bash
   pnpm dev:server
   pnpm dev:web
   pnpm dev:mobile
   ```

   The API listens on port `3000`, the web dashboard on port `3001`, and Expo
   starts the mobile development server. Open the web dashboard at
   `http://localhost:3001`.

On a physical phone, set `EXPO_PUBLIC_API_URL` to the API's address on your
local network, such as `http://192.168.1.20:3000`. Android emulators use
`http://10.0.2.2:3000` by default. Other platforms use `http://localhost:3000`.

Plate recognition uses the Plate Recognizer API when `PLATE_RECOGNIZER_TOKEN`
is available to the server. The server falls back to Tesseract.js when the
token is missing or the service is unavailable.

## API areas

The API runs at `http://localhost:3000` during local development.

| Path | Purpose |
| --- | --- |
| `/api/auth` | Email and password authentication and session management |
| `/api/vehicles` | Vehicle registration, owner vehicle list, review, and blacklist status |
| `/api/passes` | Signed QR pass issue and verification |
| `/api/gate` | QR and plate scans, overrides, access logs, and offline sync |
| `/api/reports` | Access summaries, trends, peak hours, and denied-entry reports |

The root API route returns a health response. Gate and reporting routes require
a gate officer or administrator session. Vehicle review and blacklist changes
require an administrator session.

## Checks

Run the repository checks with these commands:

```bash
pnpm check-types
pnpm test
pnpm build:web
pnpm build:server
pnpm verify
```

`pnpm test` runs the mobile offline gate checks. `pnpm verify` runs type checks,
the test command, and both production builds.
