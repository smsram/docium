'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const NAV_START_EVENT = 'docium:nav-start';

/** Call before programmatic `router.push(...)` to include it in the top progress indicator. */
export function notifyNavigationStart(targetHref?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT, { detail: { href: targetHref } }));
}

export function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() || ''}`;

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const showDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishDelayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxFailSafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPendingRef = useRef(false);
  const prevRouteKeyRef = useRef(routeKey);

  const clearTimers = () => {
    if (showDelayRef.current) {
      clearTimeout(showDelayRef.current);
      showDelayRef.current = null;
    }
    if (trickleRef.current) {
      clearInterval(trickleRef.current);
      trickleRef.current = null;
    }
    if (finishDelayRef.current) {
      clearTimeout(finishDelayRef.current);
      finishDelayRef.current = null;
    }
    if (maxFailSafeRef.current) {
      clearTimeout(maxFailSafeRef.current);
      maxFailSafeRef.current = null;
    }
  };

  const completeNavigation = () => {
    isPendingRef.current = false;
    clearTimers();
    setVisible((currentlyVisible) => {
      if (!currentlyVisible) {
        setProgress(0);
        return false;
      }
      setProgress(100);
      finishDelayRef.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
      return true;
    });
  };

  const beginNavigation = () => {
    if (isPendingRef.current) return;
    isPendingRef.current = true;
    clearTimers();

    // Only show the loading line when navigation actually takes time (> 95ms)
    showDelayRef.current = setTimeout(() => {
      if (!isPendingRef.current) return;
      setVisible(true);
      setProgress(18);
      trickleRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 88) return prev;
          const step = prev < 45 ? 11 : prev < 70 ? 5 : 2;
          return Math.min(88, prev + step);
        });
      }, 160);
    }, 95);

    maxFailSafeRef.current = setTimeout(() => {
      completeNavigation();
    }, 10000);
  };

  // Detect route completion cleanly
  useEffect(() => {
    if (prevRouteKeyRef.current !== routeKey) {
      prevRouteKeyRef.current = routeKey;
      completeNavigation();
    }
  });

  // Intercept internal link clicks, browser history popstate, and programmatic `notifyNavigationStart`
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const destKey = `${dest.pathname}${dest.search}`;
        const curKey = `${window.location.pathname}${window.location.search}`;
        if (destKey === curKey) return;
        beginNavigation();
      } catch {
        // Ignore malformed URLs
      }
    };

    const handleCustomStart = (e: Event) => {
      const detail = (e as CustomEvent<{ href?: string }>).detail;
      if (detail?.href) {
        try {
          const dest = new URL(detail.href, window.location.href);
          if (`${dest.pathname}${dest.search}` === `${window.location.pathname}${window.location.search}`) {
            return;
          }
        } catch {
          // Proceed anyway
        }
      }
      beginNavigation();
    };

    const handlePopState = () => {
      beginNavigation();
    };

    document.addEventListener('click', handleClick, true);
    window.addEventListener(NAV_START_EVENT, handleCustomStart);
    window.addEventListener('popstate', handlePopState);
    return () => {
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener(NAV_START_EVENT, handleCustomStart);
      window.removeEventListener('popstate', handlePopState);
      clearTimers();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`fixed top-0 left-0 right-0 z-[9999] h-[2.5px] pointer-events-none transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        style={{ width: `${progress}%` }}
        className="h-full bg-gradient-to-r from-[var(--primary)] via-[var(--secondary)] to-[var(--primary)] shadow-[0_0_8px_var(--primary)] transition-[width] duration-200 ease-out"
      />
    </div>
  );
}

