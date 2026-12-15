import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

export const ADMIN_SESSION_COOKIE = 'dastaras_admin_session';

const DEFAULT_ADMIN_EMAILS = ['alfaranprinters@gmail.com', 'novatix26@gmail.com'];

export function getAllowedAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS;
  if (raw && raw.trim().length > 0) {
    return raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  }
  return DEFAULT_ADMIN_EMAILS;
}

export function isAllowedAdminEmail(email: string): boolean {
  return getAllowedAdminEmails().includes(email.trim().toLowerCase());
}

export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xplbrohvzkruroghomaq.supabase.co';
}

export function getSupabaseAnonKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwbGJyb2h2emtydXJvZ2hvbWFxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI4OTUxMDcsImV4cCI6MjEwODQ3MTEwN30._d9IL31BjW9JEElrnW9PrLrgxhW2qehYVArssSiH2gs'
  );
}

export function getSupabaseAdmin(accessToken?: string) {
  const url = getSupabaseUrl();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  const anonKey = getSupabaseAnonKey();
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        }
      : {}),
  });
}

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    'dastaras_session_signing_secret_v1'
  );
}

export interface AdminSessionPayload {
  email: string;
  sub: string;
  accessToken?: string;
  exp: number;
}

export function createSignedAdminToken(
  payload: Omit<AdminSessionPayload, 'exp'>,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): string {
  const fullPayload: AdminSessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedAdminToken(token?: string | null): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed?.email || !parsed?.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (!isAllowedAdminEmail(parsed.email)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function getAdminSessionFromRequest(request: Request): AdminSessionPayload | null {
  const cookieHeader = request.headers.get('cookie');
  const token = parseCookieFromHeader(cookieHeader, ADMIN_SESSION_COOKIE);
  return verifySignedAdminToken(token);
}
