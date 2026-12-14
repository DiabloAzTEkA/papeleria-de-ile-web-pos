"use client";

import { useEffect, useRef } from "react";

export interface UseBarcodeScannerOptions {
  onScan: (code: string) => void;
  onPartial?: (partial: string) => void;
  enabled?: boolean;
  minLength?: number;
  // Tiempo máximo entre teclas del lector USB (default 50 ms)
  maxKeyGapMs?: number;
  ignoreEditableTargets?: boolean;
}

const EDITABLE = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

function isEditable(target: EventTarget | null) {
  return target instanceof Element && target.closest(EDITABLE) !== null;
}

// Captura global del lector de código de barras USB
export function useBarcodeScanner({
  onScan,
  onPartial,
  enabled = true,
  minLength = 4,
  maxKeyGapMs = 50,
  ignoreEditableTargets = true,
}: UseBarcodeScannerOptions) {
  const onScanRef = useRef(onScan);
  const onPartialRef = useRef(onPartial);
  useEffect(() => {
    onScanRef.current = onScan;
    onPartialRef.current = onPartial;
  }, [onScan, onPartial]);

  useEffect(() => {
    if (!enabled) return;

    let buffer = "";
    let lastKeyAt = 0;

    const reset = () => {
      buffer = "";
      lastKeyAt = 0;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (ignoreEditableTargets && isEditable(e.target)) {
        reset();
        return;
      }

      const now = performance.now();

      if (e.key === "Enter") {
        const fastBurst = buffer.length > 0 && now - lastKeyAt <= maxKeyGapMs;
        if (fastBurst && buffer.length >= minLength) {
          e.preventDefault();
          e.stopPropagation();
          const code = buffer;
          reset();
          onScanRef.current(code);
        } else if (fastBurst) {
          onPartialRef.current?.(buffer);
          reset();
        } else {
          reset();
        }
        return;
      }

      if (e.key.length !== 1) return;

      if (now - lastKeyAt > maxKeyGapMs) buffer = "";
      buffer += e.key;
      lastKeyAt = now;
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [enabled, minLength, maxKeyGapMs, ignoreEditableTargets]);
}
