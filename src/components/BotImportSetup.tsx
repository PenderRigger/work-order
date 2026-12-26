"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type BotSetup = {
  endpoint: string;
  token: string;
  envTokenConfigured: boolean;
  exampleCurl: string;
};

export function BotImportSetup({ collapsible = false }: { collapsible?: boolean }) {
  const [setup, setSetup] = useState<BotSetup | null>(null);
  const [open, setOpen] = useState(!collapsible);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setSetup(await api<BotSetup>("/api/recordings/bot-setup"));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(""), 1400);
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 style={{ margin: 0 }}>Bot Import Setup</h3>
        {collapsible ? (
          <button className="btn ghost small" type="button" onClick={() => setOpen((value) => !value)}>
            {open ? "Hide" : "Show"}
          </button>
        ) : null}
      </div>
      {open ? (
        <>
          <p className="muted">
            A bot can post recordings and transcripts to this endpoint with the shop token. New imports without a customer wait in Inbox for Jake to assign.
          </p>
          {error ? <p className="login-error">{error}</p> : null}
          {setup ? (
            <>
              <div className="field">
                <label>Import endpoint</label>
                <input readOnly value={setup.endpoint} />
              </div>
              <div className="field">
                <label>Bot API token</label>
                <input readOnly value={setup.token} />
              </div>
              {setup.envTokenConfigured ? (
                <p className="muted">`BOT_IMPORT_TOKEN` is also accepted on this server.</p>
              ) : null}
              <div className="field">
                <label>Example request</label>
                <textarea readOnly value={setup.exampleCurl} />
              </div>
              <div className="row">
                <button className="btn gold small" type="button" onClick={() => copy("endpoint", setup.endpoint)}>
                  {copied === "endpoint" ? "Copied" : "Copy endpoint"}
                </button>
                <button className="btn ghost small" type="button" onClick={() => copy("token", setup.token)}>
                  {copied === "token" ? "Copied" : "Copy token"}
                </button>
                <button className="btn ghost small" type="button" onClick={() => copy("curl", setup.exampleCurl)}>
                  {copied === "curl" ? "Copied" : "Copy example"}
                </button>
                <button
                  className="btn danger small"
                  type="button"
                  onClick={async () => {
                    if (!confirm("Regenerate the bot token? Existing bots will need the new token.")) return;
                    setSetup(await api<BotSetup>("/api/recordings/bot-setup", { method: "POST" }));
                  }}
                >
                  Regenerate token
                </button>
              </div>
            </>
          ) : (
            <p className="muted">Loading bot setup…</p>
          )}
        </>
      ) : null}
    </div>
  );
}
