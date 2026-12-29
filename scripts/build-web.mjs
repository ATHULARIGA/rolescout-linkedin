import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function walkFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results.sort();
}

function createZipFromDir(sourceDir, outZipPath) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const files = walkFiles(sourceDir);

  for (const fullPath of files) {
    const relName = relative(sourceDir, fullPath).replace(/\\/g, '/');
    const nameBuf = Buffer.from(relName, 'utf8');
    const raw = readFileSync(fullPath);
    const comp = deflateRawSync(raw, { level: 9 });
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(comp.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localChunks.push(localHeader, nameBuf, comp);

    const cdHeader = Buffer.alloc(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(0x0800, 8);
    cdHeader.writeUInt16LE(8, 10);
    cdHeader.writeUInt32LE(checksum, 16);
    cdHeader.writeUInt32LE(comp.length, 20);
    cdHeader.writeUInt32LE(raw.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt32LE(offset, 42);

    centralChunks.push(cdHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + comp.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  writeFileSync(outZipPath, Buffer.concat([...localChunks, centralDir, eocd]));
}

const root = process.cwd();
const distDir = resolve(root, 'dist');
const webDir = resolve(root, 'web-dist');

if (!existsSync(distDir)) {
  throw new Error('dist/ not found. Run "npm run build" first.');
}

// Move the full standalone web app to /app.html so / can be the simple zip download + setup page.
const builtHtml = resolve(webDir, 'web.html');
const appHtml = resolve(webDir, 'app.html');
if (existsSync(builtHtml)) {
  renameSync(builtHtml, appHtml);
}

// Copy icons into web-dist/icons.
const iconsSrc = resolve(root, 'public/icons');
if (existsSync(iconsSrc)) {
  cpSync(iconsSrc, resolve(webDir, 'icons'), { recursive: true });
}

// Package the latest Manifest V3 extension build (dist/) into a downloadable zip.
const zipName = 'rolescout-extension.zip';
const zipPath = resolve(webDir, zipName);
createZipFromDir(distDir, zipPath);
const zipKb = Math.round(statSync(zipPath).size / 1024);

const downloadPageHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#1d5fd6" />
    <link rel="icon" type="image/png" href="./icons/icon-32.png" />
    <title>Download RoleScout for LinkedIn</title>
    <style>
      :root {
        --bg: #f3f6fb;
        --card: #ffffff;
        --border: #e2e8f0;
        --text: #0f172a;
        --muted: #475569;
        --blue: #1d5fd6;
        --blue-dark: #174db0;
        --green: #107c41;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px 16px;
        background:
          radial-gradient(760px 360px at 15% 0%, rgba(29, 95, 214, 0.11), transparent 60%),
          radial-gradient(640px 340px at 85% 100%, rgba(16, 124, 65, 0.08), transparent 55%),
          var(--bg);
        color: var(--text);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .card {
        width: 100%;
        max-width: 560px;
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 20px;
        padding: 32px 28px 26px;
        box-shadow: 0 18px 46px rgba(15, 23, 42, 0.09);
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 18px;
      }
      .brand img {
        width: 44px;
        height: 44px;
        border-radius: 11px;
        box-shadow: 0 6px 14px rgba(29, 95, 214, 0.25);
      }
      .brand-name {
        font-size: 17px;
        font-weight: 800;
        color: var(--blue);
        letter-spacing: -0.02em;
      }
      .brand-sub {
        font-size: 12px;
        color: #64748b;
        margin-top: 1px;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 28px;
        line-height: 1.15;
        letter-spacing: -0.03em;
      }
      .lead {
        margin: 0 0 22px;
        font-size: 15px;
        line-height: 1.55;
        color: var(--muted);
      }
      .download-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        width: 100%;
        border-radius: 12px;
        background: var(--blue);
        color: #fff;
        text-decoration: none;
        padding: 15px 20px;
        font-size: 16px;
        font-weight: 700;
        box-shadow: 0 8px 20px rgba(29, 95, 214, 0.28);
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .download-btn:hover {
        background: var(--blue-dark);
        transform: translateY(-1px);
      }
      .meta {
        margin: 10px 0 24px;
        text-align: center;
        font-size: 12.5px;
        color: #64748b;
      }
      .steps {
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: 14px;
        padding: 18px 18px 14px;
      }
      .steps-title {
        margin: 0 0 12px;
        font-size: 13px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--blue);
      }
      .step {
        display: flex;
        gap: 12px;
        align-items: flex-start;
        margin-bottom: 13px;
        font-size: 14px;
        line-height: 1.5;
        color: #1e293b;
      }
      .step:last-child { margin-bottom: 0; }
      .num {
        flex: 0 0 26px;
        height: 26px;
        border-radius: 999px;
        background: var(--blue);
        color: #fff;
        font-size: 13px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-top: 1px;
      }
      .copy-row {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        vertical-align: middle;
      }
      code {
        background: #e2e8f0;
        color: #0f172a;
        padding: 2px 7px;
        border-radius: 6px;
        font-size: 12.5px;
        font-weight: 600;
      }
      .copy-btn {
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #334155;
        border-radius: 6px;
        padding: 2px 8px;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
      }
      .copy-btn:hover {
        border-color: var(--blue);
        color: var(--blue);
      }
      .copy-btn.copied {
        border-color: var(--green);
        background: #ecfdf5;
        color: var(--green);
      }
      .tip {
        margin-top: 16px;
        font-size: 12.5px;
        line-height: 1.5;
        color: #475569;
        text-align: center;
      }
      .footer {
        margin-top: 20px;
        padding-top: 16px;
        border-top: 1px solid #f1f5f9;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 12.5px;
        color: #64748b;
      }
      .footer a {
        color: var(--blue);
        font-weight: 600;
        text-decoration: none;
      }
      .footer a:hover { text-decoration: underline; }
      @media (max-width: 480px) {
        .card { padding: 24px 18px 20px; }
        h1 { font-size: 24px; }
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --bg: #0b1220;
          --card: #111827;
          --border: #263349;
          --text: #f1f5f9;
          --muted: #94a3b8;
        }
        .brand-name { color: #60a5fa; }
        .steps { background: #162033; }
        .steps-title { color: #60a5fa; }
        .step { color: #e2e8f0; }
        code { background: #1e293b; color: #bfdbfe; }
        .copy-btn { background: #111827; border-color: #334155; color: #cbd5e1; }
        .footer { border-top-color: #1e293b; }
        .footer a { color: #60a5fa; }
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="brand">
        <img src="./icons/icon-128.png" alt="RoleScout logo" />
        <div>
          <div class="brand-name">RoleScout for LinkedIn</div>
          <div class="brand-sub">Chrome / Edge / Brave Extension · v1.0</div>
        </div>
      </div>

      <h1>Download &amp; set up in 3 steps</h1>
      <p class="lead">
        LinkedIn Jobs &amp; Posts search launcher with strict 1h/12h/24h live results and outreach templates.
      </p>

      <a class="download-btn" href="./${zipName}" download>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Download Extension (.zip · ${zipKb} KB)</span>
      </a>
      <p class="meta">Works on Google Chrome, Microsoft Edge, and Brave · Manifest V3</p>

      <section class="steps" aria-label="Setup steps">
        <h2 class="steps-title">Quick Setup</h2>

        <div class="step">
          <span class="num">1</span>
          <div><strong>Unzip the file</strong> — double-click <code>rolescout-extension.zip</code> to extract the folder containing <code>manifest.json</code>.</div>
        </div>

        <div class="step">
          <span class="num">2</span>
          <div>
            <strong>Open</strong>
            <span class="copy-row">
              <code id="ext-url">chrome://extensions</code>
              <button type="button" class="copy-btn" id="copy-ext-url">Copy</button>
            </span>
            and toggle <strong>Developer mode</strong> <strong>ON</strong> (top right).
          </div>
        </div>

        <div class="step">
          <span class="num">3</span>
          <div><strong>Add it</strong> — drag the extracted folder onto that page, or click <strong>Load unpacked</strong> and choose it.</div>
        </div>
      </section>

      <p class="tip">
        Pin <strong>RoleScout</strong> from Chrome&apos;s puzzle-piece icon, then refresh any open LinkedIn tab once.
      </p>

      <footer class="footer">
        <span>No Chrome install handy?</span>
        <a href="./app.html">Open Web App instead &rarr;</a>
      </footer>
    </main>

    <script>
      const btn = document.getElementById('copy-ext-url');
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText('chrome://extensions');
          btn.textContent = 'Copied!';
          btn.classList.add('copied');
          setTimeout(() => {
            btn.textContent = 'Copy';
            btn.classList.remove('copied');
          }, 1600);
        } catch {
          btn.textContent = 'Select & Copy';
        }
      });
    </script>
  </body>
</html>
`;

writeFileSync(resolve(webDir, 'index.html'), downloadPageHtml, 'utf8');
console.log(`Built web-dist/: simple index.html download page, /app.html web app, and ${zipName} (${zipKb} KB).`);
