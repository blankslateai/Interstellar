import type { Config } from "@netlify/edge-functions";
import siteConfig from "../../config.js";

// Netlify serves Interstellar as static files, so the Express basic auth from
// `config=true pnpm start` never runs here. This edge function applies the same
// check: when the `config` environment variable is "true", every request needs
// a username and password from `users` in config.js.

function safeEqual(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}

function isAuthorized(header: string | null) {
  const [scheme, value] = (header ?? "").split(" ");
  if (scheme !== "Basic" || !value) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));
  } catch {
    return false;
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  const user = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  const users: Record<string, string> = siteConfig.users ?? {};
  return Object.hasOwn(users, user) && safeEqual(users[user], password);
}

export default async (req: Request) => {
  const enabled = siteConfig.challenge === true || Netlify.env.get("config") === "true";
  if (!enabled || isAuthorized(req.headers.get("Authorization"))) return;

  return new Response("Unauthorized", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Interstellar", charset="UTF-8"',
      "Content-Type": "text/plain; charset=UTF-8",
      "Cache-Control": "no-store",
    },
  });
};

export const config: Config = {
  path: "/*",
};
