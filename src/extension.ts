import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

export function activate(context: vscode.ExtensionContext) {
  // Register custom editor
  context.subscriptions.push(
    TraceViewerProvider.register(context)
  );

  // Register command to open any file
  context.subscriptions.push(
    vscode.commands.registerCommand('traceviz.openTrace', async () => {
      const uris = await vscode.window.showOpenDialog({
        canSelectMany: false,
        filters: { 'Trace Files': ['jsonl', 'log', 'json', 'txt'] },
      });
      if (uris && uris[0]) {
        await vscode.commands.executeCommand(
          'vscode.openWith',
          uris[0],
          'traceviz.traceViewer'
        );
      }
    })
  );
}

class TraceViewerProvider implements vscode.CustomReadonlyEditorProvider {
  private static readonly viewType = 'traceviz.traceViewer';

  constructor(private readonly context: vscode.ExtensionContext) {}

  static register(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.window.registerCustomEditorProvider(
      TraceViewerProvider.viewType,
      new TraceViewerProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    );
  }

  async openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument> {
    return { uri, dispose: () => {} };
  }

  async resolveCustomEditor(
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    webviewPanel.webview.options = { enableScripts: true };

    const fileContent = await fs.promises.readFile(document.uri.fsPath, 'utf-8');
    webviewPanel.webview.html = this.getWebviewContent(
      webviewPanel.webview,
      fileContent,
      path.basename(document.uri.fsPath)
    );
  }

  private getWebviewContent(
    webview: vscode.Webview,
    fileContent: string,
    fileName: string
  ): string {
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'traceviz.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'traceviz.js')
    );
    const nonce = getNonce();

    // Escape the file content for embedding in a script tag
    const escaped = fileContent
      .replace(/\\/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\$/g, '\\$');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="${styleUri}">
  <title>TraceViz</title>
</head>
<body>
  <div class="header">
    <h1>TraceViz</h1>
    <div class="controls" id="controls">
      <button class="btn" id="btn-search" title="Search (Ctrl+F)">Search</button>
      <button class="btn" id="btn-filter">Filter</button>
      <button class="btn" id="btn-expand-all">Expand All</button>
      <button class="btn" id="btn-collapse-all">Collapse All</button>
    </div>
    <div class="stats" id="stats"></div>
  </div>
  <div class="search-bar" id="search-bar">
    <input type="text" id="search-input" placeholder="Search messages..." autocomplete="off">
    <span class="search-count" id="search-count"></span>
    <button class="btn" id="btn-clear-search">Clear</button>
  </div>
  <div class="filter-bar" id="filter-bar">
    <span class="filter-label">Show:</span>
    <span class="filter-chip active" data-role="assistant">Assistant</span>
    <span class="filter-chip active" data-role="tool">Tool</span>
    <span class="filter-chip active" data-role="user">User</span>
    <span class="filter-chip active" data-role="system">System</span>
  </div>
  <div class="trace-container" id="trace-container"></div>
  <script nonce="${nonce}">
    const TRACE_DATA = \`${escaped}\`;
    const FILE_NAME = ${JSON.stringify(fileName)};
  </script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}

export function deactivate() {}
