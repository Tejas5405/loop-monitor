/**
 * Lightweight, zero-dependency laboratory Core Web Vitals observer.
 * Captures LCP, CLS, and approximate interaction latency (INP) via the
 * browser's native PerformanceObserver API without sending any telemetry
 * or personally identifiable information off-device.
 */
export interface WebVitalsSnapshot {
  lcpMs: number | null;
  cls: number;
  inpMs: number | null;
}

declare global {
  interface Window {
    __loopWebVitals?: WebVitalsSnapshot;
  }
}

export function startWebVitalsObserver(): () => void {
  if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
    return () => undefined;
  }

  const snapshot: WebVitalsSnapshot = {
    lcpMs: null,
    cls: 0,
    inpMs: null,
  };
  window.__loopWebVitals = snapshot;

  const observers: PerformanceObserver[] = [];

  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) {
        snapshot.lcpMs = Math.round(last.startTime);
      }
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
    observers.push(lcpObs);
  } catch {
    // Unsupported entry type in this browser
  }

  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          snapshot.cls = Number((snapshot.cls + entry.value).toFixed(4));
        }
      }
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
    observers.push(clsObs);
  } catch {
    // Unsupported entry type in this browser
  }

  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<PerformanceEntry & { duration?: number }>) {
        if (typeof entry.duration === 'number') {
          const rounded = Math.round(entry.duration);
          if (snapshot.inpMs === null || rounded > snapshot.inpMs) {
            snapshot.inpMs = rounded;
          }
        }
      }
    });
    inpObs.observe({ type: 'event', buffered: true } as PerformanceObserverInit);
    observers.push(inpObs);
  } catch {
    // Unsupported entry type in this browser
  }

  return () => {
    for (const obs of observers) {
      obs.disconnect();
    }
  };
}
