import { unstable_rethrow } from "next/navigation"
import { NextResponse } from "next/server"
import { getSession, type SessionUser } from "./auth"
import { HttpError } from "./http-error"
import { enforceRateLimit, userSubject, visitorSubject, LIMITS, type RateLimit } from "./rate-limit"
import { getRepository, type Repository } from "./repositories"
import { assertSameOrigin, parseId } from "./request-guards"

type RouteContext<P> = { params: Promise<P> }

function errorResponse(error: unknown): NextResponse {
  unstable_rethrow(error)
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status, headers: error.headers },
    )
  }
  console.error("Request failed:", error)
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
}

/**
 * Wraps a signed-in API route: checks the session, blocks cross-origin writes,
 * applies rate limits, and keeps internal error details on the server.
 */
export function userRoute<P = Record<string, never>>(
  limits: RateLimit | RateLimit[],
  handler: (args: { request: Request; user: SessionUser; params: P }) => Promise<Response>,
) {
  return async (request: Request, context: RouteContext<P>): Promise<Response> => {
    try {
      const user = await getSession()
      if (!user) throw new HttpError(401, "Unauthorized", "SESSION_EXPIRED")
      if (request.method !== "GET") assertSameOrigin(request)
      for (const limit of [limits].flat()) await enforceRateLimit(userSubject(user.id), limit)
      return await handler({ request, user, params: await context.params })
    } catch (error) {
      return errorResponse(error)
    }
  }
}

/** A signed-in route for one of the user's own connected repositories. */
export function repoRoute<P extends { id: string }>(
  limits: RateLimit | RateLimit[],
  handler: (args: {
    request: Request
    user: SessionUser
    params: P
    repo: Repository
  }) => Promise<Response>,
) {
  return userRoute<P>(limits, async (args) => {
    const id = parseId(args.params.id)
    const repo = id ? await getRepository(args.user.id, id) : null
    if (!repo) throw new HttpError(404, "Not found")
    return handler({ ...args, repo })
  })
}

/** Returns a 429 response when a visitor makes too many sign-in requests. */
export async function limitSignIn(request: Request): Promise<Response | null> {
  try {
    await enforceRateLimit(visitorSubject(request), LIMITS.auth)
    return null
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
    return new Response("Too many sign-in attempts. Wait a minute and try again.", {
      status: error.status,
      headers: error.headers,
    })
  }
}
