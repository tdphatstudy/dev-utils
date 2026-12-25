---
title: Interface and finding tools
---

DevFusion has 51 entries in its tool list, organized into groups. You can find a tool four ways: the Home page, the sidebar, the `Ctrl+K` command palette, and per-tool shortcuts.

## Home

Home is the first screen. It has:

- a **Find a tool** box. Type a name or a task, then press `Enter` to open the first result;
- **Developer workflows**: tool cards with a category filter ("All categories" or one group);
- **Favorites** (up to 12 tools);
- **Recent tools** (up to 10 tools);
- **Quick access**.

Search ignores accents and letter case. It matches a tool's name, description, group and keywords.

## Sidebar

The sidebar lists tools by group. Each group can be collapsed. The "Filter tools…" field at the top filters the list as you type. Home is the top entry. The **App** group at the bottom holds **Settings** and **About & Privacy**. In a narrow window the sidebar becomes a drawer opened with the menu button.

Hide or show the sidebar with `Ctrl+Shift+B`, or set its default in Settings.

Groups appear in this order: JSON, YAML, HTML / XML, SQL, Convert, Design, Charts, Base64, Security, Hacking / Security Testing, Network, File, Text / Dev, Time / Date, Private Box, App.

## Command palette (Ctrl+K)

Press `Ctrl+K` anywhere in the app, or click the search button on the title bar. A "Search tools" box opens, with Favorites and Recent shown first. Type to filter, use the arrow keys to choose, and press `Enter` to open.

## Favorites

Tool cards on Home have a star button, labeled "Add {tool} to favorites". Click it to add or remove a favorite. You can have up to 12. Only the tool ID is saved, never the data you typed.

## Keyboard shortcuts

`Ctrl` here is the Ctrl key on Windows. These are the default shortcuts.

| Keys | Action |
| --- | --- |
| `Ctrl+K` | Open command palette |
| `Ctrl+Shift+H` | Go to Home |
| `Ctrl+,` | Open Settings |
| `Ctrl+Shift+B` | Toggle sidebar |
| `Ctrl+Shift+L` | Toggle light / dark theme |
| `Ctrl+Shift+X` | Lock all boxes |
| `Ctrl+Enter` | Run in supported editors and HTTP requests |
| `Ctrl+S` | Save box document |
| `Ctrl+N` | New Text File in a box |
| `Ctrl+J` | New JSON in a box |
| `Ctrl+Shift+N` | New Folder in a box |
| `F2` | Rename selected box entry |
| `Delete` | Delete selected box entry |
| `Enter` | Open selected box entry |
| `Ctrl+Shift+1` | Open JSON Studio |
| `Ctrl+Shift+2` | Open HTTP Client |
| `Ctrl+Shift+3` | Open Keep |
| `Ctrl+Shift+4` | Open OCR · Image / PDF |
| `Ctrl+Shift+5` | Open Color Picker |
| `Ctrl+Shift+C` | Pick screen color (inside the Color Picker tool) |
| `Ctrl+Shift+A` | Capture text from a screen region (inside the OCR tool) |
| `Ctrl+Shift+Space` | Open Clipboard Manager (global shortcut) |

`F2`, `Delete`, `Enter`, `Ctrl+S`, `Ctrl+N`, `Ctrl+J` and `Ctrl+Shift+N` only work on the Private Box screen. `Ctrl+Shift+Space` is a global shortcut: it works even when the main window is closed, and it opens the small Clipboard Manager window. See the page **System tray and quick tools**.

Every tool also has its own open command, but no default key is assigned. You can assign one.

### Change a shortcut

Go to **Settings > Keyboard shortcuts**. Click the pencil button on a row, then press the new combination or type it, for example `Mod+Alt+8` (`Mod` is Ctrl on Windows). A shortcut needs Ctrl, Command or Alt, except `F1` to `F12` and the `Enter`, `Delete` and `F2` keys on the box screen. Each row has buttons to disable it or reset it. There is a "Check a shortcut" field and a "Conflicts only" filter. Resetting everything needs confirmation.

Global shortcuts (they work while the main window is closed) are under **Settings > Global quick shortcuts**. A "Check OS availability" button tells you whether the operating system lets you register that combination.

## Language

**Settings > Language** lets you choose "Follow system" or one of 13 languages: English, 简体中文, Español, Français, Deutsch, 日本語, 한국어, Português, Русский, العربية, हिन्दी, Bahasa Indonesia, Tiếng Việt. The change applies at once to the interface and the tray menu. Some tool names are not translated and stay in English.

## Theme

**Settings > Appearance** offers:

- **Theme**: Dark (default), Light or System;
- **Surface**: Liquid Glass (default) or Solid;
- **Motion**: follow the system (default) or Reduced;
- **Sidebar**: collapsed or open.

The title bar also has a light / dark button, the same as `Ctrl+Shift+L`.

## On launch

**Settings > On launch**, "Start at":

- **Home** (default);
- **Last tool**.

**Tool loading**: "On demand" (default, each tool loads only when you open it) or "Preload".

## Input retention

DevFusion can keep what you typed in a tool so you can come back to it. **Security & privacy > Tool input retention** has two choices:

- **This window** (default): input and session history stay in memory (RAM) until the window closes or reloads. Nothing is written to disk.
- **Off**: clears cached input and history. The current input is cleared when you leave the tool.

Limits: each draft is at most 1 MiB, all drafts together at most 4 MiB, and session history at most 40 entries. There are "Clear input drafts" and "Clear session history" buttons.

Some tools never keep input, whatever you choose: Clipboard Manager, the Hacking / Security Testing tools, JSON Schema Validator, Data Reconciliation, API Contract Review, Structured Log Explorer, Environment Compare, Color Picker, Chart Studio, Diagram Studio, OCR, Secure Random, Key Generator, Hash, HMAC, JWT, AES-GCM, Private Box, Keep, SSH, HTTP Client, Mock API, Local Domains, URL Tools and QR Code.

## Auto-lock for boxes

Also in **Security & privacy**, "Lock boxes after device idle" offers 5, 15, 30 or 60 minutes. The default is 15 minutes. See the page **Private Box and Keep**.
