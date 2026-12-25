---
title: Install and first launch
---

## Requirements

DevFusion 0.1.0 Beta is a desktop application. The installer is for 64-bit Windows 11 (x64). The installer file is named like `DevFusion-0.1.0-win-x64.exe`. The app needs no account and no sign-in.

## Download and verify the file

1. Download the installer from the DevFusion product page.
2. Open PowerShell and compute the SHA-256 value of the downloaded file:

```powershell
Get-FileHash .\DevFusion-0.1.0-win-x64.exe -Algorithm SHA256
```

3. Compare the value in the `Hash` column with the SHA-256 value listed on the **Versions** tab of the product page. The two values must be identical.

If they differ, do not run the file. Download it again. If it still differs, contact the publisher.

Later, you can also use the **File Hash** tool inside DevFusion to check other files. Choose the file and the algorithm, then paste the published value into the "Expected checksum" field.

## SmartScreen warning

The 0.1.0 Beta installer is not code-signed. Windows SmartScreen or antivirus software may warn about an unknown publisher when you run it. The warning appears because the file has no signature, not because the file was found to be harmful.

Because the file is unsigned, the SHA-256 comparison above is the only way for you to know that the file you downloaded is the file that was published. Continue only when the values match.

## Installer steps

The installer is not a one-click install. You go through the steps and can:

- choose the installation folder;
- create a desktop shortcut (on by default);
- create a Start Menu shortcut (on by default).

The shortcuts are named **DevFusion**. After installation, open DevFusion from one of them.

## First launch

The main window opens on **Home**. From there you find tools with the "Find a tool" box, the sidebar, or the `Ctrl+K` shortcut. See the page **Interface and finding tools** for details.

The app allows one main window. If you start DevFusion again while it is running (even when it is only in the system tray), the running app is brought to the front instead of a second copy opening.

When the window opens, the app creates a default encrypted box named **Default Secret Box** in the app's data folder. Keep and the "Save to Box" button use this box. It has no password until you create one on first use. Read the page **Private Box and Keep** before using it.

## Closing the window does not quit the app

When you close the main window, DevFusion does not exit. It keeps running in the system tray (the icon area next to the clock). This happens when the system tray is available.

When you close the main window:

- tool input drafts and session history are cleared;
- Private Box boxes are locked;
- registered global shortcuts keep working;
- Mock API, if running, keeps running until you stop it or quit the app;
- Local Domains mappings stay active.

If the system tray is not available, closing the last window quits the app.

If the window has unsaved changes, the app asks you to choose "Keep editing" or "Close without saving".

To reopen the window, double-click the tray icon, or click the icon and choose "Open DevFusion".

## Quit the app completely

There are two ways:

- click the tray icon and choose **Quit DevFusion**;
- open **Settings** and use the Quit DevFusion button.

On Windows the application menu also has a "Quit DevFusion" item with `Ctrl+Q`.

On a full quit, global shortcuts stop, Mock API stops, and the app tries to remove the hosts entries that Local Domains added. If it cannot, it shows a dialog where you choose "Keep DevFusion open" (to try again) or "Quit with overrides remaining" (to quit and leave the hosts entries in place). See the page **Network and API** for how to clean them up yourself.

DevFusion does not start with Windows and has no automatic updater. To upgrade, download the new installer from the product page and verify its SHA-256 as above.

## Uninstall

Uninstall DevFusion from **Windows Settings > Apps** like any other app. The uninstaller does not delete user data. The following data stays in `%APPDATA%\DevUtils` (the folder keeps its name from earlier versions):

- app settings;
- the Default Secret Box and any boxes you created (when they are in the app's data folder);
- saved tool configuration.

Boxes you created in other folders are not touched.

If you want to remove everything, delete the data folders yourself after backing up what you need. Before you delete anything, remember that the contents of an encrypted box cannot be opened again if you lose the keys or password. See the page **Private Box and Keep**.
