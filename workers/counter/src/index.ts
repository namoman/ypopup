export interface Env {
  DB: D1Database;
}

const COUNTER_ID = "ypopup";
const INITIAL_COUNT = 730;

const ALLOWED_ORIGINS = new Set([
  "https://ypopup.namo.page",
  "http://ypopup.namo.page",
  "https://namoman.github.io",
]);

function getCorsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("Origin") ?? "";
  const isLocal =
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:");
  const allowedOrigin =
    ALLOWED_ORIGINS.has(origin) || isLocal ? origin : "https://ypopup.namo.page";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

function jsonResponse(data: unknown, status: number, request: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...getCorsHeaders(request),
    },
  });
}

async function getCount(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT count FROM counters WHERE id = ?1")
    .bind(COUNTER_ID)
    .first<{ count: number }>();
  return row?.count ?? INITIAL_COUNT;
}

async function incrementCount(db: D1Database): Promise<number> {
  await db
    .prepare("INSERT OR IGNORE INTO counters (id, count) VALUES (?1, ?2)")
    .bind(COUNTER_ID, INITIAL_COUNT)
    .run();

  const row = await db
    .prepare(
      "UPDATE counters SET count = count + 1 WHERE id = ?1 RETURNING count"
    )
    .bind(COUNTER_ID)
    .first<{ count: number }>();

  return row?.count ?? INITIAL_COUNT + 1;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: getCorsHeaders(request),
      });
    }

    const url = new URL(request.url);

    try {
      if (request.method === "POST" && (url.pathname === "/hit" || url.pathname === "/")) {
        const count = await incrementCount(env.DB);
        return jsonResponse({ count }, 200, request);
      }

      if (request.method === "GET" && (url.pathname === "/count" || url.pathname === "/")) {
        const count = await getCount(env.DB);
        return jsonResponse({ count }, 200, request);
      }

      return jsonResponse({ error: "Not Found" }, 404, request);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Internal Server Error";
      return jsonResponse({ error: message }, 500, request);
    }
  },
};
