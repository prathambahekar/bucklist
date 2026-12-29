const TMDB_BASE = "https://api.themoviedb.org/3";
const UPSTREAM_TIMEOUT_MS = 8000;

const ALLOWED_TMDB_PATHS = [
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

function getFirstString(val) {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return "";
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!("Cache-Control" in extraHeaders)) {
    res.setHeader("Cache-Control", "no-store");
  }
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

async function fetchWithTimeout(url, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "BucklistVercelProxy/1.0",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const parsedUrl = new URL(req.url || "/", "http://localhost");
  let rawPath = "";
  const queryPath = req.query?.__path ?? parsedUrl.searchParams.getAll("__path");

  if (Array.isArray(queryPath) && queryPath.length > 0) {
    rawPath = queryPath.join("/");
  } else if (typeof queryPath === "string" && queryPath) {
    rawPath = queryPath;
  } else if (parsedUrl.pathname.startsWith("/api/tmdb/")) {
    rawPath = parsedUrl.pathname.slice("/api/tmdb/".length);
  }

  try {
    rawPath = decodeURIComponent(rawPath).replace(/^\/+|\/+$/g, "");
  } catch {
    sendJson(res, 400, { error: "Invalid TMDB endpoint encoding" });
    return;
  }

  if (!rawPath || rawPath.includes("..") || !ALLOWED_TMDB_PATHS.some((re) => re.test(rawPath))) {
    sendJson(res, 400, { error: "Unsupported or invalid TMDB endpoint" });
    return;
  }

  const apiKey = (process.env.TMDB_API_KEY || "").trim();
  if (!apiKey) {
    sendJson(res, 500, {
      error: "Server TMDB_API_KEY is not configured. Add TMDB_API_KEY in Vercel Environment Variables and redeploy.",
    });
    return;
  }

  const params = new URLSearchParams();
  params.set("api_key", apiKey);

  // Forward only safe, allowlisted query parameters (never accept client api_key)
  for (const [k, v] of parsedUrl.searchParams.entries()) {
    if (ALLOWED_TMDB_PARAMS.has(k) && v && v.length <= 200) {
      params.set(k, v);
    }
  }
  if (req.query && typeof req.query === "object") {
    for (const [k, v] of Object.entries(req.query)) {
      if (ALLOWED_TMDB_PARAMS.has(k)) {
        const str = getFirstString(v);
        if (str && str.length <= 200) {
          params.set(k, str);
        }
      }
    }
  }

  const targetUrl = `${TMDB_BASE}/${rawPath}?${params.toString()}`;

  try {
    const upstream = await fetchWithTimeout(targetUrl, UPSTREAM_TIMEOUT_MS);
    const contentType = upstream.headers.get("content-type") || "";
    const bodyText = await upstream.text();

    let parsedBody;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      sendJson(res, 502, {
        error: `TMDB returned an invalid non-JSON response (HTTP ${upstream.status}${
          contentType ? `, ${contentType}` : ""
        }).`,
      });
      return;
    }

    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get("retry-after");
      const headers = retryAfter ? { "Retry-After": retryAfter } : {};
      sendJson(
        res,
        429,
        {
          error: parsedBody?.status_message || "TMDB rate limit exceeded. Please try again shortly.",
          status_code: parsedBody?.status_code,
        },
        headers
      );
      return;
    }

    if (!upstream.ok) {
      sendJson(res, upstream.status, {
        error: parsedBody?.status_message || `TMDB request failed (HTTP ${upstream.status}).`,
        status_code: parsedBody?.status_code,
      });
      return;
    }

    sendJson(res, upstream.status, parsedBody, {
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    sendJson(res, isAbort ? 504 : 502, {
      error: isAbort
        ? "TMDB upstream request timed out after 8 seconds."
        : "Unable to reach TMDB from proxy server.",
    });
  }
}
