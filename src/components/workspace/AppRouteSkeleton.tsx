'use client';

import React, { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

function inferSectionFromPathname(): 'chat' | 'library' | 'settings' | 'home' {
  if (typeof window === 'undefined') return 'home';
  const p = window.location.pathname;
  if (p.startsWith('/chat')) return 'chat';
  if (p.startsWith('/settings')) return 'settings';
  if (p.startsWith('/docs') || p.startsWith('/sheets') || p.startsWith('/slides') || p.startsWith('/files') || p.startsWith('/templates') || p.startsWith('/trash')) {
    return 'library';
  }
  return 'home';
}

export function AppRouteSkeleton({ section }: { section?: 'chat' | 'library' | 'settings' | 'home' }) {
  const clientSection = useSyncExternalStore(emptySubscribe, inferSectionFromPathname, () => 'home');
  const active = section ?? clientSection;

  if (active === 'chat') {
    return (
      <div className="h-[calc(100vh-3.5rem)] w-full flex animate-pulse p-3 sm:p-4 gap-3">
        <div className="hidden md:flex w-64 shrink-0 flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
          <div className="h-9 w-full bg-[var(--accent)] rounded-xl" />
          <div className="h-px bg-[var(--border-subtle)] my-2" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-9 w-full bg-[var(--accent)]/60 rounded-xl" />
          ))}
        </div>
        <div className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between p-4">
          <div className="h-10 w-48 bg-[var(--accent)] rounded-xl" />
          <div className="mx-auto flex flex-col items-center space-y-3 w-full max-w-md">
            <div className="h-12 w-12 rounded-2xl bg-[var(--accent)]" />
            <div className="h-5 w-44 bg-[var(--accent)] rounded" />
            <div className="grid grid-cols-2 gap-2 w-full">
              <div className="h-14 bg-[var(--accent)]/60 rounded-xl" />
              <div className="h-14 bg-[var(--accent)]/60 rounded-xl" />
            </div>
          </div>
          <div className="h-20 w-full bg-[var(--accent)]/50 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (active === 'settings') {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-5 animate-pulse">
        <div className="h-7 w-44 bg-[var(--accent)] rounded-lg" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-7xl mx-auto space-y-6 animate-pulse">
      <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-[var(--accent)] rounded-lg" />
          <div className="h-3.5 w-72 bg-[var(--accent)]/70 rounded" />
        </div>
        <div className="h-9 w-32 bg-[var(--accent)] rounded-lg" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-16 rounded-xl border border-[var(--border)] bg-[var(--surface)]" />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-36 rounded-xl border border-[var(--border)] bg-[var(--surface)]" />
        ))}
      </div>
    </div>
  );
}

