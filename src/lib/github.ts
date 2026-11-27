                                                         

export function getGithubAuthUrl(state: string, scopes: string[]): string {
  const clientId = process.env.GITHUB_CLIENT_ID
  if (!clientId) throw new Error("GITHUB_CLIENT_ID is not set")
  const appUrl = process.env.APP_URL ?? "http://localhost:3000"
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${appUrl}/auth/callback`,
    scope: scopes.join(" "),
    state,
  })
  return `https://github.com/login/oauth/authorize?${params}`
}

export async function exchangeCode(code: string): Promise<string> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  })
  const data = (await res.json()) as { access_token?: string; error?: string }
  if (!data.access_token) {
    throw new Error(data.error ?? "GitHub did not return an access token")
  }
  return data.access_token
}

export interface GithubUser {
  id: number
  login: string
  avatar_url: string
  name: string | null
}

export async function getGithubUser(accessToken: string): Promise<GithubUser> {
  const res = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  })
  if (!res.ok) throw new Error("Failed to fetch GitHub user")
  return res.json() as Promise<GithubUser>
}

export interface GithubRepo {
  id: number
  full_name: string
  default_branch: string
  private: boolean
  description: string | null
  html_url: string
  updated_at: string
  language: string | null
  stargazers_count: number
  forks_count: number
}

export async function listUserRepos(accessToken: string): Promise<GithubRepo[]> {
  const repos: GithubRepo[] = []
  let page = 1
  while (true) {
    const res = await fetch(
      `https://api.github.com/user/repos?per_page=100&page=${page}&sort=updated`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
        },
      },
    )
    if (!res.ok) throw new Error(`GitHub repository listing failed (${res.status})`)
    const batch = (await res.json()) as GithubRepo[]
    repos.push(...batch)
    if (batch.length < 100) break
    page++
  }
  return repos
}

export async function getRepoDetails(accessToken: string, fullName: string): Promise<GithubRepo | null> {
  const res = await fetch(`https://api.github.com/repos/${fullName}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
    },
  })
  if (!res.ok) return null
  return res.json() as Promise<GithubRepo>
}
