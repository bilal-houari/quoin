## Document Studio

- Edit Markdown in a resizable workspace with GFM and YAML highlighting, formatting shortcuts, optional spell check, find and replace, and a document outline.
- Open local Markdown files and export Markdown, Typst source, or a PDF rendered from the current draft on demand.
- Customize paper size, margins, typography, and document structure. In the live or manual PDF preview, drag to pan, jump to a page by number, or zoom with presets and Ctrl/⌘ + scroll.

The frontend now builds with Bun and Vite 8. For local development, run `just dev`, with `just frontend` available for hot reload.

## Native installation

Download `install.sh` (Linux or macOS) or `install.ps1` (Windows) from this release. Run `sh install.sh` or `.\install.ps1`. The installer sets up private copies of Pandoc 3.8.3 and Typst 0.14.2 alongside Quoin without changing system packages or `PATH`. The binary assets and checksums are published separately.

Start Quoin with `quoin server` and open <http://127.0.0.1:3232>. Stop the server and rerun the installer to update. To review what an uninstall removes, run `sh install.sh --uninstall --dry-run` or `.\install.ps1 -Uninstall -DryRun`. Uninstall preserves documents, exports, and browser drafts.
