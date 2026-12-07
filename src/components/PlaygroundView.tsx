import { useMemo, useState } from 'react';
import { Play, Search } from 'lucide-react';
import { RESEND_API_ENDPOINTS, type EndpointSpec } from '../mock-server/openapi.ts';
import { DEFAULT_AUTH_TOKEN, resendApiFetch } from '../types/inspector.ts';

interface PlaygroundViewProps {
  onExecuted: () => void;
}

function methodColor(method: EndpointSpec['method']): string {
  switch (method) {
    case 'GET':
      return 'text-emerald-700';
    case 'POST':
      return 'text-blue-700';
    case 'PATCH':
      return 'text-amber-700';
    case 'DELETE':
      return 'text-red-700';
  }
}

export function PlaygroundView({ onExecuted }: PlaygroundViewProps) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<EndpointSpec>(RESEND_API_ENDPOINTS[0]);
  const [method, setMethod] = useState<string>(RESEND_API_ENDPOINTS[0].method);
  const [path, setPath] = useState<string>(RESEND_API_ENDPOINTS[0].path);
  const [token, setToken] = useState<string>(DEFAULT_AUTH_TOKEN);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [bodyText, setBodyText] = useState<string>(
    RESEND_API_ENDPOINTS[0].sampleBody ? JSON.stringify(RESEND_API_ENDPOINTS[0].sampleBody, null, 2) : '',
  );
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ status: number; durationMs: number; data: unknown } | null>(null);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = RESEND_API_ENDPOINTS.filter(
      (ep) =>
        !q ||
        ep.group.toLowerCase().includes(q) ||
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q),
    );
    const map = new Map<string, EndpointSpec[]>();
    for (const ep of filtered) {
      const list = map.get(ep.group) ?? [];
      list.push(ep);
      map.set(ep.group, list);
    }
    return Array.from(map.entries());
  }, [search]);

  function selectEndpoint(ep: EndpointSpec) {
    setSelected(ep);
    setMethod(ep.method);
    setPath(ep.path);
    setBodyText(ep.sampleBody ? JSON.stringify(ep.sampleBody, null, 2) : '');
    setResult(null);
  }

  async function executeRequest() {
    setRunning(true);
    let parsedBody: unknown = undefined;
    if (method !== 'GET' && method !== 'DELETE' && bodyText.trim()) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        setResult({
          status: 400,
          durationMs: 0,
          data: { error: 'Request body must be valid JSON' },
        });
        setRunning(false);
        return;
      }
    }

    const headers: Record<string, string> = {};
    if (idempotencyKey.trim()) {
      headers['Idempotency-Key'] = idempotencyKey.trim();
    }

    const res = await resendApiFetch(path, {
      method,
      body: parsedBody,
      token,
      headers,
    });
    setResult({ status: res.status, durationMs: res.durationMs, data: res.data });
    setRunning(false);
    onExecuted();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 border border-zinc-200 rounded-lg bg-white overflow-hidden min-h-[640px]">
      {/* Left Endpoint Directory */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col max-h-[720px]">
        <div className="p-3 border-b border-zinc-200">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${RESEND_API_ENDPOINTS.length} endpoints...`}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-zinc-200 rounded-md focus:outline-none focus:border-zinc-900"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
          {grouped.map(([group, eps]) => (
            <div key={group} className="py-2">
              <div className="px-3 py-1 text-xs font-semibold text-zinc-500">{group}</div>
              <div>
                {eps.map((ep) => {
                  const active = selected.id === ep.id;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => selectEndpoint(ep)}
                      className={`w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs transition-colors ${
                        active ? 'bg-zinc-100 text-zinc-950 font-medium' : 'hover:bg-zinc-50 text-zinc-700'
                      }`}
                    >
                      <span className={`font-mono font-semibold w-12 shrink-0 ${methodColor(ep.method)}`}>
                        {ep.method}
                      </span>
                      <span className="font-mono truncate">{ep.path}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Request Runner */}
      <div className="lg:col-span-8 flex flex-col">
        <div className="p-5 border-b border-zinc-200 space-y-4">
          <div>
            <div className="text-xs text-zinc-500">{selected.group}</div>
            <h3 className="text-base font-semibold text-zinc-950 mt-0.5">{selected.summary}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="px-3 py-2 text-xs font-mono font-semibold border border-zinc-200 rounded-md bg-zinc-50"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              type="text"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 text-xs font-mono border border-zinc-200 rounded-md focus:outline-none focus:border-zinc-900"
            />
            <button
              type="button"
              onClick={executeRequest}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-md hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running...' : 'Send Request'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Bearer Token (Authorization)</label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 mb-1">Idempotency-Key (optional)</label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="e.g. req-idem-001"
                className="w-full px-3 py-1.5 text-xs font-mono border border-zinc-200 rounded-md"
              />
            </div>
          </div>

          {(method === 'POST' || method === 'PATCH') && (
            <div>
              <label className="block text-xs text-zinc-500 mb-1">JSON Request Body</label>
              <textarea
                rows={7}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="{}"
                className="w-full p-3 text-xs font-mono border border-zinc-200 rounded-md bg-zinc-50 focus:outline-none focus:border-zinc-900"
              />
            </div>
          )}
        </div>

        {/* Response Output */}
        <div className="flex-1 p-5 bg-zinc-50/40 overflow-auto">
          {!result ? (
            <div className="text-xs text-zinc-500">
              Click <strong>Send Request</strong> to execute this operation against the running{' '}
              <code className="font-mono">mock-resend</code> server.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span
                  className={`font-mono font-semibold ${
                    result.status >= 200 && result.status < 300 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  HTTP {result.status}
                </span>
                <span className="text-zinc-400">·</span>
                <span className="font-mono text-zinc-600">{result.durationMs} ms</span>
              </div>
              <pre className="p-4 bg-zinc-950 text-zinc-100 rounded-md text-xs font-mono overflow-x-auto">
                {JSON.stringify(result.data, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
