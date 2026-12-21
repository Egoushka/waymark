"use client";

import { useEffect } from "react";

export function ScrollActiveNav({ current }: { current: string }) {
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('nav[aria-label="Main mobile"]');
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const target = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollLeft = Math.max(0, target);
  }, [current]);
  return null;
}
