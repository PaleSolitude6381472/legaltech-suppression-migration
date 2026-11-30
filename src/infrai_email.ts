type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string; hint?: string };
  metadata?: Record<string, unknown>;
};

export type EmailResult = { message_id: string };

export class InfraiEmailError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const baseUrl = "https://api.infrai.cc";

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = Number(response.headers.get("retry-after"));
  return Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
}

async function request<T>(path: string, payload: Record<string, unknown>, idempotencyKey?: string): Promise<T> {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify(payload),
    });
    const envelope = (await response.json()) as Envelope<T>;
    if (!envelope.ok) {
      const error = envelope.error ?? {};
      if (response.status === 429 && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
        continue;
      }
      throw new InfraiEmailError(error.code ?? "REQUEST_REJECTED", error.message ?? error.hint ?? "Request rejected", response.status);
    }
    if (!envelope.data) throw new Error("Infrai returned no data");
    return envelope.data;
  }
  throw new Error("Request retry limit reached");
}

async function get<T>(path: string): Promise<T> {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  const response = await fetch(`${baseUrl}${path}`, { method: "GET", headers: { Authorization: `Bearer ${key}` } });
  const envelope = (await response.json()) as Envelope<T>;
  if (!envelope.ok) {
    const error = envelope.error ?? {};
    throw new InfraiEmailError(error.code ?? "REQUEST_REJECTED", error.message ?? error.hint ?? "Request rejected", response.status);
  }
  if (!envelope.data) throw new Error("Infrai returned no data");
  return envelope.data;
}

export const infrai = {
  email: {
    suppression: {
      check: (email: string) => get<{ suppressed: boolean }>(`/v1/email/suppression/check/${encodeURIComponent(email)}`),
      add: (email: string, reason: string) => request("/v1/email/suppression/add", { email, reason }),
    },
    send: (payload: { to: string; subject: string; html: string }, requestId: string) =>
      request<EmailResult>("/v1/email/send", payload, requestId),
  },
};
