import { useState, type FormEvent } from 'react';
import { Plus, Trash2, CheckCircle2, Send, Copy } from 'lucide-react';
import { resendApiFetch, type MockState } from '../types/inspector.ts';

interface ResourcesViewProps {
  state: MockState;
  onRefresh: () => void;
}

type ResourceTab =
  | 'domains'
  | 'api-keys'
  | 'contacts'
  | 'audiences'
  | 'templates'
  | 'broadcasts';

export function ResourcesView({ state, onRefresh }: ResourcesViewProps) {
  const [tab, setTab] = useState<ResourceTab>('domains');
  const [notice, setNotice] = useState<string | null>(null);

  // Quick create form states
  const [newDomain, setNewDomain] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newAudienceName, setNewAudienceName] = useState('');
  const [newSegmentName, setNewSegmentName] = useState('');
  const [newTopicName, setNewTopicName] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateAlias, setNewTemplateAlias] = useState('');
  const [newTemplateHtml, setNewTemplateHtml] = useState('<p>Hello {{{NAME}}}, welcome aboard!</p>');
  const [newBroadcastSubject, setNewBroadcastSubject] = useState('');

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  }

  async function handleCreateDomain(e: FormEvent) {
    e.preventDefault();
    if (!newDomain.trim()) return;
    const res = await resendApiFetch('/domains', {
      method: 'POST',
      body: { name: newDomain.trim(), region: 'us-east-1' },
    });
    if (res.ok) {
      setNewDomain('');
      flash(`Domain created`);
      onRefresh();
    }
  }

  async function handleVerifyDomain(id: string) {
    const res = await resendApiFetch(`/domains/${id}/verify`, { method: 'POST' });
    if (res.ok) {
      flash('Domain verified');
      onRefresh();
    }
  }

  async function handleDelete(path: string, label: string) {
    const res = await resendApiFetch(path, { method: 'DELETE' });
    if (res.ok) {
      flash(`Deleted ${label}`);
      onRefresh();
    }
  }

  async function handleCreateApiKey(e: FormEvent) {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    const res = await resendApiFetch<{ token?: string }>('/api-keys', {
      method: 'POST',
      body: { name: newKeyName.trim(), permission: 'full_access' },
    });
    if (res.ok) {
      setNewKeyName('');
      setCreatedToken(res.data?.token ?? null);
      flash('API key created');
      onRefresh();
    }
  }

  async function handleCreateContact(e: FormEvent) {
    e.preventDefault();
    if (!newContactEmail.trim()) return;
    const [first_name, ...rest] = newContactName.trim().split(/\s+/);
    const res = await resendApiFetch('/contacts', {
      method: 'POST',
      body: {
        email: newContactEmail.trim(),
        first_name: first_name || null,
        last_name: rest.join(' ') || null,
        audience_id: state.audiences[0]?.id ?? null,
      },
    });
    if (res.ok) {
      setNewContactEmail('');
      setNewContactName('');
      flash('Contact added');
      onRefresh();
    }
  }

  async function handleToggleUnsubscribe(id: string, current: boolean) {
    await resendApiFetch(`/contacts/${id}`, {
      method: 'PATCH',
      body: { unsubscribed: !current },
    });
    onRefresh();
  }

  async function handleCreateAudience(e: FormEvent) {
    e.preventDefault();
    if (!newAudienceName.trim()) return;
    await resendApiFetch('/audiences', { method: 'POST', body: { name: newAudienceName.trim() } });
    setNewAudienceName('');
    flash('Audience created');
    onRefresh();
  }

  async function handleCreateSegment(e: FormEvent) {
    e.preventDefault();
    if (!newSegmentName.trim()) return;
    await resendApiFetch('/segments', { method: 'POST', body: { name: newSegmentName.trim() } });
    setNewSegmentName('');
    flash('Segment created');
    onRefresh();
  }

  async function handleCreateTopic(e: FormEvent) {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    await resendApiFetch('/topics', {
      method: 'POST',
      body: { name: newTopicName.trim(), default_subscription: 'opt_in', visibility: 'public' },
    });
    setNewTopicName('');
    flash('Topic created');
    onRefresh();
  }

  async function handleCreateTemplate(e: FormEvent) {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    const res = await resendApiFetch('/templates', {
      method: 'POST',
      body: {
        name: newTemplateName.trim(),
        alias: newTemplateAlias.trim() || null,
        from: 'Acme <onboarding@acme.dev>',
        subject: `${newTemplateName.trim()} — {{{NAME}}}`,
        html: newTemplateHtml,
        variables: [{ key: 'NAME', type: 'string', fallbackValue: 'Developer' }],
      },
    });
    if (res.ok) {
      setNewTemplateName('');
      setNewTemplateAlias('');
      flash('Template created');
      onRefresh();
    }
  }

  async function handlePublishTemplate(id: string) {
    await resendApiFetch(`/templates/${id}/publish`, { method: 'POST' });
    flash('Template published');
    onRefresh();
  }

  async function handleCreateBroadcast(e: FormEvent) {
    e.preventDefault();
    if (!newBroadcastSubject.trim()) return;
    await resendApiFetch('/broadcasts', {
      method: 'POST',
      body: {
        name: newBroadcastSubject.trim(),
        audience_id: state.audiences[0]?.id ?? null,
        from: 'Acme <updates@acme.dev>',
        subject: newBroadcastSubject.trim(),
        html: `<p>${newBroadcastSubject.trim()}</p>`,
      },
    });
    setNewBroadcastSubject('');
    flash('Draft broadcast created');
    onRefresh();
  }

  async function handleSendBroadcast(id: string) {
    await resendApiFetch(`/broadcasts/${id}/send`, { method: 'POST', body: {} });
    flash('Broadcast sent to subscribed contacts (emails captured in Inbox)');
    onRefresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg overflow-x-auto">
          {(
            [
              ['domains', `Domains (${state.domains.length})`],
              ['api-keys', `API Keys (${state.apiKeys.length})`],
              ['contacts', `Contacts & Properties (${state.contacts.length})`],
              ['audiences', `Audiences, Segments & Topics`],
              ['templates', `Templates (${state.templates.length})`],
              ['broadcasts', `Broadcasts (${state.broadcasts.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2 text-xs text-zinc-800 bg-zinc-100 border border-zinc-200 rounded-md">
          {notice}
        </div>
      )}

      {/* DOMAINS */}
      {tab === 'domains' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateDomain} className="flex items-center gap-2">
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="Add domain (e.g. mail.myapp.dev)"
              className="px-3 py-2 text-xs border border-zinc-200 rounded-md bg-white w-72 focus:outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Domain
            </button>
          </form>

          <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-200">
            {state.domains.map((d) => (
              <div key={d.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-zinc-950">{d.name}</span>
                      <span className="text-xs font-mono text-zinc-400">{d.id}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-zinc-500 mt-1">
                      <span
                        className={
                          d.status === 'verified' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'
                        }
                      >
                        Status: {d.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Region: {d.region}</span>
                      <span aria-hidden="true">·</span>
                      <span>TLS: {d.tls}</span>
                      <span aria-hidden="true">·</span>
                      <span>Receiving: {d.capabilities.receiving}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {d.status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => handleVerifyDomain(d.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 border border-zinc-200 rounded-md hover:bg-zinc-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Verify DNS
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(`/domains/${d.id}`, d.name)}
                      className="p-1.5 text-zinc-400 hover:text-red-600 rounded"
                      aria-label={`Delete ${d.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500">
                        <th className="py-1.5 pr-4 font-medium">Type</th>
                        <th className="py-1.5 pr-4 font-medium">Record</th>
                        <th className="py-1.5 pr-4 font-medium">Host</th>
                        <th className="py-1.5 pr-4 font-medium">Value</th>
                        <th className="py-1.5 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 font-mono">
                      {d.records.map((rec, i) => (
                        <tr key={i} className="text-zinc-700">
                          <td className="py-1.5 pr-4">{rec.type}</td>
                          <td className="py-1.5 pr-4 font-sans">{rec.record}</td>
                          <td className="py-1.5 pr-4">{rec.name}</td>
                          <td className="py-1.5 pr-4 max-w-md truncate">{rec.value}</td>
                          <td
                            className={`py-1.5 text-right font-sans font-medium ${
                              rec.status === 'verified' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {rec.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* API KEYS */}
      {tab === 'api-keys' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateApiKey} className="flex items-center gap-2">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key name (e.g. Staging Backend)"
              className="px-3 py-2 text-xs border border-zinc-200 rounded-md bg-white w-72 focus:outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Create API Key
            </button>
          </form>

          {createdToken && (
            <div className="flex items-center justify-between px-4 py-3 bg-zinc-950 text-zinc-100 rounded-md text-xs">
              <div>
                <span className="text-zinc-400 mr-2">Generated token:</span>
                <code className="font-mono">{createdToken}</code>
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(createdToken)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 rounded text-xs"
              >
                <Copy className="w-3 h-3" />
                Copy
              </button>
            </div>
          )}

          <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Key ID</th>
                  <th className="py-2.5 px-4 font-medium">Prefix</th>
                  <th className="py-2.5 px-4 font-medium">Permission</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {state.apiKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-medium text-zinc-950">{k.name}</td>
                    <td className="py-2.5 px-4 font-mono text-zinc-500">{k.id}</td>
                    <td className="py-2.5 px-4 font-mono text-zinc-700">{k.token_prefix}...</td>
                    <td className="py-2.5 px-4 text-zinc-600">{k.permission}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(`/api-keys/${k.id}`, k.name)}
                        className="text-zinc-400 hover:text-red-600 p-1"
                        aria-label={`Delete ${k.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONTACTS & CONTACT PROPERTIES */}
      {tab === 'contacts' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateContact} className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              value={newContactEmail}
              onChange={(e) => setNewContactEmail(e.target.value)}
              placeholder="Email address"
              required
              className="px-3 py-2 text-xs border border-zinc-200 rounded-md bg-white w-60 focus:outline-none focus:border-zinc-900"
            />
            <input
              type="text"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              placeholder="Full name (optional)"
              className="px-3 py-2 text-xs border border-zinc-200 rounded-md bg-white w-48 focus:outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Contact
            </button>
          </form>

          <div className="border border-zinc-200 rounded-lg bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-zinc-500">
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Properties</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {state.contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-medium text-zinc-950">{c.email}</td>
                    <td className="py-2.5 px-4 text-zinc-700">
                      {[c.first_name, c.last_name].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleUnsubscribe(c.id, c.unsubscribed)}
                        className={`font-medium underline-offset-2 hover:underline ${
                          c.unsubscribed ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {c.unsubscribed ? 'Unsubscribed' : 'Subscribed'}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-zinc-600">
                      {Object.keys(c.properties).length > 0 ? JSON.stringify(c.properties) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(`/contacts/${c.id}`, c.email)}
                        className="text-zinc-400 hover:text-red-600 p-1"
                        aria-label={`Delete ${c.email}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-zinc-900 mb-2">
              Contact Properties ({state.contactProperties.length})
            </h3>
            <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-100">
              {state.contactProperties.map((p) => (
                <div key={p.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-medium text-zinc-950">{p.key}</span>
                    <span className="text-zinc-500">{p.type}</span>
                    <span className="text-zinc-400">Fallback: {String(p.fallback_value ?? 'null')}</span>
                  </div>
                  <span className="font-mono text-zinc-400">{p.id}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* AUDIENCES, SEGMENTS & TOPICS */}
      {tab === 'audiences' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="border border-zinc-200 rounded-lg bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-950">Audiences ({state.audiences.length})</h3>
            <form onSubmit={handleCreateAudience} className="flex gap-2">
              <input
                type="text"
                value={newAudienceName}
                onChange={(e) => setNewAudienceName(e.target.value)}
                placeholder="New audience..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-200 rounded-md"
              />
              <button type="submit" className="px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-md">
                Add
              </button>
            </form>
            <div className="divide-y divide-zinc-100">
              {state.audiences.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-zinc-900">{a.name}</div>
                    <div className="font-mono text-zinc-400">{a.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(`/audiences/${a.id}`, a.name)}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-zinc-200 rounded-lg bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-950">Segments ({state.segments.length})</h3>
            <form onSubmit={handleCreateSegment} className="flex gap-2">
              <input
                type="text"
                value={newSegmentName}
                onChange={(e) => setNewSegmentName(e.target.value)}
                placeholder="New segment..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-200 rounded-md"
              />
              <button type="submit" className="px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-md">
                Add
              </button>
            </form>
            <div className="divide-y divide-zinc-100">
              {state.segments.map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-zinc-900">{s.name}</div>
                    <div className="font-mono text-zinc-400">{s.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(`/segments/${s.id}`, s.name)}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-zinc-200 rounded-lg bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-zinc-950">Topics ({state.topics.length})</h3>
            <form onSubmit={handleCreateTopic} className="flex gap-2">
              <input
                type="text"
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="New topic..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-200 rounded-md"
              />
              <button type="submit" className="px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-md">
                Add
              </button>
            </form>
            <div className="divide-y divide-zinc-100">
              {state.topics.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-zinc-900">{t.name}</div>
                    <div className="text-zinc-500">
                      {t.visibility} · {t.default_subscription}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(`/topics/${t.id}`, t.name)}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TEMPLATES */}
      {tab === 'templates' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateTemplate} className="p-4 border border-zinc-200 rounded-lg bg-white space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Template name (e.g. Password Reset)"
                required
                className="px-3 py-2 text-xs border border-zinc-200 rounded-md"
              />
              <input
                type="text"
                value={newTemplateAlias}
                onChange={(e) => setNewTemplateAlias(e.target.value)}
                placeholder="Alias (e.g. password-reset)"
                className="px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md"
              />
            </div>
            <textarea
              rows={2}
              value={newTemplateHtml}
              onChange={(e) => setNewTemplateHtml(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md bg-zinc-50"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Template
            </button>
          </form>

          <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-200">
            {state.templates.map((tpl) => (
              <div key={tpl.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-950">{tpl.name}</span>
                    {tpl.alias && <code className="text-xs font-mono text-zinc-500">/{tpl.alias}</code>}
                  </div>
                  <div className="text-xs text-zinc-500 mt-1">
                    <span className={tpl.status === 'published' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                      {tpl.status}
                    </span>
                    <span className="mx-2">·</span>
                    <span className="font-mono">{tpl.id}</span>
                    <span className="mx-2">·</span>
                    <span>Subject: {tpl.subject}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {tpl.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => handlePublishTemplate(tpl.id)}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-900 border border-zinc-200 rounded-md hover:bg-zinc-50"
                    >
                      Publish
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(`/templates/${tpl.id}`, tpl.name)}
                    className="p-1.5 text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BROADCASTS */}
      {tab === 'broadcasts' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateBroadcast} className="flex items-center gap-2">
            <input
              type="text"
              value={newBroadcastSubject}
              onChange={(e) => setNewBroadcastSubject(e.target.value)}
              placeholder="Broadcast subject (e.g. Monthly Release Notes)"
              className="px-3 py-2 text-xs border border-zinc-200 rounded-md bg-white w-80 focus:outline-none focus:border-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Draft
            </button>
          </form>

          <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-200">
            {state.broadcasts.map((b) => (
              <div key={b.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-zinc-950">{b.subject}</div>
                  <div className="text-xs text-zinc-500 mt-1 tabular-nums">
                    <span className={b.status === 'sent' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                      {b.status}
                    </span>
                    <span className="mx-2">·</span>
                    <span className="font-mono">{b.id}</span>
                    <span className="mx-2">·</span>
                    <span>Recipients: {b.recipients.length}</span>
                    <span className="mx-2">·</span>
                    <span>From: {b.from}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {b.status === 'draft' && (
                    <button
                      type="button"
                      onClick={() => handleSendBroadcast(b.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Broadcast
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(`/broadcasts/${b.id}`, b.subject)}
                    className="p-1.5 text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
