# TraceViz

A VS Code extension for visualizing model traces (JSONL/JSON) directly in the editor.

## Features

- Open `.jsonl` and `.log` trace files with a rich visual viewer
- Filter messages by role (assistant, tool, user, system)
- Search through trace messages
- Expand/collapse all entries
- Use the **TraceViz: Open Trace File** command to open any trace file (`.jsonl`, `.log`, `.json`, `.txt`)

## Installation

### From a `.vsix` file

1. Build the package:
   ```sh
   npm install
   npm run compile
   npm run package
   ```
2. In VS Code, open the Command Palette (`Ctrl+Shift+P`) and run **Extensions: Install from VSIX...**
3. Select the generated `traceviz-0.1.0.vsix` file

### Development mode

1. Open this repository in VS Code
2. Run `npm install && npm run compile`
3. Press `F5` to launch an Extension Development Host with TraceViz loaded

## Usage

1. Open a `.jsonl` or `.log` file — VS Code will offer TraceViz as a viewer
2. Or run the command **TraceViz: Open Trace File** from the Command Palette (`Ctrl+Shift+P`)

## Development

```sh
npm install
npm run compile
```

To package the extension:

```sh
npm run package
```

Press `F5` in VS Code to launch an Extension Development Host with TraceViz loaded.
