"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { Button, Modal } from "@/shared/components";
import { normalizeOAuthImport } from "@/shared/utils/oauthJson.js";

export default function OAuthJsonModal({ isOpen, provider, mode, onClose, onSuccess }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const reset = () => {
    setText(""); setError(""); setResult(null); setBusy(false);
  };

  const close = () => { if (!busy) { reset(); onClose(); } };

  const readFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try { setText(await file.text()); setError(""); } catch { setError("Could not read JSON file"); }
  };

  const exportJson = async () => {
    if (provider === "codex") {
      const choice = window.prompt("Export format: type 'codex' for native Codex format, or '9router' for 9Router format", "9router");
      if (choice === null) return;
      if (choice.trim().toLowerCase() === "codex") {
        const response = await fetch("/api/oauth/codex/export", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Export failed");
        download(data.accounts || [], "9router-codex-accounts.json");
        return;
      }
    }
    const response = await fetch(`/api/oauth/${encodeURIComponent(provider)}/backup`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Export failed");
    download(data, `9router-${provider}-oauth.json`);
  };

  const download = (value, filename) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  };

  const submit = async () => {
    setError(""); setResult(null);
    let payload;
    try { payload = JSON.parse(text); } catch (e) { setError(`Invalid JSON: ${e.message}`); return; }
    try {
      normalizeOAuthImport(payload, provider);
      setBusy(true);
      const response = await fetch(`/api/oauth/${encodeURIComponent(provider)}/backup/import`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import failed");
      setResult(data); if (data.success > 0) onSuccess?.();
    } catch (e) { setError(e.message || "Import failed"); } finally { setBusy(false); }
  };

  if (mode === "export") return (
    <Modal isOpen={isOpen} title="Export OAuth JSON" onClose={close}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">Export OAuth connections saved for this provider.</p>
        <Button onClick={async () => { try { await exportJson(); close(); } catch (e) { setError(e.message); } }}>Export JSON</Button>
        {error && <p className="text-xs text-red-500">{error}</p>}
        <Button onClick={close} variant="ghost">Cancel</Button>
      </div>
    </Modal>
  );

  return (
    <Modal isOpen={isOpen} title="Import OAuth JSON" onClose={close}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-text-muted">Paste a 9Router OAuth backup. Codex also accepts native Codex account JSON.</p>
        <textarea className="min-h-[220px] w-full rounded border border-accent/30 bg-sidebar p-2 text-sm font-mono" value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        <input ref={inputRef} type="file" accept=".json,application/json" className="hidden" onChange={readFile} />
        <Button variant="secondary" icon="upload_file" onClick={() => inputRef.current?.click()} disabled={busy}>Choose JSON File</Button>
        {error && <p className="text-xs text-red-500 break-words">{error}</p>}
        {result && <p className="text-sm text-green-600">✓ {result.success} imported{result.failed ? `, ${result.failed} failed` : ""}</p>}
        <div className="flex gap-2"><Button onClick={submit} fullWidth disabled={busy || !text.trim()}>{busy ? "Importing..." : "Import All"}</Button><Button onClick={close} variant="ghost" fullWidth disabled={busy}>Close</Button></div>
      </div>
    </Modal>
  );
}

OAuthJsonModal.propTypes = { isOpen: PropTypes.bool.isRequired, provider: PropTypes.string.isRequired, mode: PropTypes.oneOf(["import", "export"]).isRequired, onClose: PropTypes.func.isRequired, onSuccess: PropTypes.func };
