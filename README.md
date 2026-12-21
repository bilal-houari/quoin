# Quoin

Quoin is a document engine that turns Markdown files into professional PDFs. It acts as a **wrapper around Pandoc and Typst**, using Pandoc to parse your documents and Typst to handle the high-quality layout and typesetting.

## Features

*   **Pandoc & Typst Wrapper**: Combines the document conversion of Pandoc with the modern layout engine of Typst.
*   **Layout Presets**: Quick options for document density (ultra-dense, dense, standard, or comfort).
*   **Styling**: Support for LaTeX-style fonts (New Computer Modern), section numbering, two-column layouts, etc.
*   **Document Studio**: Write and edit Markdown with GFM and YAML front matter highlighting, a formatting toolbar, keyboard shortcuts, find and replace, and a navigable outline. Open local Markdown files and preview PDFs with page and zoom controls.
*   **Customization**: Adjust paper size, margins, type size, and document structure. Choose light or dark mode, text size, line wrapping, and live or manual compilation.
*   **Flexible**: Export directly to PDF or get the intermediate Typst source code.

## Native Install

Run one command to install the [latest release](https://github.com/bilal-houari/quoin/releases/latest).

**Linux (x86-64, glibc 2.35+) and macOS (Intel and Apple Silicon):**

```sh
curl -fsSL https://github.com/bilal-houari/quoin/releases/latest/download/install.sh | bash
```

**Windows (x64):**

```powershell
irm https://github.com/bilal-houari/quoin/releases/latest/download/install.ps1 | iex
```

The installer sets up Quoin per user alongside private copies of **Pandoc 3.8.3** and **Typst 0.14.2**. It verifies the downloads and does not need Python, Rust, Node.js, or system-wide copies of either engine. It never modifies your `PATH`. If `quoin` is not already on your `PATH`, use the full path reported by the installer: `~/.local/bin/quoin` on Linux and macOS or `%LOCALAPPDATA%\Quoin\bin\quoin.exe` on Windows.

Run `quoin server` and open <http://127.0.0.1:3232>. The editor saves its current draft and settings in that browser. Export Markdown to keep a separate copy of your source.

To update, stop the editor server and rerun the same command. If you installed to a custom location, reuse it when updating. For custom options, download `install.sh` or `install.ps1` from the release and run it as a file. Use `--bin-dir DIR` (`-BinDir DIR` on Windows) for a custom location, or `--archive FILE` (`-Archive FILE`) to install a local Quoin release archive. A local archive still downloads the pinned rendering engines.

### Uninstall

Stop the server, then download and run the same installer script as a file to review and remove the managed installation. Use the same `--bin-dir` or `-BinDir` if you changed it at install time.

```sh
sh install.sh --uninstall --dry-run
sh install.sh --uninstall
```

```powershell
.\install.ps1 -Uninstall -DryRun
.\install.ps1 -Uninstall
```

Uninstall removes Quoin and its private tools. Your Markdown files, exports, browser draft, and system copies of Pandoc and Typst remain. Use `--yes` or `-Yes` for unattended removal.

## Quick Start (Docker)

If you have Docker installed, you can start the web server immediately:

```bash
docker run -it --init --rm -p 3232:3232 ghcr.io/bilal-houari/quoin:latest server --allow-external
```

For detailed Docker usage (CLI, mounting files, etc.), see [DOCKER.md](DOCKER.md).

## Building from Source

Install [Rust](https://www.rust-lang.org/) and [Bun](https://bun.sh/) to build Quoin locally. Source builds and manually extracted releases use [Pandoc](https://pandoc.org/) and [Typst](https://typst.app/) on `PATH`; use the versions listed in Native Install for the tested configuration.

1.  **Build the Web Interface**:
    ```bash
    cd web
    bun install --frozen-lockfile
    bun run build
    cd ..
    ```

2.  **Build the Tool**:
    ```bash
    cargo build --release
    ```
    The binary will be at `target/release/quoin`.

For development, `just dev` builds the frontend and starts the local Rust server. Run `just frontend` in a second terminal for hot reload at <http://localhost:5173>; it sends API requests to the Rust server at port 3232.

Run `bun test` in `web/` to check the Markdown formatting commands.

## Usage

### CLI
Convert Markdown to PDF:
```bash
quoin convert input.md -o output.pdf
```

Apply layout options like dense text and LaTeX fonts:
```bash
quoin convert input.md --dense --latex-font --section-numbering
```

Output the Typst file instead of a PDF:
```bash
quoin convert input.md --typ
```

### Web Interface
To start the live preview server (defaulting to port 3232):
```bash
quoin server
```

## Options

*   `--ultra-dense`: Uses 8pt font and 2cm margins.
*   `--two-cols`: Sets the document to a two-column layout.
*   `--outline`: Adds a Table of Contents at the end.
*   `-V key=value`: Sets custom variables for the Typst template.
*   And more.
