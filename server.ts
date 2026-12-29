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
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p";

const ALLOWED_TMDB_PATHS: RegExp[] = [
  /^search\/multi$/,
  /^trending\/(all|movie|tv)\/week$/,
  /^discover\/tv$/,
  /^genre\/(movie|tv)\/list$/,
  /^(movie|tv)\/\d+$/,
  /^(movie|tv)\/\d+\/watch\/providers$/,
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
]);

const ALLOWED_IMG_SIZES = new Set(["w300", "w342", "w500", "w780", "original"]);
const ALLOWED_IMG_FILE_RE = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

async function fetchWithTimeout(url: string, timeoutMs = UPSTREAM_TIMEOUT_MS): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json, image/*;q=0.8",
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

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // TMDB API read-only proxy (bypasses mobile ISP blocks on api.themoviedb.org)
  app.get(/^\/api\/tmdb\/(.+)$/, async (req: Request, res: Response) => {
    const rawPath = String(req.params[0] || "").replace(/^\/+|\/+$/g, "");
    const allowed = ALLOWED_TMDB_PATHS.some((re) => re.test(rawPath));
    if (!allowed) {
      res.status(400).json({ error: "Invalid TMDB endpoint" });
      return;
    }

    const apiKey =
      process.env.TMDB_API_KEY ||
      process.env.VITE_TMDB_API_KEY ||
      getQueryString(req.query.api_key).trim();

    if (!apiKey || !/^[a-zA-Z0-9._-]{10,256}$/.test(apiKey)) {
      res.status(400).json({ error: "Missing or invalid TMDB API key" });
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
      const bodyText = await upstream.text();
      res.status(upstream.status);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      if (upstream.ok) {
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      }
      res.send(bodyText);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      res.status(isAbort ? 504 : 502).json({
        error: isAbort ? "TMDB upstream timeout" : "TMDB upstream unavailable",
      });
    }
  });

  // TMDB Image proxy (bypasses mobile ISP blocks on image.tmdb.org)
  app.get("/api/tmdb-img/:size/:file", async (req: Request, res: Response) => {
    const size = String(req.params.size || "");
    const file = String(req.params.file || "");

    if (!ALLOWED_IMG_SIZES.has(size) || !ALLOWED_IMG_FILE_RE.test(file) || file.includes("..")) {
      res.status(400).send("Invalid image path");
      return;
    }

    const targetUrl = `${TMDB_IMG_BASE}/${size}/${file}`;
    try {
      const upstream = await fetchWithTimeout(targetUrl, 10000);
      if (!upstream.ok) {
        res.status(upstream.status).send("Image not found");
        return;
      }
      const contentType = upstream.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) {
        res.status(502).send("Invalid upstream content type");
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400, immutable");
      res.send(buf);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      res.status(isAbort ? 504 : 502).send("Image unavailable");
    }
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
