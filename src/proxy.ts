import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

                                            
const PUBLIC_PATHS = ["/login", "/auth/"]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

                                                                   
  if (pathname === "/kugelblitz" || pathname.startsWith("/kugelblitz/")) {
    return new NextResponse(null, { status: 404 })
  }

                                         
  const isPublic =
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/kugelblitz.png" ||
    pathname.startsWith("/favicon") ||
    pathname === "/"

  if (isPublic) {
    return NextResponse.next()
  }

  const token = request.cookies.get("kgb_session")?.value
  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

                                                      
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon|public).*)"],
}
