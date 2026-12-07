import { useState, type FormEvent } from 'react';
import { Plus, RefreshCw, RotateCw, Trash2 } from 'lucide-react';
import { formatRelativeTime, resendApiFetch, type MockState } from '../types/inspector.ts';

interface WebhooksLogsViewProps {
  state: MockState;
  onRefresh: () => void;
}

export function WebhooksLogsView({ state, onRefresh }: WebhooksLogsViewProps) {
  const [subTab, setSubTab] = useState<'webhooks' | 'logs'>('webhooks');
  const [endpointUrl, setEndpointUrl] = useState('http://localhost:3000/_mock/webhook-sink');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(state.logs[0]?.id ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  }

  async function handleCreateWebhook(e: FormEvent) {
    e.preventDefault();
    if (!endpointUrl.trim()) return;
    const res = await resendApiFetch('/webhooks', {
      method: 'POST',
      body: {
        endpoint: endpointUrl.trim(),
        events: [
          'email.sent',
          'email.delivered',
          'email.opened',
          'email.clicked',
          'email.bounced',
          'email.complained',
          'email.received',
        ],
      },
    });
    if (res.ok) {
      flash('Webhook registered with Svix signing secret');
      onRefresh();
    }
  }

  async function handleRotateSecret(id: string) {
    const res = await resendApiFetch(`/webhooks/${id}/rotate-secret`, { method: 'POST' });
    if (res.ok) {
      flash('Rotated Svix signing secret');
      onRefresh();
    }
  }

  async function handleDeleteWebhook(id: string) {
    await resendApiFetch(`/webhooks/${id}`, { method: 'DELETE' });
    flash('Webhook removed');
    onRefresh();
  }

  async function handleReplayEvent(eventId: string) {
    await resendApiFetch(`/webhooks/events/${eventId}/replay`, { method: 'POST' });
    flash(`Replayed webhook event ${eventId}`);
    onRefresh();
  }

  const activeLog = state.logs.find((l) => l.id === selectedLogId) ?? state.logs[0] ?? null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('webhooks')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'webhooks' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          Webhooks & Events ({state.webhookEvents.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logs')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'logs' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600 hover:text-zinc-950'
          }`}
        >
          API Request Logs ({state.logs.length})
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2 text-xs text-zinc-800 bg-zinc-100 border border-zinc-200 rounded-md">
          {notice}
        </div>
      )}

      {subTab === 'webhooks' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateWebhook} className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder="https://your-local-tunnel/api/webhooks/resend"
              required
              className="px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-white w-96 focus:outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Webhook
            </button>
          </form>

          {/* Registered Webhooks */}
          <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-200">
            {state.webhooks.map((wh) => (
              <div key={wh.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-xs font-semibold text-zinc-950">{wh.endpoint}</div>
                  <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-2">
                    <span className={wh.status === 'enabled' ? 'text-emerald-700 font-medium' : 'text-zinc-500'}>
                      {wh.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Secret: {wh.signing_secret.slice(0, 18)}...</span>
                    <span aria-hidden="true">·</span>
                    <span>Events: {wh.events.join(', ')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRotateSecret(wh.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-md hover:bg-zinc-50"
                  >
                    <RotateCw className="w-3 h-3" />
                    Rotate Secret
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteWebhook(wh.id)}
                    className="p-1.5 text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Emitted Events & Svix Attempts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-900">
                Emitted Webhook Events
              </div>
              <div className="divide-y divide-zinc-100 max-h-[420px] overflow-y-auto">
                {state.webhookEvents.map((evt) => (
                  <div key={evt.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-950">{evt.type}</span>
                        <span className="text-zinc-400 tabular-nums">{formatRelativeTime(evt.created_at)}</span>
                      </div>
                      <div className="font-mono text-zinc-500 truncate">{evt.id}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReplayEvent(evt.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 border border-zinc-200 rounded hover:bg-zinc-50 shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Replay
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-900">
                Svix Delivery Attempts
              </div>
              <div className="divide-y divide-zinc-100 max-h-[420px] overflow-y-auto">
                {state.webhookAttempts.map((att) => (
                  <div key={att.id} className="p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-medium ${
                          att.status === 'succeeded' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {att.status} · HTTP {att.response_code ?? 'ERR'}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500">{att.duration_ms} ms</span>
                    </div>
                    <div className="font-mono text-zinc-700 truncate">{att.endpoint}</div>
                    <div className="font-mono text-zinc-500 text-[11px] truncate">
                      svix-signature: {att.headers['svix-signature']}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 border border-zinc-200 rounded-lg bg-white overflow-hidden min-h-[520px]">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-zinc-200 divide-y divide-zinc-100 max-h-[580px] overflow-y-auto">
            {state.logs.length === 0 ? (
              <div className="p-6 text-xs text-zinc-500">
                No API requests recorded yet. Send an email or run an endpoint in the Playground.
              </div>
            ) : (
              state.logs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLogId(log.id)}
                  className={`w-full text-left px-4 py-3 text-xs transition-colors block ${
                    activeLog?.id === log.id ? 'bg-zinc-50' : 'hover:bg-zinc-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-zinc-900">{log.method}</span>
                      <span className="font-mono text-zinc-700 truncate">{log.endpoint}</span>
                    </div>
                    <span
                      className={`font-mono font-semibold shrink-0 ${
                        log.status_code < 400 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {log.status_code}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-400 mt-1 tabular-nums">
                    <span>{formatRelativeTime(log.created_at)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{log.duration_ms} ms</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 p-5 bg-zinc-50/40 overflow-auto">
            {activeLog ? (
              <div className="space-y-4">
                <div className="text-xs text-zinc-500 font-mono">
                  {activeLog.method} {activeLog.endpoint} · HTTP {activeLog.status_code} · {activeLog.duration_ms} ms
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-900 mb-1">Request Body</div>
                  <pre className="p-3 bg-white border border-zinc-200 rounded-md text-xs font-mono overflow-x-auto">
                    {JSON.stringify(activeLog.request_body, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-900 mb-1">Response Body</div>
                  <pre className="p-3 bg-zinc-950 text-zinc-100 rounded-md text-xs font-mono overflow-x-auto">
                    {JSON.stringify(activeLog.response_body, null, 2)}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="text-xs text-zinc-500">Select a log entry to inspect headers and payloads.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
