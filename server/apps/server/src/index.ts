import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import morgan from "morgan";

import { ENV } from "./env.server";
import { auth } from "./services";
import { isAllowedOrigin } from "@oau-vehicle-pass/auth";
import vehiclesRouter from "./routes/vehicles";
import passesRouter from "./routes/passes";
import gateRouter from "./routes/gate";
import reportsRouter from "./routes/reports";

const app = express();

app.use(morgan("dev"));

const corsOriginEnv = ENV.CORS_ORIGIN || process.env.CORS_ORIGIN || "";

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin, corsOriginEnv)) {
      callback(null, true);
    } else {
      // Reject disallowed origins cleanly without throwing a 500 error
      callback(null, false);
    }
  },
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  // Omitting allowedHeaders causes the cors package to reflect whatever
  // headers the client requests (Access-Control-Request-Headers), which
  // avoids mismatches with headers injected by better-auth's client library.
  allowedHeaders: undefined,
  exposedHeaders: ["x-request-id"],
  credentials: true,
};

app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

// Better-auth handles its own body parsing
const betterAuthHandler = toNodeHandler(auth);
app.all("/api/auth{/*path}", (req, res, _next) => {
  betterAuthHandler(req, res).catch((err: unknown) => {
    console.error("Better-auth unhandled error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Internal auth error",
      });
    }
  });
});

app.use(express.json({ limit: "10mb" })); // 10 MB for base64 photo uploads

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/api/vehicles", vehiclesRouter);
app.use("/api/passes", passesRouter);
app.use("/api/gate", gateRouter);
app.use("/api/reports", reportsRouter);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/", (_req, res) => {
  res.status(200).json({ status: "OK", service: "OAU Vehicle Pass API" });
});

// ─── Global Error Handler ───────────────────────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled Server Error:", err);
  res.status(err?.status || 500).json({
    error: err?.message || "Internal Server Error",
    code: err?.code,
  });
});

const port = process.env.PORT ? Number(process.env.PORT) : 3000;

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
