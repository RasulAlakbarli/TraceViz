# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TraceViz is a VS Code extension that visualizes model traces (JSONL/JSON) directly in the editor using a custom readonly editor provider. It renders trace data in a webview with filtering, search, and expand/collapse controls.

## Build Commands

- `npm run compile` — compile TypeScript to `out/`
- `npm run watch` — compile in watch mode
- `npm run package` — package as `.vsix` using `@vscode/vsce`

No test framework is configured.

## Architecture

- **`src/extension.ts`** — Single entry point. Contains the extension activation, the `traceviz.openTrace` command, and `TraceViewerProvider` (a `CustomReadonlyEditorProvider` that reads trace files and renders them in a webview).
- **`media/traceviz.js`** — Client-side JavaScript that runs inside the webview. Parses `TRACE_DATA` (raw file content embedded as a template literal) and renders the interactive trace UI.
- **`media/traceviz.css`** — Webview styles.

The extension embeds the entire trace file content into the webview HTML as an escaped template literal (`TRACE_DATA`). The webview JS parses and renders it client-side. There is no message passing between the extension host and webview.

## Key Patterns

- The webview uses a strict Content-Security-Policy with nonces for script tags.
- Custom editor registers for `*.jsonl` and `*.log` files with `priority: "option"` (user chooses to open with TraceViz).
- TypeScript compiles to `out/` with `strict: true`, targeting ES2020/commonjs.
