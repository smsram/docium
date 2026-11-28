'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Sparkles } from 'lucide-react';
import { ProviderLogo } from '@/components/ai/ProviderLogos';

export default function IntegrationsSettingsPage() {
  const [connected, setConnected] = useState<Record<string, boolean>>({
    github: true,
    slack: true,
    gdrive: false,
    notion: false,
    figma: false,
  });

  const toggleConnect = (key: string) => {
    setConnected((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const integrations = [
    { id: 'github', name: 'GitHub', tag: 'Repos & PRs' },
    { id: 'slack', name: 'Slack', tag: 'Channels & alerts' },
    { id: 'gdrive', name: 'Google Drive', tag: 'Cloud sync' },
    { id: 'notion', name: 'Notion', tag: 'Pages & databases' },
    { id: 'figma', name: 'Figma', tag: 'Live embeds' },
  ];

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-[var(--text)]">Integrations</h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Connected apps and external services.
        </p>
      </div>

      {/* AI & Search Providers Quick Link */}
      <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-light)]/40 p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-white shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[var(--text)] truncate">
              AI, Search &amp; Image APIs
            </h3>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              Manage API keys and models in AI Providers.
            </p>
          </div>
        </div>

        <Link
          href="/settings/ai"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[var(--primary-hover)] transition-all shrink-0 shadow-2xs"
        >
          <span>AI Settings</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {integrations.map((item) => {
          const isConn = connected[item.id];
          return (
            <div
              key={item.id}
              className="rounded-xl border border-[var(--border)] p-3.5 flex items-center justify-between gap-3 bg-[var(--surface)] hover:border-[var(--border-subtle)] transition-all"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                  <ProviderLogo providerId={item.id} size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-semibold text-[var(--text)] truncate">{item.name}</h3>
                    {isConn && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{item.tag}</p>
                </div>
              </div>

              <button
                onClick={() => toggleConnect(item.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors shrink-0 cursor-pointer ${
                  isConn
                    ? 'border border-[var(--border)] bg-[var(--accent)] text-[var(--text)] hover:bg-[var(--border)]'
                    : 'bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] shadow-2xs'
                }`}
              >
                {isConn ? 'Connected' : 'Connect'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
