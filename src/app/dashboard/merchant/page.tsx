"use client";
import { Fragment, useEffect, useState } from "react";
import { Check, Copy, KeyRound, RefreshCw, TriangleAlert } from "lucide-react";
import { api } from "@/lib/types";

type KeyInfo = {
  exists: boolean;
  prefix: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
};

const fmt = (s: string | null) =>
  s ? new Date(s).toLocaleString("en-US") : "-";

/* ---------- VS Code маягийн код блок ---------- */
type Lang = "bash" | "js" | "php" | "python" | "json";

const KEYWORDS: Record<Lang, string[]> = {
  bash: ["curl"],
  js: [
    "const",
    "await",
    "async",
    "function",
    "return",
    "import",
    "from",
    "new",
  ],
  php: ["function", "return", "echo", "true", "false", "null"],
  python: ["import", "print", "True", "False", "None", "as", "with"],
  json: ["true", "false", "null"],
};

function tokenize(line: string, lang: Lang) {
  const out: { t: string; c: string }[] = [];
  const kw = new RegExp(`^(${KEYWORDS[lang].join("|")})\\b`);
  let rest = line;
  while (rest.length) {
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\s+/))) out.push({ t: m[0], c: "" });
    else if ((m = rest.match(/^(\/\/.*|#.*)/))) out.push({ t: m[0], c: "cm" });
    else if ((m = rest.match(/^"(?:[^"\\]|\\.)*"(?=\s*:)/)))
      out.push({ t: m[0], c: "pr" });
    else if (
      (m = rest.match(
        /^"(?:[^"\\]|\\.)*"|^'(?:[^'\\]|\\.)*'|^`(?:[^`\\]|\\.)*`/,
      ))
    )
      out.push({ t: m[0], c: "st" });
    else if ((m = rest.match(/^-{1,2}[A-Za-z][\w-]*/)))
      out.push({ t: m[0], c: "fl" });
    else if ((m = rest.match(/^\d+(\.\d+)?/))) out.push({ t: m[0], c: "nu" });
    else if ((m = rest.match(kw))) out.push({ t: m[0], c: "kw" });
    else if ((m = rest.match(/^\$?[A-Za-z_][\w]*/)))
      out.push({ t: m[0], c: "" });
    else {
      m = rest.match(/^./)!;
      out.push({ t: m[0], c: "" });
    }
    rest = rest.slice(m![0].length);
  }
  return out;
}

function CodeBlock({
  code,
  lang,
  file,
}: {
  code: string;
  lang: Lang;
  file: string;
}) {
  const [copied, setCopied] = useState(false);
  const lines = code.split("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="vs-window">
      <div className="vs-bar">
        <span className="vs-dots">
          <i style={{ background: "#ff5f57" }} />
          <i style={{ background: "#febc2e" }} />
          <i style={{ background: "#28c840" }} />
        </span>
        <span className="vs-file">{file}</span>
        <button type="button" className="vs-copy" onClick={copy}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Хуулсан" : "Хуулах"}
        </button>
      </div>
      <pre className="vs-pre">
        {lines.map((line, i) => (
          <div className="vs-line" key={i}>
            <span className="vs-ln">{i + 1}</span>
            <code>
              {tokenize(line, lang).map((tk, j) => (
                <Fragment key={j}>
                  {tk.c ? <span className={`vs-${tk.c}`}>{tk.t}</span> : tk.t}
                </Fragment>
              ))}
            </code>
          </div>
        ))}
      </pre>
    </div>
  );
}

export default function MerchantPage() {
  const [info, setInfo] = useState<KeyInfo | null>(null);
  const [newKey, setNewKey] = useState("");
  const [password, setPassword] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"curl" | "node" | "php" | "python">("curl");
  const base = typeof window !== "undefined" ? window.location.origin : "";
  const key = newKey || "mdp_live_XXXXXXXXXXXX";

  const load = () =>
    api<KeyInfo>("/api/merchant/key")
      .then(setInfo)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  async function getKey(regenerate: boolean) {
    if (regenerate && !confirm("Хуучин key хүчингүй болно. Үргэлжлүүлэх үү?"))
      return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ key: string }>("/api/merchant/key", {
        method: "POST",
        body: JSON.stringify({ password, regenerate }),
      });
      setNewKey(r.key);
      setPassword("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Алдаа гарлаа");
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  const samples: Record<
    typeof tab,
    { lang: Lang; file: string; code: string }
  > = {
    curl: {
      lang: "bash",
      file: "terminal",
      code: `curl -X POST ${base}/api/merchant \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 4500, "description": "Захиалга #1001", "reference": "ORDER-1001"}'`,
    },
    node: {
      lang: "js",
      file: "create-invoice.js",
      code: `const res = await fetch("${base}/api/merchant", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${key}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    amount: 4500,
    description: "Захиалга #1001",
    reference: "ORDER-1001",
  }),
});
const data = await res.json();
// data.qr_code  -> <img src="..."> дээр тавина
// data.payment_url -> төлбөрийн хуудас руу чиглүүлнэ`,
    },
    php: {
      lang: "php",
      file: "create-invoice.php",
      code: `$ch = curl_init("${base}/api/merchant");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    "Authorization: Bearer ${key}",
    "Content-Type: application/json",
  ],
  CURLOPT_POSTFIELDS => json_encode([
    "amount" => 4500,
    "description" => "Захиалга #1001",
    "reference" => "ORDER-1001",
  ]),
]);
$data = json_decode(curl_exec($ch), true);
echo $data["payment_url"];`,
    },
    python: {
      lang: "python",
      file: "create_invoice.py",
      code: `import requests

res = requests.post(
    "${base}/api/merchant",
    headers={"Authorization": "Bearer ${key}"},
    json={
        "amount": 4500,
        "description": "Захиалга #1001",
        "reference": "ORDER-1001",
    },
)
data = res.json()
print(data["payment_url"])`,
    },
  };

  const responseJson = `{
  "invoice_id": "21",
  "amount": "4500",
  "currency": "MNT",
  "description": "Захиалга #1001",
  "reference": "ORDER-1001",
  "status": "PENDING",
  "expires_at": "2026-12-09T10:00:00.000Z",
  "payment_url": "${base}/pay/21",
  "qr_code": "data:image/png;base64,iVBORw0KGgo..."
}`;

  const statusJson = `{
  "invoice_id": "21",
  "status": "PAID",
  "paid": true,
  "paid_at": "2026-12-08T10:15:00.000Z",
  "reference": "ORDER-1001"
}`;

  const cur = samples[tab];

  return (
    <div>
      <div className="page-intro">
        <div>
          <div className="eyebrow-dash">
            <span /> MERCHANT API
          </div>
          <h1>Merchant API</h1>
          <p>Өөрийн вэбсайт дээрээс QR төлбөр хүлээн авах API key.</p>
        </div>
      </div>

      <div
        className="transfer-form-panel"
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <div className="panel-title">
          <span className="panel-title-icon">
            <KeyRound size={22} />
          </span>
          <div>
            <h2>API key</h2>
            <p>
              Key солигдохгүй, хугацаа дуусахгүй. Харахын тулд нууц үгээ
              оруулна.
            </p>
          </div>
        </div>

        {info && (
          <div className="notice-line">
            {info.exists ? (
              <>
                Key: <b>{info.prefix}…</b> · Үүсгэсэн: {fmt(info.createdAt)} ·
                Сүүлд ашигласан: {fmt(info.lastUsedAt)}
              </>
            ) : (
              "Танд API key байхгүй байна."
            )}
          </div>
        )}

        {newKey ? (
          <div className="vs-keybox">
            <span className="vs-keylabel">Таны API key</span>
            <div className="vs-keyrow">
              <code>{newKey}</code>
              <button type="button" onClick={copyKey}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Хуулсан" : "Хуулах"}
              </button>
              <button type="button" onClick={() => setNewKey("")}>
                Нуух
              </button>
            </div>
          </div>
        ) : (
          <>
            <label htmlFor="mk-pass">Нууц үгээ оруулж баталгаажуулна уу</label>
            <div className="field">
              <input
                id="mk-pass"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && password && !busy)
                    void getKey(false);
                }}
              />
            </div>
          </>
        )}

        <div className="notice-line">
          <TriangleAlert size={16} /> Key-г зөвхөн өөрийн сервер дээр хадгал.
          Браузер, апп-ын кодонд бүү байрлуул.
        </div>
        {error && (
          <div className="error-alert" role="alert">
            {error}
          </div>
        )}

        {!newKey && (
          <>
            <button
              className="btn btn-primary full-btn"
              disabled={busy || !info || !password}
              onClick={() => getKey(false)}
            >
              <KeyRound size={16} />{" "}
              {busy
                ? "Шалгаж байна..."
                : info?.exists
                  ? "API key харах"
                  : "API key үүсгэх"}
            </button>
            {info?.exists && (
              <button
                className="btn full-btn"
                disabled={busy || !password}
                onClick={() => getKey(true)}
              >
                <RefreshCw size={16} /> Шинээр солих (хуучин хүчингүй болно)
              </button>
            )}
          </>
        )}
      </div>

      <div
        className="transfer-form-panel"
        style={{
          marginTop: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <h2>Ашиглах заавар</h2>

        <div className="vs-step">
          <span className="vs-num">1</span>
          <div>
            <b>Нэхэмжлэл үүсгэх</b>
            <p>
              <span className="vs-method">POST</span> <code>/api/merchant</code>
            </p>
          </div>
        </div>

        <div className="vs-tabs" role="tablist">
          {(
            [
              ["curl", "cURL"],
              ["node", "Node.js"],
              ["php", "PHP"],
              ["python", "Python"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={tab === k ? "active" : ""}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <CodeBlock code={cur.code} lang={cur.lang} file={cur.file} />

        <p className="vs-note">Хариу (201):</p>
        <CodeBlock code={responseJson} lang="json" file="response.json" />
        <p className="vs-note">
          <code>qr_code</code>-г <code>{'<img src="...">'}</code> дотор шууд
          тавина. Эсвэл худалдан авагчийг <code>payment_url</code> (манай
          төлбөрийн хуудас) руу чиглүүлнэ.
        </p>

        <div className="vs-step">
          <span className="vs-num">2</span>
          <div>
            <b>Төлөгдсөн эсэх шалгах</b>
            <p>
              <span className="vs-method get">GET</span>{" "}
              <code>/api/merchant?invoice_id=21</code> (ижил Authorization
              header)
            </p>
          </div>
        </div>
        <CodeBlock code={statusJson} lang="json" file="status.json" />
        <p className="vs-note">
          Төлөв: <code>PENDING</code>, <code>PAID</code>, <code>EXPIRED</code>,{" "}
          <code>CANCELLED</code>
        </p>
      </div>
    </div>
  );
}
