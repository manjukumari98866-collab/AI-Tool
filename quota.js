const DAILY_LIMIT = 2;

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function storageKey() {
  return `ai-tool-lipsync-${todayKey()}`;
}

function readUsed() {
  try {
    const used = Number(localStorage.getItem(storageKey()) || 0);
    return Number.isInteger(used) ? Math.max(0, Math.min(DAILY_LIMIT, used)) : DAILY_LIMIT;
  } catch {
    return DAILY_LIMIT;
  }
}

export function getLipSyncQuota() {
  return { limit: DAILY_LIMIT, remaining: DAILY_LIMIT - readUsed() };
}

export function consumeLipSyncQuota() {
  const used = readUsed();
  if (used >= DAILY_LIMIT) return false;
  try {
    localStorage.setItem(storageKey(), String(used + 1));
    return true;
  } catch {
    return false;
  }
}
