import { useState, type FormEvent } from 'react';
import { X, Send } from 'lucide-react';
import { resendApiFetch } from '../types/inspector.ts';
import type { TemplateRecord } from '../mock-server/types.ts';

interface ComposeModalProps {
  open: boolean;
  onClose: () => void;
  onSent: () => void;
  templates: TemplateRecord[];
}

export function ComposeModal({ open, onClose, onSent, templates }: ComposeModalProps) {
  const [from, setFrom] = useState('Acme <onboarding@acme.dev>');
  const [to, setTo] = useState('developer@example.com');
  const [subject, setSubject] = useState('Local test email from mock-resend');
  const [html, setHtml] = useState(
    '<div style="font-family:sans-serif;padding:24px;"><h2>Hello from mock-resend</h2><p>This email was captured locally with zero external delivery.</p></div>',
  );
  const [text, setText] = useState('Hello from mock-resend. Captured locally.');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [templateVars, setTemplateVars] = useState('{\n  "FIRST_NAME": "Ada",\n  "WORKSPACE": "Acme Lab"\n}');
  const [scheduledAt, setScheduledAt] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const toArray = to
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Record<string, unknown> = {
      from: from.trim(),
      to: toArray,
      subject: subject.trim(),
    };

    if (selectedTemplate) {
      let parsedVars: Record<string, unknown> = {};
      try {
        parsedVars = JSON.parse(templateVars || '{}') as Record<string, unknown>;
      } catch {
        setError('Template variables must be valid JSON.');
        setSubmitting(false);
        return;
      }
      payload.template = {
        id: selectedTemplate,
        variables: parsedVars,
      };
    } else {
      payload.html = html;
      payload.text = text;
    }

    if (scheduledAt.trim()) {
      payload.scheduled_at = scheduledAt.trim();
    }

    const headers: Record<string, string> = {};
    if (idempotencyKey.trim()) {
      headers['Idempotency-Key'] = idempotencyKey.trim();
    }

    const res = await resendApiFetch<{ id?: string; message?: string }>('/emails', {
      method: 'POST',
      body: payload,
      headers,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.data?.message ?? `Request failed with HTTP ${res.status}`);
      return;
    }

    onSent();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compose-email-title"
    >
      <div className="w-full max-w-2xl bg-white border border-zinc-200 rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div>
            <h2 id="compose-email-title" className="text-base font-semibold text-zinc-950">
              Send Test Email
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Dispatches POST /emails directly to the local mock server
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-md hover:bg-zinc-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">From</label>
              <input
                type="text"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                To (comma separated)
              </label>
              <input
                type="text"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="delivered@resend.dev, bounced@resend.dev"
                required
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required={!selectedTemplate}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Template (optional)
              </label>
              <select
                value={selectedTemplate}
                onChange={(e) => setSelectedTemplate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              >
                <option value="">Custom HTML / Text</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.alias ?? t.id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTemplate ? (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Template Variables (JSON)
              </label>
              <textarea
                rows={4}
                value={templateVars}
                onChange={(e) => setTemplateVars(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-zinc-50 text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">HTML Body</label>
                <textarea
                  rows={5}
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-zinc-50 text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Plain Text</label>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Scheduled At (ISO-8601, optional)
              </label>
              <input
                type="text"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                placeholder="2026-12-07T10:00:00Z"
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Idempotency-Key (optional)
              </label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="order-1234-welcome"
                className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-white text-zinc-900 focus:outline-none focus:border-zinc-900"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-zinc-200">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span>Test sinks:</span>
              <button
                type="button"
                onClick={() => setTo('delivered@resend.dev')}
                className="underline hover:text-zinc-900"
              >
                delivered@resend.dev
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setTo('bounced@resend.dev')}
                className="underline hover:text-zinc-900"
              >
                bounced@resend.dev
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setTo('complained@resend.dev')}
                className="underline hover:text-zinc-900"
              >
                complained@resend.dev
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-md hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Sending...' : 'Send Email'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
