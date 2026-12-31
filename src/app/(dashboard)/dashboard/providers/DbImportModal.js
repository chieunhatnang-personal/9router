"use client";

import { useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Button, Modal } from "@/shared/components";

const RUNTIME_KEYS = /^(modelLock_|lastError|lastErrorAt|errorCode|backoffLevel|rateLimitedUntil|consecutiveUseCount|lastUsedAt|testStatus|updatedAt|createdAt|id$)/;

function fingerprint(connection) {
  const psd = connection.providerSpecificData || {};
  if (connection.apiKey) return `${connection.provider}|key|${connection.apiKey}|${psd.baseUrl || ""}`;
  return `${connection.provider}|oauth|${connection.email || ""}|${psd.chatgptAccountId || psd.username || psd.accountId || connection.refreshToken || connection.accessToken || ""}`;
}

function cleanConnection(source) {
  const connection = {};
  for (const [key, value] of Object.entries(source || {})) {
    if (!RUNTIME_KEYS.test(key) && value !== undefined && value !== null && value !== "") connection[key] = value;
  }
  return { ...connection, isActive: true, testStatus: "unknown" };
}

function formatQuota(data) {
  if (!data) return "Quota not fetched";
  if (data.error || data.message) return data.error || data.message;
  const quotaSource = data.quotas;
  const quotas = Array.isArray(quotaSource)
    ? quotaSource
    : quotaSource && typeof quotaSource === "object"
      ? Object.entries(quotaSource).map(([name, quota]) => ({ name, ...(quota || {}) }))
      : [];
  if (!quotas.length) return "Quota unavailable";
  return quotas.slice(0, 2).map((quota) => {
    const label = quota.name || quota.label || "Quota";
    const remaining = quota.remainingPercentage ?? quota.remaining;
    const percent = typeof remaining === "number" ? `${Math.round(remaining)}% left` : "available";
    // Use a locale-independent value; browser locale/timezone can differ from SSR.
    const reset = quota.resetAt ? ` · reset ${new Date(quota.resetAt).toISOString()}` : "";
    return `${label}: ${percent}${reset}`;
  }).join(" | ");
}

export default function DbImportModal({ isOpen, onClose, onImported }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState({});
  const inputRef = useRef(null);

  const selectedCount = rows.filter((row) => row.selected).length;
  const groups = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      if (!map.has(row.provider)) map.set(row.provider, []);
      map.get(row.provider).push(row);
    }
    return [...map.entries()];
  }, [rows]);

  const readFiles = async (files) => {
    setError("");
    const next = [];
    for (const file of [...files]) {
      try {
        const payload = JSON.parse(await file.text());
        for (const connection of payload.providerConnections || []) {
          if (!connection.provider) continue;
          next.push({
            key: `${file.name}:${connection.id || Math.random()}`,
            source: file.name,
            provider: connection.provider,
            connection: cleanConnection(connection),
            selected: true,
            duplicate: false,
            usage: null,
          });
        }
      } catch (e) {
        setError(`${file.name}: ${e.message || "Invalid JSON"}`);
      }
    }
    const seen = new Map();
    for (const row of next) {
      const fp = fingerprint(row.connection);
      if (seen.has(fp)) {
        row.duplicate = true;
        row.selected = false;
        seen.get(fp).duplicate = true;
      } else seen.set(fp, row);
    }
    setRows((prev) => [...prev, ...next]);
    if (next.length) {
      fetch("/api/providers/import-db-connections/preview-quota", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connections: next.map((row) => row.connection) }),
      }).then((response) => response.json()).then((data) => {
        if (!Array.isArray(data.results)) return;
        setUsage((prev) => Object.fromEntries(data.results.map((item) => [next[item.index]?.key, item.quota || { error: item.error || "Quota unavailable" }]).filter(([key]) => key)));
        setRows((prev) => prev.map((row) => {
          const item = data.results.find((result) => result.index === next.findIndex((candidate) => candidate.key === row.key));
          return item?.connection ? { ...row, connection: item.connection } : row;
        }));
      }).catch(() => {});
    }
  };

  const toggleProvider = (provider, checked) => setRows((prev) => prev.map((row) => row.provider === provider ? { ...row, selected: checked } : row));
  const clear = () => { if (!busy) { setRows([]); setError(""); setUsage({}); onClose(); } };

  const importSelected = async () => {
    const selected = rows.filter((row) => row.selected);
    if (!selected.length) { setError("Select at least one connection to import"); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/providers/import-db-connections", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replaceExisting, connections: selected.map((row) => row.connection) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import failed");
      const selectedRows = rows.filter((row) => row.selected);
      const imported = data.results?.filter((item) => item.ok && item.id) || [];
      const testResults = [];

      // Use the same one-by-one connection test as the provider detail page.
      // The test route persists testStatus, so the provider index can update
      // its active/error counters after the import.
      for (const item of imported) {
        try {
          const testResponse = await fetch(`/api/providers/${item.id}/test`, { method: "POST" });
          const testData = await testResponse.json();
          testResults.push({ id: item.id, valid: testResponse.ok && !!testData.valid, error: testData.error || null });
        } catch (testError) {
          testResults.push({ id: item.id, valid: false, error: testError.message || "Connection test failed" });
        }
      }

      onImported?.({ ...data, testResults });
      const usageEntries = await Promise.all(imported.map(async (item) => {
        const row = selectedRows[item.index];
        try { const res = await fetch(`/api/usage/${item.id}?force=1`); return [row?.key || item.id, await res.json()]; }
        catch { return [row?.key || item.id, { error: "Usage unavailable" }]; }
      }));
      setUsage(Object.fromEntries(usageEntries));
      const passed = testResults.filter((item) => item.valid).length;
      const failedTests = testResults.length - passed;
      setError(`Imported ${data.success} connection(s)${data.failed ? `, ${data.failed} failed` : ""}. Tested ${testResults.length}: ${passed} active${failedTests ? `, ${failedTests} failed` : ""}.`);
    } catch (e) { setError(e.message || "Import failed"); } finally { setBusy(false); }
  };

  return <Modal isOpen={isOpen} title="Import from DB" onClose={clear} size="xl">
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={inputRef} type="file" accept=".json,application/json" multiple className="hidden" onChange={(e) => { readFiles(e.target.files); e.target.value = ""; }} />
        <Button icon="upload_file" onClick={() => inputRef.current?.click()}>Choose backup files</Button>
        <label className="flex items-center gap-2 text-sm text-text-muted"><input type="checkbox" checked={replaceExisting} onChange={(e) => setReplaceExisting(e.target.checked)} /> Replace existing</label>
      </div>
      {error && <p className="text-xs text-amber-600 dark:text-amber-400">{error}</p>}
      <div className="max-h-[52vh] overflow-y-auto rounded border border-border">
        {!rows.length ? <p className="p-6 text-center text-sm text-text-muted">Choose one or more full 9Router database backup JSON files.</p> : groups.map(([provider, items]) => <section key={provider} className="border-b border-border last:border-b-0">
          <label className="flex items-center gap-2 bg-surface/50 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={items.every((row) => row.selected)} onChange={(e) => toggleProvider(provider, e.target.checked)} />{provider} <span className="text-xs font-normal text-text-muted">({items.length})</span></label>
          {items.map((row) => <label key={row.key} className={`flex cursor-pointer items-start gap-2 px-4 py-2 text-xs hover:bg-surface/50 ${row.duplicate ? "opacity-60" : ""}`}>
            <input type="checkbox" checked={row.selected} onChange={(e) => setRows((prev) => prev.map((item) => item.key === row.key ? { ...item, selected: e.target.checked } : item))} />
            <span className="min-w-0 flex-1"><strong>{row.connection.name || row.connection.email || "Unnamed connection"}</strong><span className="ml-2 text-text-muted">{row.connection.email || row.connection.authType} · {row.source}</span><span className="block text-text-muted">{row.duplicate ? "Duplicate detected" : "New connection"}{usage[row.key] ? ` · ${formatQuota(usage[row.key])}` : ""}</span></span>
          </label>)}
        </section>)}
      </div>
      <div className="flex gap-2"><Button fullWidth onClick={importSelected} disabled={busy || !selectedCount}>{busy ? "Importing..." : `Import selected (${selectedCount})`}</Button><Button fullWidth variant="ghost" onClick={clear} disabled={busy}>Close</Button></div>
    </div>
  </Modal>;
}

DbImportModal.propTypes = { isOpen: PropTypes.bool.isRequired, onClose: PropTypes.func.isRequired, onImported: PropTypes.func };
