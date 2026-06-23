import 'dotenv/config';

/**
 * Typed, validated environment configuration. Required variables are checked at
 * startup so the process fails fast with a clear message rather than throwing
 * obscure errors later. Secrets come from the environment only — never hardcoded.
 */
function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be a number, got: ${raw}`);
  }
  return parsed;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: optionalNumber('PORT', 3000),
  corsOrigin: required('CORS_ORIGIN'),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  fetchIntervalMinutes: optionalNumber('FETCH_INTERVAL_MINUTES', 30),
} as const;

export type Env = typeof env;
