import { useMemo, useState } from 'react';
import { Inbox, Search, Paperclip, Share2, Ban, ArrowDownLeft } from 'lucide-react';
import { formatRelativeTime, resendApiFetch } from '../types/inspector.ts';
import type { EmailRecord, ReceivingEmailRecord, WebhookEventType } from '../mock-server/types.ts';

interface InboxViewProps {
  emails: EmailRecord[];
  receivingEmails: ReceivingEmailRecord[];
  onRefresh: () => void;
  onOpenCompose: () => void;
}

type MailboxFilter = 'all' | 'delivered' | 'scheduled' | 'bounced' | 'complained' | 'inbound';
type DetailTab = 'preview' | 'text' | 'headers' | 'json';

function statusTextClass(status: string): string {
  switch (status) {
    case 'delivered':
    case 'opened':
    case 'clicked':
      return 'text-emerald-700';
    case 'scheduled':
    case 'sent':
    case 'delivery_delayed':
      return 'text-amber-700';
    case 'bounced':
    case 'complained':
    case 'canceled':
    case 'suppressed':
      return 'text-red-700';
    default:
      return 'text-zinc-600';
  }
}

export function InboxView({ emails, receivingEmails, onRefresh, onOpenCompose }: InboxViewProps) {
  const [filter, setFilter] = useState<MailboxFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(emails[0]?.id ?? receivingEmails[0]?.id ?? null);
  const [detailTab, setDetailTab] = useState<DetailTab>('preview');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const combinedItems = useMemo(() => {
    const outbound = emails.map((e) => ({ kind: 'outbound' as const, record: e }));
    const inbound = receivingEmails.map((r) => ({ kind: 'inbound' as const, record: r }));

    const list = filter === 'inbound' ? inbound : filter === 'all' ? [...outbound, ...inbound] : outbound;

    return list
      .filter((item) => {
        if (filter !== 'all' && filter !== 'inbound' && item.kind === 'outbound') {
          if (item.record.last_event !== filter) return false;
        }
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        const r = item.record;
        return (
          r.subject.toLowerCase().includes(q) ||
          r.from.toLowerCase().includes(q) ||
          r.to.join(',').toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.record.created_at).getTime() - new Date(a.record.created_at).getTime());
  }, [emails, receivingEmails, filter, search]);

  const activeItem =
    combinedItems.find((i) => i.record.id === selectedId) ?? combinedItems[0] ?? null;

  async function triggerSimulateEvent(emailId: string, event: WebhookEventType) {
    await fetch(`/_mock/emails/${emailId}/simulate-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
    });
    setActionNotice(`Triggered ${event} and dispatched matching webhooks`);
    onRefresh();
    setTimeout(() => setActionNotice(null), 3000);
  }

  async function handleCancelScheduled(emailId: string) {
    await resendApiFetch(`/emails/${emailId}/cancel`, { method: 'POST' });
    setActionNotice('Canceled scheduled email');
    onRefresh();
    setTimeout(() => setActionNotice(null), 3000);
  }

  async function handleShareEmail(emailId: string) {
    const res = await resendApiFetch<{ url?: string }>(`/emails/${emailId}/share`, { method: 'POST' });
    if (res.ok && res.data?.url) {
      await navigator.clipboard?.writeText(res.data.url).catch(() => undefined);
      setActionNotice(`Share URL generated: ${res.data.url}`);
      onRefresh();
      setTimeout(() => setActionNotice(null), 3500);
    }
  }

  async function handleSimulateInbound() {
    const res = await fetch('/_mock/inbound', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'customer@example.org',
        to: ['support@acme.dev'],
        subject: `Inbound inquiry #${Math.floor(100 + Math.random() * 900)}`,
        html: '<p>Hello support team, we just tested inbound email routing via mock-resend.</p>',
        text: 'Hello support team, we just tested inbound email routing via mock-resend.',
      }),
    });
    if (res.ok) {
      const created = (await res.json()) as ReceivingEmailRecord;
      setFilter('inbound');
      setSelectedId(created.id);
      setActionNotice('Simulated inbound email received at support@acme.dev');
      onRefresh();
      setTimeout(() => setActionNotice(null), 3000);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg overflow-x-auto">
          {(
            [
              ['all', `All (${emails.length + receivingEmails.length})`],
              ['delivered', 'Delivered'],
              ['scheduled', 'Scheduled'],
              ['bounced', 'Bounced'],
              ['complained', 'Complained'],
              ['inbound', `Inbound (${receivingEmails.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by recipient, subject, ID..."
              className="pl-8 pr-3 py-1.5 text-xs border border-zinc-200 rounded-md bg-white text-zinc-900 w-64 focus:outline-none focus:border-zinc-900"
            />
          </div>
          <button
            type="button"
            onClick={handleSimulateInbound}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Simulate Inbound
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="px-4 py-2 text-xs text-zinc-800 bg-zinc-100 border border-zinc-200 rounded-md">
          {actionNotice}
        </div>
      )}

      {/* Split Mailpit-Style Inspector */}
      {combinedItems.length === 0 ? (
        <div className="border border-zinc-200 rounded-lg py-16 px-6 text-center bg-white">
          <Inbox className="w-8 h-8 text-zinc-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-zinc-900">No captured emails match this view</h3>
          <p className="text-xs text-zinc-500 mt-1 max-w-md mx-auto">
            Send an email through your app using <code className="font-mono">POST /emails</code> or
            compose a test email directly from the console.
          </p>
          <button
            type="button"
            onClick={onOpenCompose}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800 transition-colors"
          >
            Send First Email
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 border border-zinc-200 rounded-lg bg-white overflow-hidden min-h-[600px]">
          {/* Left Message List */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 divide-y divide-zinc-100 max-h-[680px] overflow-y-auto">
            {combinedItems.map((item) => {
              const r = item.record;
              const isSelected = activeItem?.record.id === r.id;
              const statusLabel = item.kind === 'inbound' ? 'inbound' : item.record.last_event;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors block ${
                    isSelected ? 'bg-zinc-50' : 'hover:bg-zinc-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 mb-1">
                    <span className="truncate font-medium text-zinc-700">{r.to.join(', ')}</span>
                    <span className="tabular-nums shrink-0">{formatRelativeTime(r.created_at)}</span>
                  </div>
                  <div className="text-sm font-medium text-zinc-950 truncate">{r.subject}</div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1.5">
                    <span className={`font-medium capitalize ${statusTextClass(statusLabel)}`}>
                      {statusLabel.replace('_', ' ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{r.from}</span>
                    {r.attachments.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 tabular-nums">
                          <Paperclip className="w-3 h-3" />
                          {r.attachments.length}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Message Detail */}
          <div className="lg:col-span-8 flex flex-col">
            {activeItem && (
              <>
                <div className="px-6 py-4 border-b border-zinc-200 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-950">
                        {activeItem.record.subject}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 mt-1">
                        <span>From: {activeItem.record.from}</span>
                        <span aria-hidden="true">·</span>
                        <span>To: {activeItem.record.to.join(', ')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{activeItem.record.id}</span>
                      </div>
                    </div>

                    {activeItem.kind === 'outbound' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleShareEmail(activeItem.record.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                        {activeItem.record.last_event === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelScheduled(activeItem.record.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 transition-colors"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Simulate Delivery Lifecycle Events for Outbound Emails */}
                  {activeItem.kind === 'outbound' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                      <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                        <span className={`font-semibold capitalize ${statusTextClass(activeItem.record.last_event)}`}>
                          State: {activeItem.record.last_event}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Opens: {activeItem.record.metrics.opened}</span>
                        <span aria-hidden="true">·</span>
                        <span>Clicks: {activeItem.record.metrics.clicked}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-zinc-400 mr-1">Simulate event:</span>
                        {(
                          [
                            ['email.delivered', 'Delivered'],
                            ['email.opened', 'Opened'],
                            ['email.clicked', 'Clicked'],
                            ['email.bounced', 'Bounced'],
                            ['email.complained', 'Complained'],
                          ] as const
                        ).map(([evt, label]) => (
                          <button
                            key={evt}
                            type="button"
                            onClick={() => triggerSimulateEvent(activeItem.record.id, evt)}
                            className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Content View Tabs */}
                  <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg w-fit">
                    {(
                      [
                        ['preview', 'HTML Preview'],
                        ['text', 'Plain Text'],
                        ['headers', `Headers & Attachments (${activeItem.record.attachments.length})`],
                        ['json', 'Raw JSON'],
                      ] as const
                    ).map(([tab, label]) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setDetailTab(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          detailTab === tab
                            ? 'bg-white text-zinc-950 shadow-xs'
                            : 'text-zinc-600 hover:text-zinc-950'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tab Body */}
                <div className="flex-1 p-6 bg-zinc-50/40 overflow-auto">
                  {detailTab === 'preview' && (
                    activeItem.record.html ? (
                      <iframe
                        title={`Email preview ${activeItem.record.id}`}
                        srcDoc={activeItem.record.html}
                        sandbox=""
                        className="w-full min-h-[420px] bg-white border border-zinc-200 rounded-md"
                      />
                    ) : (
                      <div className="p-6 bg-white border border-zinc-200 rounded-md text-sm text-zinc-600 whitespace-pre-wrap">
                        {activeItem.record.text ?? '(No HTML or text body)'}
                      </div>
                    )
                  )}

                  {detailTab === 'text' && (
                    <pre className="p-4 bg-white border border-zinc-200 rounded-md text-xs font-mono text-zinc-800 whitespace-pre-wrap">
                      {activeItem.record.text ?? '(No plain text version provided)'}
                    </pre>
                  )}

                  {detailTab === 'headers' && (
                    <div className="space-y-4">
                      <div className="bg-white border border-zinc-200 rounded-md p-4">
                        <h4 className="text-xs font-semibold text-zinc-900 mb-2">Custom Headers & Metadata</h4>
                        <pre className="text-xs font-mono text-zinc-700 overflow-x-auto">
                          {JSON.stringify(
                            {
                              from: activeItem.record.from,
                              to: activeItem.record.to,
                              cc: activeItem.record.cc,
                              bcc: activeItem.record.bcc,
                              reply_to: activeItem.record.reply_to,
                              headers: activeItem.record.headers,
                              tags: 'tags' in activeItem.record ? activeItem.record.tags : null,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </div>

                      <div className="bg-white border border-zinc-200 rounded-md p-4">
                        <h4 className="text-xs font-semibold text-zinc-900 mb-2">
                          Attachments ({activeItem.record.attachments.length})
                        </h4>
                        {activeItem.record.attachments.length === 0 ? (
                          <p className="text-xs text-zinc-500">No attachments on this message.</p>
                        ) : (
                          <div className="divide-y divide-zinc-100">
                            {activeItem.record.attachments.map((att) => (
                              <div key={att.id} className="py-2 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-medium text-zinc-900">{att.filename}</span>
                                  <span className="text-zinc-500 ml-2 font-mono">{att.content_type}</span>
                                </div>
                                <span className="font-mono tabular-nums text-zinc-500">
                                  {(att.size / 1024).toFixed(1)} KB
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {detailTab === 'json' && (
                    <pre className="p-4 bg-zinc-950 text-zinc-100 rounded-md text-xs font-mono overflow-x-auto">
                      {JSON.stringify(activeItem.record, null, 2)}
                    </pre>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
