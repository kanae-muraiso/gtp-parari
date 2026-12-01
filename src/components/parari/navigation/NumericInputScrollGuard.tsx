"use client";

import { useEffect } from "react";

export default function NumericInputScrollGuard() {
  useEffect(() => {
    function releaseNumberInputOnScroll(event: WheelEvent) {
      const input = event.target;
      if (
        input instanceof HTMLInputElement &&
        input.type === "number" &&
        input === input.ownerDocument.activeElement &&
        !event.ctrlKey
      ) {
        input.blur();
      }
    }

    document.addEventListener("wheel", releaseNumberInputOnScroll, { capture: true, passive: true });
    return () => document.removeEventListener("wheel", releaseNumberInputOnScroll, true);
  }, []);

  return null;
}
