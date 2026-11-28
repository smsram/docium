'use client';

import React from 'react';
import { useWorkspaceStore } from '@/lib/store';
import { Toggle } from '@/components/ui/Toggle';
import { Sun, Moon, Laptop, Type, Check } from 'lucide-react';

export default function AppearanceSettingsPage() {
  const { theme, setTheme, appearanceSettings, updateAppearanceSettings } = useWorkspaceStore();

  return (
    <div className="max-w-3xl space-y-5">
      {/* Theme Cards */}
      <div>
        <label className="text-xs font-semibold text-[var(--text)] block mb-2.5">Theme</label>
        <div className="grid grid-cols-3 gap-3">
          <button
            onClick={() => setTheme('light')}
            className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition-all cursor-pointer ${
              theme === 'light'
                ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold shadow-xs'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Sun className="h-5 w-5 mb-1.5" />
            <span className="text-xs">Light</span>
          </button>

          <button
            onClick={() => setTheme('dark')}
            className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition-all cursor-pointer ${
              theme === 'dark'
                ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold shadow-xs'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Moon className="h-5 w-5 mb-1.5" />
            <span className="text-xs">Dark</span>
          </button>

          <button
            onClick={() => setTheme('system')}
            className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition-all cursor-pointer ${
              theme === 'system'
                ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)] font-semibold shadow-xs'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Laptop className="h-5 w-5 mb-1.5" />
            <span className="text-xs">System</span>
          </button>
        </div>
      </div>

      {/* Typography Selection */}
      <div className="pt-4 border-t border-[var(--border)] space-y-2.5">
        <label className="text-xs font-semibold text-[var(--text)] block">UI Font</label>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div
            onClick={() => updateAppearanceSettings({ fontFamily: 'geist' })}
            className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer transition-all ${
              appearanceSettings.fontFamily === 'geist'
                ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                : 'border-[var(--border)] bg-[var(--surface)]'
            }`}
          >
            <Type className="h-4 w-4 text-[var(--primary)] shrink-0" />
            <span className="font-semibold text-xs text-[var(--text)]">Geist Sans</span>
          </div>

          <div
            onClick={() => updateAppearanceSettings({ fontFamily: 'inter' })}
            className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer transition-all ${
              appearanceSettings.fontFamily === 'inter'
                ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                : 'border-[var(--border)] bg-[var(--surface)]'
            }`}
          >
            <Type className="h-4 w-4 text-[var(--primary)] shrink-0" />
            <span className="font-semibold text-xs text-[var(--text)]">Inter</span>
          </div>
        </div>
      </div>

      {/* Compact Mode */}
      <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-[var(--text)] block">Compact Interface Mode</span>
          <span className="text-[11px] text-[var(--text-muted)]">
            Reduce sidebar and toolbar padding by 20% for smaller laptop displays.
          </span>
        </div>
        <Toggle
          checked={appearanceSettings.compactMode}
          onChange={(checked) => updateAppearanceSettings({ compactMode: checked })}
        />
      </div>
    </div>
  );
}
