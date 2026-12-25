---
title: System tray and quick tools
---

DevFusion has an icon in the Windows system tray (the icon area next to the clock). From it you reopen the main window, run quick actions without opening the main window, and quit the app completely.

## System tray

- Click the icon to open the menu. Double-click it to open the main window.
- Closing the main window does not quit the app; it only hides it in the tray. See the page **Install and first launch**.
- If the system tray is not available on your machine, closing the last window quits the app.
- To quit completely, choose **Quit DevFusion** in the tray menu.

### Tray menu

| Item | What it does |
| --- | --- |
| **Open DevFusion** | Opens or brings the main window to the front |
| Status (Ready / Busy) | Display only; shows whether the app is idle or busy |
| **Clipboard Manager** | Opens the small Clipboard Manager window. The menu shows the number of history entries |
| **Quick actions** | See below |
| **Mock API** | Shows the running port or "Stopped"; has **Copy base URL** and **Stop server** |
| **Open tool** | Opens one of the 9 quick tools, see below |
| Pause or resume clipboard capture | Turns clipboard recording off or on |
| **Settings** | Opens the Settings page |
| **Language** | Choose "Follow system" or a language |
| **Lock Private Box** | Locks the open box |
| **Quit DevFusion** | Quits completely |

The **Quick actions** menu has:

- **Pick screen color…**: pick a pixel on the screen, then show a small window to copy the color in the format you want;
- **Copy last color**;
- **Copy new UUID**: generates a UUID and puts it on the clipboard;
- **UUID widget** and **Timestamp widget**: open the matching small window;
- **Quick text transforms**: opens the text-transform window;
- **Extract text (OCR)**, with **Select screen region…**, **Capture current screen** and **OCR · Image / PDF**.

## Quick tools are a separate small window

The nine tools in the **Open tool** menu are: Color Picker, OCR · Image / PDF, Clipboard Manager, Mock API, Timestamp Converter, JSON Studio, Base64 Encode / Decode, Secure Random / UUID and QR Code.

They do not open the main window. Each opens its own small window titled "DevFusion · Quick tools", frameless, always on top of other windows, and hidden from the taskbar. Color Picker starts picking a color right away.

The small window closes by itself when you click outside it, unless you have pinned it. The Clipboard Manager window is wider and can paste the selected entry into the application you were using before.

A quick tool is not the same as the full tool page in the main window. If you need all the features, open that tool in the main window.

## Global shortcuts

Global shortcuts work even when the main window is closed (the app is running in the tray). There are four actions:

| Action | Default key |
| --- | --- |
| Clipboard Manager | `Ctrl+Shift+Space` |
| Pick screen color | Not assigned |
| Capture text from a screen region | Not assigned |
| Quick text transforms | Not assigned |

Set or change them in **Settings > Global quick shortcuts**. The **Check OS availability** button tells you whether the operating system lets you register that combination; if another application already holds it, the combination will not work. A shortcut needs Ctrl, Alt or Command, and two actions cannot share a combination.

When you quit DevFusion completely, global shortcuts stop.

## What keeps running when the main window is closed

| Item | Behavior |
| --- | --- |
| Global shortcuts | Keep working |
| Clipboard capture | Keeps running unless you paused it |
| A started Mock API | Keeps running until you Stop or Quit |
| Local Domains mappings | Stay active; Quit tries to remove the hosts entries |
| Tool input drafts and session history | Cleared |
| Private Box boxes | Locked |

DevFusion does not start with Windows. After you restart the machine you must open the app yourself before the tray icon and the global shortcuts work.
