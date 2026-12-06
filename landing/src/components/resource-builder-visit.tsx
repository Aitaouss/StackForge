"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { trackResourceBuilderOpened } from "@/lib/analytics";

export function ResourceBuilderVisit() {
  const pathname = usePathname();
  const tracked = useRef(false);

  useEffect(() => {
    if (pathname !== "/build/resource") {
      tracked.current = false;
      return;
    }
    if (tracked.current) return;

    const timer = window.setTimeout(() => {
      tracked.current = true;
      trackResourceBuilderOpened();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
