"use client";

import { useState } from "react";
import { downloadBookingsCsv } from "@/lib/api";
import { BRAND } from "@/lib/booking";
import { todayInNairobi } from "@/lib/camp";

/** The first and last day of the month `offset` months from the one `today` is in. */
function monthRange(today: string, offset: number): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1));
  const last = new Date(Date.UTC(y, m + offset, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
}

type Result = { kind: "ok" | "empty" | "error"; text: string };

/**
 * Downloads the bookings of a range of session dates as a CSV, with the payment
 * reference of each, to match against the Paystack / M-Pesa statements.
 */
export default function BookingsExport() {
  const { font } = BRAND;
  const today = todayInNairobi();
  const [from, setFrom] = useState(() => monthRange(today, 0).from);
  const [to, setTo] = useState(today);
  const [paidOnly, setPaidOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const invalidRange = Boolean(from && to && from > to);

  const preset = (range: { from: string; to: string }) => {
    setFrom(range.from);
    setTo(range.to);
    setResult(null);
  };

  async function download() {
    if (busy || invalidRange) return;
    setBusy(true);
    setResult(null);
    try {
      const file = await downloadBookingsCsv(from, to, paidOnly);
      if (file.rows === 0) {
        setResult({ kind: "empty", text: "No bookings in that range, so there is nothing to download." });
        return;
      }
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setResult({ kind: "ok", text: `Downloaded ${file.rows} ${file.rows === 1 ? "booking" : "bookings"} as ${file.filename}.` });
    } catch (err) {
      setResult({ kind: "error", text: err instanceof Error ? err.message : "Failed to export the bookings" });
    } finally {
      setBusy(false);
    }
  }

  const dateInput =
    "text-[13px] font-medium text-[#121e34] px-3 py-2 rounded-lg bg-white border border-[#121e34]/15 shadow-sm w-full";
  const presetBtn =
    "text-[12px] font-bold px-3 py-1.5 rounded-lg border border-[#121e34]/10 bg-white text-[#1f4b50] hover:bg-[#88b03f]/10";

  return (
    <section
      aria-label="Export bookings"
      className="mb-6 rounded-2xl bg-white border border-[#121e34]/10 shadow-sm px-5 py-4"
      style={{ fontFamily: font }}
    >
      <div className="flex flex-col lg:flex-row lg:items-end gap-4">
        <div className="lg:mr-2">
          <h2 className="text-sm font-extrabold text-[#121e34]">Export for reconciliation</h2>
          <p className="text-xs font-medium text-[#1f4b50]/70 mt-0.5">
            CSV of bookings by session date, with the payment reference.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-[#1f4b50]/80">
            From
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setResult(null);
              }}
              className={dateInput}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-[#1f4b50]/80">
            To
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setResult(null);
              }}
              className={dateInput}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={presetBtn} onClick={() => preset(monthRange(today, 0))}>
            This month
          </button>
          <button type="button" className={presetBtn} onClick={() => preset(monthRange(today, -1))}>
            Last month
          </button>
          <button type="button" className={presetBtn} onClick={() => preset({ from: "", to: "" })}>
            All time
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:ml-auto">
          <label className="flex items-center gap-2 whitespace-nowrap text-[13px] font-semibold text-[#121e34] cursor-pointer">
            <input
              type="checkbox"
              checked={paidOnly}
              onChange={(e) => {
                setPaidOnly(e.target.checked);
                setResult(null);
              }}
              className="h-4 w-4 accent-[#88b03f]"
            />
            Paid bookings only
          </label>
          <button
            type="button"
            onClick={download}
            disabled={busy || invalidRange}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap text-[13px] font-bold px-5 py-2.5 rounded-xl text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "#88b03f" }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
            </svg>
            {busy ? "Preparing…" : "Download CSV"}
          </button>
        </div>
      </div>

      {invalidRange && (
        <p role="alert" className="text-xs font-semibold text-[#E10600] mt-3">
          The start date must not be after the end date.
        </p>
      )}
      {result && (
        <p
          role={result.kind === "error" ? "alert" : "status"}
          className="text-xs font-semibold mt-3"
          style={{ color: result.kind === "error" ? "#E10600" : result.kind === "ok" ? "#00a64F" : "#1f4b50" }}
        >
          {result.text}
        </p>
      )}
    </section>
  );
}
