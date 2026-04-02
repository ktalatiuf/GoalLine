import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import type { JWTPayload, User } from "@/types";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "dev-secret-change-in-production"
);

const COOKIE_NAME = "wc_token";
const TOKEN_EXPIRY = "7d";

// ─── Password Hashing ────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ─── JWT ─────────────────────────────────────

export async function signToken(payload: {
  sub: string;
  email: string;
}): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .sign(JWT_SECRET);
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

// ─── Cookie helpers ───────────────────────────

export function setAuthCookie(token: string): void {
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: "/",
  });
}

export function clearAuthCookie(): void {
  cookies().delete(COOKIE_NAME);
}

export function getTokenFromCookie(): string | undefined {
  return cookies().get(COOKIE_NAME)?.value;
}

// ─── Request auth ────────────────────────────

export async function getAuthFromRequest(
  req: NextRequest
): Promise<JWTPayload | null> {
  // Try cookie first
  const cookieToken = req.cookies.get(COOKIE_NAME)?.value;
  if (cookieToken) {
    return verifyToken(cookieToken);
  }

  // Try Authorization header
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    return verifyToken(token);
  }

  return null;
}

// ─── Server-side session helper ───────────────

export async function getCurrentUser(): Promise<JWTPayload | null> {
  const token = getTokenFromCookie();
  if (!token) return null;
  return verifyToken(token);
}

// ─── Format user for API response ─────────────

export function formatUser(dbUser: {
  id: string;
  email: string;
  displayName: string | null;
  slackWebhookUrl: string | null;
  riskPreference: string;
  createdAt: Date;
}): User {
  return {
    id: dbUser.id,
    email: dbUser.email,
    displayName: dbUser.displayName,
    slackWebhookUrl: dbUser.slackWebhookUrl,
    riskPreference: dbUser.riskPreference as User["riskPreference"],
    createdAt: dbUser.createdAt.toISOString(),
  };
}
