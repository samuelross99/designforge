import { NextRequest, NextResponse } from 'next/server';
import { addSecurityHeaders, withSecurity } from './lib/middleware/security';

export async function middleware(request: NextRequest) {
  // Apply security middleware to API routes
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return withSecurity(request, () => {
      const response = NextResponse.next();
      return addSecurityHeaders(response, request);
    });
  }

  // Add security headers to all other routes
  const response = NextResponse.next();
  return addSecurityHeaders(response, request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
