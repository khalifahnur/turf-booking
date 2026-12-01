"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Phone, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { todayInNairobi } from "@/lib/camp";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/site";

// The Jamhuri Day tournament poster, shown first on the booking page. To change
// the poster, replace the file, its size and its text here, and the last day it
// is shown.
const POSTER = {
  src: "/assets/jamhuri-day-tournament.jpg",
  width: 1080,
  height: 1447,
  alt: "K-Arena presents the Jamhuri Day Tournament for adults on 12th December from 6:00 PM at K-Arena Turf Grounds. Registration fee Ksh 2000. For info call +254 712 633 130. Powered by StadiPass.",
  /** The last day (Nairobi, YYYY-MM-DD) the poster is shown: the day of the tournament. */
  lastDay: "2026-12-12",
};

/** Closing the poster hides it for the rest of this visit; a new visit shows it again. */
const CLOSED_KEY = "karena:jamhuri-poster-closed";

function closedThisVisit(): boolean {
  try {
    return window.sessionStorage.getItem(CLOSED_KEY) === "1";
  } catch {
    return false; // storage can be blocked; the poster then shows once per page load
  }
}

function rememberClosed() {
  try {
    window.sessionStorage.setItem(CLOSED_KEY, "1");
  } catch {
    // not remembered: it simply shows again next time
  }
}

export default function TournamentPoster() {
  const [open, setOpen] = useState(false);

  // Shown once the image is ready, so the poster appears whole and never pops in.
  useEffect(() => {
    if (todayInNairobi() > POSTER.lastDay || closedThisVisit()) return;
    let live = true;
    const img = new window.Image();
    img.onload = () => {
      if (live) setOpen(true);
    };
    img.src = POSTER.src;
    return () => {
      live = false;
      img.onload = null;
    };
  }, []);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) rememberClosed();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          // Keeps Lenis from scrolling the page behind the poster.
          data-lenis-prevent
          className="fixed inset-0 z-[100] bg-[#0b1424]/80 backdrop-blur-[3px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:duration-200 data-[state=open]:duration-300 motion-reduce:animate-none"
        />
        <Dialog.Content
          data-lenis-prevent
          // As wide as the screen allows, but never so wide that the poster and the
          // button under it are taller than the screen (the poster is 1080:1447).
          style={{ width: "min(92vw, 32rem, calc((100dvh - 9rem) * 0.7464))" }}
          className="fixed left-1/2 top-1/2 z-[101] -translate-x-1/2 -translate-y-1/2 outline-hidden data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-bottom-3 data-[state=closed]:duration-200 data-[state=open]:duration-300 motion-reduce:animate-none"
        >
          <Dialog.Title className="sr-only">Jamhuri Day Tournament, adults, 12th December</Dialog.Title>
          <Dialog.Description className="sr-only">
            K-Arena Turf Grounds, from 6:00 PM. Register your team, or call {PHONE_DISPLAY} for information. Press Escape
            to close.
          </Dialog.Description>

          <div className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_80px_-12px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
            <Image
              src={POSTER.src}
              width={POSTER.width}
              height={POSTER.height}
              alt={POSTER.alt}
              // Served as it is: the file is already sized for this, and the page has loaded it
              // before the poster opens.
              unoptimized
              priority
              draggable={false}
              className="block h-auto w-full select-none"
            />

            <div className="flex items-center gap-2 border-t border-[#121e34]/10 bg-white p-2.5 sm:gap-2.5 sm:p-3">
              <Link
                href="/tournament"
                onClick={rememberClosed}
                className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#88b03f] px-4 font-sans text-[13px] font-bold text-[#121e34] shadow-2xs transition-colors hover:bg-[#769a35] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#1f4b50] focus-visible:ring-offset-2 sm:text-sm"
              >
                <span className="truncate">Register your team</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <a
                href={PHONE_TEL}
                aria-label={`Call ${PHONE_DISPLAY}`}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#1f4b50]/25 px-3.5 font-sans text-[13px] font-semibold text-[#1f4b50] transition-colors hover:bg-[#1f4b50]/8 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#1f4b50] focus-visible:ring-offset-2 sm:px-4"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                <span className="hidden min-[420px]:inline">Call</span>
              </a>
            </div>
          </div>

          <Dialog.Close
            aria-label="Close poster"
            className="absolute -right-2.5 -top-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#121e34] shadow-[0_6px_20px_-4px_rgba(0,0,0,0.55)] ring-1 ring-black/10 transition-[transform,background-color] hover:scale-105 hover:bg-[#f8f5f2] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#88b03f] focus-visible:ring-offset-2 active:scale-95 motion-reduce:transition-none sm:h-11 sm:w-11"
          >
            <X className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
