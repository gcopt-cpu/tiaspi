"use client";
import { at } from "@/lib/base";
import { useEffect } from "react";

/** Registers the offline service worker generated at build time (scripts/generate-sw.mjs). */
export function SWRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(at("/sw.js")).catch(() => {});
  }, []);
  return null;
}
