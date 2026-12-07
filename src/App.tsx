import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Database, Copy, Check, Download, Terminal } from 'lucide-react';
import { InboxView } from './components/InboxView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { ResourcesView } from './components/ResourcesView.tsx';
import { PlaygroundView } from './components/PlaygroundView.tsx';
import { WebhooksLogsView } from './components/WebhooksLogsView.tsx';
import { CliGuideView } from './components/CliGuideView.tsx';
import { ComposeModal } from './components/ComposeModal.tsx';
import { RESEND_API_ENDPOINTS } from './mock-server/openapi.ts';
import type { MockState } from './types/inspector.ts';

type NavTab = 'inbox' | 'analytics' | 'resources' | 'playground' | 'webhooks' | 'guide';

function readInitialTab(): NavTab {
  if (typeof window !== 'undefined' && window.location.pathname === '/analytics') {
    return 'analytics';
  }
  const hash = window.location.hash.replace('#', '').split('?')[0];
  if (hash === 'analytics' || hash === 'resources' || hash === 'playground' || hash === 'webhooks' || hash === 'guide') {
    return hash;
  }
  return 'inbox';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>(readInitialTab);
  const [state, setState] = useState<MockState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:12111';

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/_mock/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MockState;
      setState(data);
      setRefreshTick((n) => n + 1);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to mock-resend server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const timer = setInterval(() => void fetchState(), 5000);
    return () => clearInterval(timer);
  }, [fetchState]);

  function switchTab(tab: NavTab) {
    setActiveTab(tab);
    window.location.hash = tab;
  }

  async function handleReset(seed: boolean) {
    await fetch(seed ? '/_mock/seed' : '/_mock/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed }),
    });
    await fetchState();
  }

  async function copyCliCommand() {
    await navigator.clipboard?.writeText('npx mock-resend --port 12111').catch(() => undefined);
    setCopiedCli(true);
    setTimeout(() => setCopiedCli(false), 1800);
  }

  async function handleDownloadZip() {
    setDownloadingZip(true);
    try {
      const res = await fetch('/_mock/download/mock-resend-1.0.0.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as {
        filename: string;
        size: number;
        base64: string;
      };
      const binaryStr = atob(payload.base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      if (bytes.length !== payload.size || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        throw new Error('Zip payload verification failed');
      }
      const blob = new Blob([bytes], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = payload.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download zip archive');
    } finally {
      setDownloadingZip(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 flex flex-col">
      {/* Top Bar Contract: Zone 1 (wordmark) — Zone 2 (5 single-line nav links) — Zone 3 (1 primary CTA) */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#inbox"
            onClick={(e) => {
              e.preventDefault();
              switchTab('inbox');
            }}
            className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          >
            mock-resend
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium text-zinc-600 overflow-x-auto">
            {(
              [
                ['inbox', 'Inbox'],
                ['analytics', 'Analytics'],
                ['resources', 'Resources'],
                ['playground', 'Playground'],
                ['webhooks', 'Webhooks'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === key
                    ? 'text-zinc-950 border-zinc-950'
                    : 'border-transparent hover:text-zinc-950 hover:border-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              Compose Email
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Toolbar */}
      <div className="bg-white border-b border-zinc-200">
        <div className="max-w-[1440px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
            <span>
              Base URL: <code className="font-mono text-zinc-950">{baseUrl}</code>
            </span>
            <span aria-hidden="true" className="text-zinc-300">
              ·
            </span>
            <button
              type="button"
              onClick={copyCliCommand}
              className="inline-flex items-center gap-1.5 font-mono text-zinc-800 hover:text-zinc-950"
            >
              <span>npx mock-resend --port 12111</span>
              {copiedCli ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
              )}
            </button>
            <span aria-hidden="true" className="text-zinc-300">
              ·
            </span>
            <span className="tabular-nums">{RESEND_API_ENDPOINTS.length} endpoints</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => switchTab('guide')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'guide'
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'text-zinc-700 bg-white border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              CLI & SDK
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadZip()}
              disabled={downloadingZip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingZip ? 'Preparing .zip...' : 'Download .zip'}
            </button>
            <button
              type="button"
              onClick={() => void fetchState()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              Seed Sample Data
            </button>
            <button
              type="button"
              onClick={() => void handleReset(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Store
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 space-y-6">
        {/* Compact Summary Row */}
        {state && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-zinc-200 rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
            {[
              ['Sent Emails', state.emails.length],
              ['Inbound', state.receivingEmails.length],
              ['Domains', state.domains.length],
              ['Contacts', state.contacts.length],
              ['Templates', state.templates.length],
              ['Webhook Events', state.webhookEvents.length],
            ].map(([label, count]) => (
              <div key={String(label)} className="px-4 py-3">
                <div className="text-xs text-zinc-500">{label}</div>
                <div className="text-xl font-semibold text-zinc-950 font-mono tabular-nums mt-0.5">
                  {count}
                </div>
              </div>
            ))}
          </div>
        )}

        {loading && !state ? (
          <div className="border border-zinc-200 rounded-lg bg-white p-8 space-y-3">
            <div className="h-4 w-48 bg-zinc-100 rounded animate-pulse" />
            <div className="h-24 w-full bg-zinc-100 rounded animate-pulse" />
          </div>
        ) : error ? (
          <div className="border border-red-200 bg-red-50 text-red-800 rounded-lg p-5 text-sm">
            Unable to load mock server state: {error}
          </div>
        ) : state ? (
          <>
            {activeTab === 'inbox' && (
              <InboxView
                emails={state.emails}
                receivingEmails={state.receivingEmails}
                onRefresh={() => void fetchState()}
                onOpenCompose={() => setComposeOpen(true)}
              />
            )}
            {activeTab === 'analytics' && (
              <AnalyticsView
                refreshToken={refreshTick}
                onNavigateTab={(tab) => switchTab(tab)}
              />
            )}
            {activeTab === 'resources' && (
              <ResourcesView state={state} onRefresh={() => void fetchState()} />
            )}
            {activeTab === 'playground' && (
              <PlaygroundView onExecuted={() => void fetchState()} />
            )}
            {activeTab === 'webhooks' && (
              <WebhooksLogsView state={state} onRefresh={() => void fetchState()} />
            )}
            {activeTab === 'guide' && <CliGuideView baseUrl={baseUrl} />}
          </>
        ) : null}
      </main>

      <ComposeModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSent={() => void fetchState()}
        templates={state?.templates ?? []}
      />
    </div>
  );
}
