## Document Studio

- Edit Markdown in a resizable workspace with GFM and YAML highlighting, formatting shortcuts, optional spell check, find and replace, and a document outline.
- Open local Markdown files and export Markdown, Typst source, or a PDF rendered from the current draft on demand.
- Customize paper size, margins, typography, and document structure. In the live or manual PDF preview, drag to pan, jump to a page by number, or zoom with presets and Ctrl/⌘ + scroll.

The frontend now builds with Bun and Vite 8. For local development, run `just dev`, with `just frontend` available for hot reload.

## Native installation

**Linux and macOS:**

```sh
curl -fsSL https://github.com/bilal-houari/quoin/releases/latest/download/install.sh | bash
```

**Windows (PowerShell):**

```powershell
irm https://github.com/bilal-houari/quoin/releases/latest/download/install.ps1 | iex
```

The installer sets up private copies of Pandoc 3.8.3 and Typst 0.14.2 alongside Quoin without changing system packages or `PATH`. The binaries and checksums are also available below.

Start Quoin with `quoin server` and open <http://127.0.0.1:3232>. Stop the server and rerun the same command to update. To review what an uninstall removes, download the installer and run `sh install.sh --uninstall --dry-run` or `.\install.ps1 -Uninstall -DryRun`. Uninstall preserves documents, exports, and browser drafts.
