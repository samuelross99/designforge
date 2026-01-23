import { NextRequest, NextResponse } from 'next/server';

// Simple in-memory rate limiter (for production, use Redis or similar)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

// Check if running in development mode
const isDevelopment = process.env.NODE_ENV !== 'production';

const defaultRateLimitConfig: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: isDevelopment ? 1000 : 60, // Higher limit in development
};

const apiRateLimitConfig: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: isDevelopment ? 500 : 30, // Higher limit in development
};

/**
 * Get client IP from request headers
 */
function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }
  return 'unknown';
}

/**
 * Check if request is rate limited
 */
function isRateLimited(clientIp: string, config: RateLimitConfig): boolean {
  const now = Date.now();
  const key = clientIp;
  const record = rateLimitMap.get(key);

  if (!record || now > record.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + config.windowMs });
    return false;
  }

  if (record.count >= config.maxRequests) {
    return true;
  }

  record.count++;
  return false;
}

/**
 * Clean up expired rate limit entries (call periodically)
 */
export function cleanupRateLimitMap(): void {
  const now = Date.now();
  for (const [key, record] of rateLimitMap.entries()) {
    if (now > record.resetTime) {
      rateLimitMap.delete(key);
    }
  }
}

// Clean up every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupRateLimitMap, 5 * 60 * 1000);
}

/**
 * Security headers to add to responses
 */
export function getSecurityHeaders(): Record<string, string> {
  return {
    // Content Security Policy
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.anthropic.com https://generativelanguage.googleapis.com",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
    // Prevent clickjacking
    'X-Frame-Options': 'SAMEORIGIN',
    // Prevent MIME type sniffing
    'X-Content-Type-Options': 'nosniff',
    // Enable XSS filter
    'X-XSS-Protection': '1; mode=block',
    // Referrer policy
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Permissions policy
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
}

/**
 * CORS headers for API routes
 */
export function getCorsHeaders(origin?: string | null): Record<string, string> {
  const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:4000',
    process.env.NEXT_PUBLIC_APP_URL,
  ].filter(Boolean);

  const isAllowed = !origin || allowedOrigins.includes(origin);

  return {
    'Access-Control-Allow-Origin': isAllowed ? (origin || '*') : '',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Access-Control-Max-Age': '86400', // 24 hours
  };
}

/**
 * Apply security middleware to a request
 */
export function withSecurity(
  request: NextRequest,
  handler: (request: NextRequest) => Promise<NextResponse> | NextResponse
): Promise<NextResponse> | NextResponse {
  const pathname = request.nextUrl.pathname;
  const clientIp = getClientIp(request);

  // Determine rate limit config based on path
  const isApiRoute = pathname.startsWith('/api/');
  const rateLimitConfig = isApiRoute ? apiRateLimitConfig : defaultRateLimitConfig;

  // Check rate limiting
  if (isRateLimited(clientIp, rateLimitConfig)) {
    return new NextResponse(
      JSON.stringify({ error: 'Too many requests. Please try again later.' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '60',
          ...getSecurityHeaders(),
        },
      }
    );
  }

  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    const origin = request.headers.get('origin');
    return new NextResponse(null, {
      status: 204,
      headers: {
        ...getCorsHeaders(origin),
        ...getSecurityHeaders(),
      },
    });
  }

  return handler(request);
}

/**
 * Add security headers to an existing response
 */
export function addSecurityHeaders(response: NextResponse, request?: NextRequest): NextResponse {
  const securityHeaders = getSecurityHeaders();
  for (const [key, value] of Object.entries(securityHeaders)) {
    response.headers.set(key, value);
  }

  // Add CORS headers if origin is present
  if (request) {
    const origin = request.headers.get('origin');
    if (origin) {
      const corsHeaders = getCorsHeaders(origin);
      for (const [key, value] of Object.entries(corsHeaders)) {
        if (value) {
          response.headers.set(key, value);
        }
      }
    }
  }

  return response;
}

/**
 * Create a secure JSON response
 */
export function secureJsonResponse<T>(
  data: T,
  request?: NextRequest,
  options?: { status?: number }
): NextResponse {
  const response = NextResponse.json(data, { status: options?.status ?? 200 });
  return addSecurityHeaders(response, request);
}

/**
 * Create a secure error response
 */
export function secureErrorResponse(
  message: string,
  status: number = 500,
  request?: NextRequest
): NextResponse {
  const response = NextResponse.json({ error: message }, { status });
  return addSecurityHeaders(response, request);
}
