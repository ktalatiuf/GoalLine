import { NextRequest, NextResponse } from "next/server";

const LOGIN_ONLY_MODE =
  process.env.NEXT_PUBLIC_LOGIN_ONLY_MODE === "true";

export function middleware(request: NextRequest) {
  if (!LOGIN_ONLY_MODE) return NextResponse.next();

  const { pathname } = request.nextUrl;

  // Always allow auth API routes
  if (pathname.startsWith("/api/auth")) return NextResponse.next();

  const hasToken = request.cookies.has("wc_token");

  if (!hasToken) {
    // Not logged in — only allow the login page
    if (pathname === "/login") return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Logged in — only allow the blank page
  if (pathname === "/blank") return NextResponse.next();
  return NextResponse.redirect(new URL("/blank", request.url));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
