## Document Studio

- Edit Markdown with syntax highlighting, formatting controls, find and replace, and a document outline.
- Open local Markdown files and export PDF, Markdown, or Typst source.
- Customize paper size, margins, type size, and document structure. Switch between live and manual preview, and navigate or zoom rendered PDF pages.

## Native installation

Download `install.sh` (Linux or macOS) or `install.ps1` (Windows) from this release. Run `sh install.sh` or `.\install.ps1`. The installer sets up private copies of Pandoc 3.8.3 and Typst 0.14.2 alongside Quoin without changing system packages or `PATH`. The binary assets and checksums are published separately.

Start Quoin with `quoin server` and open <http://127.0.0.1:3232>. Stop the server and rerun the installer to update. To review what an uninstall removes, run `sh install.sh --uninstall --dry-run` or `.\install.ps1 -Uninstall -DryRun`. Uninstall preserves documents, exports, and browser drafts.
