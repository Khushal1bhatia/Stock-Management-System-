import { NextResponse, type NextRequest } from "next/server";

/**
 * Adds a per-request nonce and a strict Content Security Policy. Authentication
 * is deliberately not handled here: every page, action, and route re-checks the
 * database-backed session on the server.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The static portal uses relative asset URLs, so it must keep its trailing
  // slash. Next's automatic slash redirect is disabled in next.config.ts;
  // redirect only the exact bare path here so `/stockroom/` cannot loop.
  if (pathname === "/stockroom") {
    return NextResponse.redirect(new URL("/stockroom/", request.url), 307);
  }
  if (pathname.startsWith("/stockroom/")) {
    return NextResponse.next();
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "worker-src 'self' blob:",
    ...(isDev ? [] : ["upgrade-insecure-requests"])
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);

  const response = NextResponse.next({
    request: { headers: requestHeaders }
  });
  response.headers.set("Content-Security-Policy", policy);

  return response;
}

export const config = {
  matcher: [
    // Exact bare path only: redirect it to the portal's trailing-slash URL.
    "/stockroom",
    {
      source: "/((?!api|stockroom|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" }
      ]
    }
  ]
};
