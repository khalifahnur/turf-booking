import type { CampRegistrationPayload, CampRegistrationRecord } from "@/lib/camp";
import { isBlockList, isBlockResult, type BlockRecord, type BlockRequest, type BlockResult } from "@/lib/blocks";
import { isMemberList, isQuote, type MemberList, type MemberRecord } from "@/lib/members";
import {
  isAcademyAdminData,
  isTournamentAdminData,
  isTournamentInfo,
  type AcademyAdminData,
  type StartedRegistration,
  type TournamentAdminData,
  type TournamentInfo,
  type TournamentPayload,
} from "@/lib/tournament";
import { isSchedule, type Schedule } from "@/lib/schedule";
import type { BookingPayload, InitiateResponse, Quote, QuotePayload } from "@/lib/types";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL;

export const fetchBookings = async () => {
  const res = await fetch(`${BASE_URL}/bookings`);
  if (!res.ok) throw new Error("Failed to fetch slots");
  return res.json();
};

/** The booking calendar: which days can be booked and the sessions each offers. */
export const fetchSchedule = async (): Promise<Schedule> => {
  const res = await fetch(`${BASE_URL}/schedule`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load the schedule");
  const schedule: unknown = await res.json();
  if (!isSchedule(schedule)) throw new Error("Failed to load the schedule");
  return schedule;
};

/**
 * What a booking will cost, for the customer paying from this number. The API
 * works the price out again when the booking is made, so this only shows it.
 */
export const fetchQuote = async (payload: QuotePayload): Promise<Quote> => {
  const res = await fetch(`${BASE_URL}/quote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to price the booking");
  const quote: unknown = await res.json();
  if (!isQuote(quote)) throw new Error("Failed to price the booking");
  return quote;
};

// Goes through our own Next.js route, which checks the admin session and holds
// the API key. The Go API refuses this request from a browser.
/**
 * The Go API lists records either as {key: [...]} (now) or as a bare array (older
 * versions), so the dashboard works whichever it is running against. Anything
 * else is an error rather than an empty list: nothing is shown as "no bookings"
 * because of a response this page did not understand.
 */
export function listFrom<T>(body: unknown, key: string): T[] {
  if (Array.isArray(body)) return body as T[];
  const list = (body as Record<string, unknown> | null)?.[key];
  if (Array.isArray(list)) return list as T[];
  throw new Error(`Unexpected response: no "${key}" list`);
}

export const fetchBookingsAdmin = async () => {
  const res = await fetch("/api/admin/bookings", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch slots");
  return listFrom<Record<string, unknown>>(await res.json(), "bookings");
};

// The Go API answers a refusal with a short plain-text sentence written for the
// person filling in the form. Responses it marks with X-User-Message (any
// status, including the 5xx it writes itself) are shown as they are. Without
// the marker only the usual 4xx refusals are trusted; a 502 page from a proxy or
// a bare 500 is not, so it is replaced by `fallback` instead of reaching a
// parent as raw markup or a technical message.
const READABLE_STATUSES = new Set([400, 409, 413, 415, 422, 429]);
const MAX_MESSAGE_LENGTH = 400;

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const marked = res.headers.get("X-User-Message") === "1";
  if (!marked && !READABLE_STATUSES.has(res.status)) return fallback;
  const text = (await res.text()).trim();
  let message = text;
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed?.message === "string") message = parsed.message.trim();
  } catch {
    // plain text, which is what the API normally sends
  }
  if (!message || message.length > MAX_MESSAGE_LENGTH || message.startsWith("<")) return fallback;
  return message;
}

export const initiateBooking = async (bookingData: BookingPayload): Promise<InitiateResponse> => {
  const res = await fetch(`${BASE_URL}/initiate/paystack/push-stk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(bookingData),
  });
  
  if (!res.ok) {
    throw new Error(await errorMessage(res, "Payment initiation failed"));
  }
  
  return res.json();
};

/** A failed camp registration; `message` is safe to show to a parent as it is. */
export class CampApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "CampApiError";
  }
}

const CAMP_UNREACHABLE =
  "We couldn't reach the registration service. Please check your connection and try again. If an M-Pesa prompt arrives, you can still enter your PIN and we'll confirm by SMS.";
export const CAMP_FAILED =
  "We couldn't start your registration just now. Please try again in a moment. If an M-Pesa prompt arrives, you can still enter your PIN and we'll confirm by SMS.";

/** Starts a camp registration: validates it, prices it and sends the M-Pesa prompt. */
export const registerCamp = async (
  payload: CampRegistrationPayload,
): Promise<{ reference: string; total: number }> => {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/camp/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new CampApiError(CAMP_UNREACHABLE, null);
  }
  if (!res.ok) {
    throw new CampApiError(await errorMessage(res, CAMP_FAILED), res.status);
  }
  try {
    return await res.json();
  } catch {
    // The prompt may well have been sent; do not show a parsing error.
    throw new CampApiError(CAMP_FAILED, res.status);
  }
};

// Like the bookings list, this goes through our own route, which checks the
// admin session and holds the API key.
export const fetchCampRegistrationsAdmin = async (): Promise<CampRegistrationRecord[]> => {
  const res = await fetch("/api/admin/camp-registrations", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch camp registrations");
  return listFrom<CampRegistrationRecord>(await res.json(), "registrations");
};

// The member list is kept by the admin. Like the other admin calls these go
// through our own route, which checks the admin session and holds the API key.

/** The admin routes answer a refusal with {message}, written for the admin to read. */
async function adminError(res: Response, fallback: string): Promise<Error> {
  try {
    const body = await res.json();
    if (typeof body?.message === "string" && body.message && body.message.length <= 300) {
      return new Error(body.message);
    }
  } catch {
    // not JSON: use the fallback
  }
  return new Error(fallback);
}

export interface BookingsExport {
  blob: Blob;
  filename: string;
  rows: number;
}

/**
 * Asks for the bookings of a range of session dates as a CSV file. `from` and
 * `to` are YYYY-MM-DD, either may be ""; `paidOnly` leaves out bookings that are
 * still waiting for their payment.
 */
export const downloadBookingsCsv = async (from: string, to: string, paidOnly: boolean): Promise<BookingsExport> => {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (paidOnly) query.set("paid", "1");
  const res = await fetch(`/api/admin/bookings/export?${query}`, { cache: "no-store" });
  if (!res.ok) throw await adminError(res, "Failed to export the bookings");
  const named = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
  return {
    blob: await res.blob(),
    filename: named?.[1] ?? "bookings.csv",
    rows: Number(res.headers.get("x-row-count") ?? 0),
  };
};

export const fetchMembersAdmin = async (): Promise<MemberList> => {
  const res = await fetch("/api/admin/members", { cache: "no-store" });
  if (!res.ok) throw await adminError(res, "Failed to load the members");
  const list: unknown = await res.json();
  if (!isMemberList(list)) throw new Error("Failed to load the members");
  return list;
};

export const addMemberAdmin = async (member: { fullName: string; phoneNumber: string }): Promise<MemberRecord> => {
  const res = await fetch("/api/admin/members", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(member),
  });
  if (!res.ok) throw await adminError(res, "Failed to add the member");
  return res.json();
};

export const removeMemberAdmin = async (phoneNumber: string): Promise<void> => {
  const res = await fetch(`/api/admin/members/${encodeURIComponent(phoneNumber)}`, { method: "DELETE" });
  if (!res.ok) throw await adminError(res, "Failed to remove the member");
};

// Sessions the admin blocks. Like the member list these go through our own route,
// which checks the admin session and holds the API key.

export const fetchBlocksAdmin = async (): Promise<BlockRecord[]> => {
  const res = await fetch("/api/admin/blocks", { cache: "no-store" });
  if (!res.ok) throw await adminError(res, "Failed to load the blocked sessions");
  const list: unknown = await res.json();
  if (!isBlockList(list)) throw new Error("Failed to load the blocked sessions");
  return list.blocks;
};

/** Blocks one session on each of the dates; the result says which dates were taken. */
export const createBlocksAdmin = async (request: BlockRequest): Promise<BlockResult> => {
  const res = await fetch("/api/admin/blocks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!res.ok) throw await adminError(res, "Failed to block the sessions");
  const result: unknown = await res.json();
  if (!isBlockResult(result)) throw new Error("Failed to block the sessions");
  return result;
};

export const removeBlockAdmin = async (id: string): Promise<void> => {
  const res = await fetch(`/api/admin/blocks/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) throw await adminError(res, "Failed to unblock the session");
};

/** Lifts every session of a series from today on; resolves to how many there were. */
export const removeBlockSeriesAdmin = async (seriesId: string): Promise<number> => {
  const res = await fetch(`/api/admin/block-series/${encodeURIComponent(seriesId)}`, { method: "DELETE" });
  if (!res.ok) throw await adminError(res, "Failed to unblock the sessions");
  const body: unknown = await res.json().catch(() => null);
  const removed = (body as { removed?: unknown } | null)?.removed;
  return typeof removed === "number" ? removed : 0;
};

// ---- the tournament ---------------------------------------------------------------

/** A failed tournament registration; `message` is safe to show on the form as it is. */
export class RegistrationApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "RegistrationApiError";
  }
}

const REGISTRATION_UNREACHABLE =
  "We couldn't reach the registration service. Please check your connection and try again. If an M-Pesa prompt arrives, you can still enter your PIN and we'll confirm by SMS.";
export const REGISTRATION_FAILED =
  "We couldn't start your registration just now. Please try again in a moment. If an M-Pesa prompt arrives, you can still enter your PIN and we'll confirm by SMS.";

/** The fee, the limits and how many places each category has left. Names nobody. */
export const fetchTournamentInfo = async (): Promise<TournamentInfo> => {
  const res = await fetch(`${BASE_URL}/tournament`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load the tournament");
  const info: unknown = await res.json();
  if (!isTournamentInfo(info)) throw new Error("Failed to load the tournament");
  return info;
};

/** Starts a tournament registration: checks it, holds the places and sends the M-Pesa prompt. */
export const registerTournament = async (payload: TournamentPayload): Promise<StartedRegistration> => {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/tournament/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new RegistrationApiError(REGISTRATION_UNREACHABLE, null);
  }
  if (!res.ok) {
    throw new RegistrationApiError(await errorMessage(res, REGISTRATION_FAILED), res.status);
  }
  try {
    const body = await res.json();
    if (typeof body?.reference !== "string" || typeof body?.total !== "number") throw new Error("bad body");
    return { reference: body.reference, total: body.total };
  } catch {
    // The prompt may well have been sent; do not show a parsing error.
    throw new RegistrationApiError(REGISTRATION_FAILED, res.status);
  }
};

// Like the other admin calls, these go through our own routes, which check the
// admin session and hold the API key.

export const fetchTournamentAdmin = async (): Promise<TournamentAdminData> => {
  const res = await fetch("/api/admin/tournament", { cache: "no-store" });
  if (!res.ok) throw await adminError(res, "Failed to load the tournament registrations");
  const data: unknown = await res.json();
  if (!isTournamentAdminData(data)) throw new Error("Failed to load the tournament registrations");
  return data;
};

export const fetchAcademyAdmin = async (): Promise<AcademyAdminData> => {
  const res = await fetch("/api/admin/academy", { cache: "no-store" });
  if (!res.ok) throw await adminError(res, "Failed to load the academy registrations");
  const data: unknown = await res.json();
  if (!isAcademyAdminData(data)) throw new Error("Failed to load the academy registrations");
  return data;
};
