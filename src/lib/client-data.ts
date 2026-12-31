import { idbClearEntries } from "./idb-cache"

const DRAFT_PREFIX = "kugelblitz:todo-draft:"
const OWNER_KEY = "kugelblitz:cache-owner"

/** Removes everything this browser saved for the signed-in user. */
export async function clearClientData(): Promise<void> {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(DRAFT_PREFIX) || key === OWNER_KEY) localStorage.removeItem(key)
    }
  } catch {
    // Storage can be unavailable in private windows
  }
  await idbClearEntries()
}

/** Records whose data this browser holds. Returns false when it held another user's. */
export function claimClientData(userId: number): boolean {
  try {
    const owner = localStorage.getItem(OWNER_KEY)
    localStorage.setItem(OWNER_KEY, String(userId))
    return owner === null || owner === String(userId)
  } catch {
    return true
  }
}
