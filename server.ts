import express from "express";
import type { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const UPSTREAM_TIMEOUT_MS = 8000;

const TMDB_BASE = "https://api.themoviedb.org/3";

const ALLOWED_TMDB_PATHS: RegExp[] = [
  /^search\/(multi|movie|tv)$/,
  /^trending\/(all|movie|tv)\/(day|week)$/,
  /^discover\/(movie|tv)$/,
  /^genre\/(movie|tv)\/list$/,
  /^(movie|tv)\/\d+$/,
  /^(movie|tv)\/\d+\/watch\/providers$/,
  /^(movie|tv)\/\d+\/(credits|videos|recommendations|similar)$/,
  /^tv\/\d+\/season\/\d+$/,
];

const ALLOWED_TMDB_PARAMS = new Set([
  "query",
  "include_adult",
  "language",
  "page",
  "sort_by",
  "with_genres",
  "with_original_language",
  "append_to_response",
  "region",
  "primary_release_year",
  "first_air_date_year",
]);

async function fetchWithTimeout(url: string, timeoutMs = UPSTREAM_TIMEOUT_MS): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "BucklistServer/1.0",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function getQueryString(val: unknown): string {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return "";
}

async function createServer() {
  const app = express();
  app.disable("x-powered-by");

  // Health check (never exposes API key value)
  app.get("/api/health", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.json({
      ok: true,
      service: "bucklist-tmdb-proxy",
      tmdbKeyConfigured: Boolean(process.env.TMDB_API_KEY && process.env.TMDB_API_KEY.trim()),
    });
  });

  // Read-only TMDB API proxy using strictly server-side TMDB_API_KEY
  app.get(/^\/api\/tmdb\/(.+)$/, async (req: Request, res: Response) => {
    res.setHeader("X-Content-Type-Options", "nosniff");

    let rawPath = "";
    try {
      rawPath = decodeURIComponent(String(req.params[0] || "")).replace(/^\/+|\/+$/g, "");
    } catch {
      res.setHeader("Cache-Control", "no-store");
      res.status(400).json({ error: "Invalid TMDB endpoint encoding" });
      return;
    }

    if (!rawPath || rawPath.includes("..") || !ALLOWED_TMDB_PATHS.some((re) => re.test(rawPath))) {
      res.setHeader("Cache-Control", "no-store");
      res.status(400).json({ error: "Unsupported or invalid TMDB endpoint" });
      return;
    }

    const apiKey = (process.env.TMDB_API_KEY || "").trim();
    if (!apiKey) {
      res.setHeader("Cache-Control", "no-store");
      res.status(500).json({
        error: "Server TMDB_API_KEY is not configured. Set TMDB_API_KEY in your environment variables.",
      });
      return;
    }

    const params = new URLSearchParams();
    params.set("api_key", apiKey);
    for (const [k, v] of Object.entries(req.query)) {
      if (ALLOWED_TMDB_PARAMS.has(k)) {
        const str = getQueryString(v);
        if (str && str.length <= 200) {
          params.set(k, str);
        }
      }
    }

    const targetUrl = `${TMDB_BASE}/${rawPath}?${params.toString()}`;
    try {
      const upstream = await fetchWithTimeout(targetUrl);
      const contentType = upstream.headers.get("content-type") || "";
      const bodyText = await upstream.text();

      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        res.setHeader("Cache-Control", "no-store");
        res.status(502).json({
          error: `TMDB returned an invalid non-JSON response (HTTP ${upstream.status}${
            contentType ? `, ${contentType}` : ""
          }).`,
        });
        return;
      }

      if (upstream.status === 429) {
        const retryAfter = upstream.headers.get("retry-after");
        if (retryAfter) res.setHeader("Retry-After", retryAfter);
        res.setHeader("Cache-Control", "no-store");
        const msg =
          typeof parsedBody === "object" && parsedBody && "status_message" in parsedBody
            ? String((parsedBody as { status_message?: unknown }).status_message || "")
            : "";
        res.status(429).json({
          error: msg || "TMDB rate limit exceeded. Please try again shortly.",
        });
        return;
      }

      if (!upstream.ok) {
        res.setHeader("Cache-Control", "no-store");
        const msg =
          typeof parsedBody === "object" && parsedBody && "status_message" in parsedBody
            ? String((parsedBody as { status_message?: unknown }).status_message || "")
            : "";
        res.status(upstream.status).json({
          error: msg || `TMDB request failed (HTTP ${upstream.status}).`,
        });
        return;
      }

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.status(upstream.status).json(parsedBody);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      res.setHeader("Cache-Control", "no-store");
      res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? "TMDB upstream request timed out after 8 seconds."
          : "Unable to reach TMDB from proxy server.",
      });
    }
  });

  // Return JSON 404 for unknown /api/* routes instead of serving SPA index.html
  app.use("/api", (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.status(404).json({ error: "API route not found" });
  });

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Bucklist server listening on http://${HOST}:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
