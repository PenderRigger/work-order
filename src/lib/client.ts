export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : await response.text();
  if (response.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
    const next = encodeURIComponent(`${window.location.pathname}${window.location.search}`);
    window.location.href = `/login?next=${next}`;
    throw new Error("Sign in required");
  }
  if (!response.ok) {
    const message = typeof data === "object" && data && "error" in data ? String(data.error) : "Request failed";
    throw new Error(message);
  }
  return data as T;
}

export function notifyRecordingsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("recordings-changed"));
  }
}

export function mailtoEstimate(opts: {
  email?: string | null;
  woNumber: string;
  title: string;
  customer: string;
  boat?: string | null;
  scope?: string | null;
  total?: string;
}) {
  const subject = `${opts.woNumber} ${opts.title}`;
  const body = [
    `Hello ${opts.customer},`,
    "",
    `Work order: ${opts.woNumber}`,
    `Job: ${opts.title}`,
    opts.boat ? `Boat: ${opts.boat}` : "",
    "",
    opts.scope || "",
    "",
    opts.total ? `Estimate total: ${opts.total}` : "",
    "",
    "Thank you,",
    "Jake Pender",
    "Penders Sailing Solutions",
  ]
    .filter((line) => line !== "")
    .join("\n");
  return `mailto:${opts.email || ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function gmailCompose(opts: Parameters<typeof mailtoEstimate>[0]) {
  const mailto = mailtoEstimate(opts);
  const query = mailto.split("?")[1] || "";
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(opts.email || "")}&${query}`;
}
