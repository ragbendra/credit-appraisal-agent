import { DEMO, DEMO_NOTE, demoFile } from "./demo";
import type {
  AuditEvent,
  CaseDetail,
  CaseSummary,
  CaseValue,
  DecisionKind,
  Findings,
  Memo,
  PolicyAnswer,
  Transaction,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }

  /** The case changed since it was loaded, or is in a state that refuses this. */
  get conflict() {
    return this.status === 409;
  }
}

function messageOf(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  const message = (detail as { message?: unknown } | undefined)?.message;
  if (typeof message === "string") return message;
  return status >= 500 ? "The server could not be reached." : "The request was refused.";
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(DEMO ? demoFile(path) : `/api${path}`, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(messageOf(body, response.status), response.status);
  return body as T;
}

/**
 * Every POST carries an Idempotency-Key. If the connection drops, the request is sent
 * once more with the same key, so the action cannot happen twice.
 */
async function post<T>(path: string, body: unknown): Promise<T> {
  if (DEMO) throw new ApiError(DEMO_NOTE, 403);
  const headers: Record<string, string> = { "Idempotency-Key": crypto.randomUUID() };
  const isForm = body instanceof FormData;
  if (!isForm) headers["Content-Type"] = "application/json";
  const init = { method: "POST", headers, body: isForm ? body : JSON.stringify(body) };
  try {
    return await request<T>(path, init);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    return request<T>(path, init);
  }
}

type Changed = { version: number; result: string };

export const api = {
  cases: () => request<CaseSummary[]>("/cases"),
  case: (id: number) => request<CaseDetail>(`/cases/${id}`),
  values: (id: number) => request<CaseValue[]>(`/cases/${id}/values`),
  findings: (id: number) => request<Findings>(`/cases/${id}/findings`),
  transactions: (id: number) => request<Transaction[]>(`/cases/${id}/transactions`),
  memo: (id: number) => request<Memo>(`/cases/${id}/memo`),
  audit: (id: number) => request<AuditEvent[]>(`/cases/${id}/audit`),
  pageImage: (id: number, document: number, page: number) => {
    const path = `/cases/${id}/documents/${document}/pages/${page}`;
    return DEMO ? demoFile(path, "png") : `/api${path}`;
  },

  /** Only the demo has these: answers saved when it was exported. */
  savedAnswers: () => request<(PolicyAnswer & { question: string })[]>("/policy/answers"),
  askPolicy: (question: string) => post<PolicyAnswer>("/policy/ask", { question }),
  createCase: (name: string) => post<CaseSummary>("/cases", { name }),
  upload: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return post<{ id: number; added: boolean }>(`/cases/${id}/documents`, form);
  },
  run: (id: number, version: number) =>
    post<{ version: number }>(`/cases/${id}/run`, { version }),
  changeValue: (
    id: number,
    value: number,
    change: { version: number; action: "confirm" | "correct"; value?: string; reason?: string },
  ) => post<Changed>(`/cases/${id}/values/${value}`, change),
  dismissFlag: (id: number, key: string, change: { version: number; reason: string }) =>
    post<Changed>(`/cases/${id}/flags/${encodeURIComponent(key)}`, change),
  decide: (
    id: number,
    decision: { version: number; decision: DecisionKind; reason: string },
  ) => post<{ version: number }>(`/cases/${id}/decision`, decision),
};
