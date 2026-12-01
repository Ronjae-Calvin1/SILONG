export function actionLabel(action: string): string {
  return action.split(".").map((part) => part.replaceAll("_", " ")).join(" · ");
}

function safeValue(value: unknown, key = ""): unknown {
  if (/password|token|secret|authorization|credential|phone_hash/i.test(key)) return "[hidden]";
  if (Array.isArray(value)) return value.map((item) => safeValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, safeValue(v, k)]));
  }
  if (typeof value === "string") {
    if (/^(super_admin|responder|dispatcher)$/i.test(value)) return "Admin";
    return value
      .replace(/\beyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\b/g, "[hidden token]")
      .replace(/\b(access|refresh)[_-]?token\s*[:=]\s*\S+/gi, "$1=[hidden]")
      .replace(/\b(password|secret|authorization)\s*[:=]\s*\S+/gi, "$1=[hidden]")
      .replace(/\bphone:[a-f\d]{6,}\b/gi, "A phone");
  }
  return value;
}

export function safeDetail(value: unknown): string {
  if (value == null) return "";
  try { return JSON.stringify(safeValue(value), null, 2); } catch { return ""; }
}

export function targetLabel(action: string, target: string | null): string {
  if (!target) return "";
  if (action === "report.phone_blocked" || /^phone:/i.test(target)) return "A phone";
  return target.replace(/\bphone:[a-f\d]{6,}\b/gi, "A phone");
}
