const productionOrigins = [
  "https://oau-vehicle-pass.vercel.app",
] as const;

const localOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "http://localhost:8081",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:3002",
  "http://127.0.0.1:8081",
  "http://10.0.2.2:3000",
  "http://10.0.2.2:8081",
] as const;

export function getAllowedOrigins(
  configured: string | undefined,
  extraOrigins: readonly string[] = [],
): string[] {
  return [
    ...(configured ?? "").split(",").map((origin) => origin.trim()),
    ...productionOrigins,
    ...localOrigins,
    ...extraOrigins,
  ].filter((origin, index, origins) =>
    Boolean(origin) && origins.indexOf(origin) === index
  );
}

export function isAllowedOrigin(
  origin: string | undefined,
  configured: string | undefined,
  extraOrigins: readonly string[] = [],
): boolean {
  if (!origin) return true;

  if (getAllowedOrigins(configured, extraOrigins).includes(origin)) return true;
  if (origin.startsWith("exp://") || origin.startsWith("oauvehiclepass://")) {
    return true;
  }

  if (process.env.NODE_ENV !== "production") {
    return /^https?:\/\/(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin);
  }

  return false;
}
