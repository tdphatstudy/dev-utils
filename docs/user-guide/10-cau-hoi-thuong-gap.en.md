---
title: FAQ and troubleshooting
---

## Privacy

### Does DevFusion send my data anywhere?

There is no background telemetry, no account, and no automatic updater. Data you enter into the tools is processed on your machine. OCR uses models bundled with the app, so it needs no network.

Only some actions use the network, and only when you run them:

| Tool | How it uses the network |
| --- | --- |
| HTTP Client | Sends a request to the URL you enter |
| DNS Lookup | Asks the DNS servers configured on your machine |
| SSH Keys & Hosts, **Test connection (TCP)** | Tries to open a TCP connection to the host and port you give |
| API Stress Test | Sends many requests to the API you specify |
| HTTP Security Headers (live endpoint mode), CORS Policy Probe | Sends requests to the URL you specify |

Mock API and Local Domains use only your own machine's loopback address. Mock API listens only on `127.0.0.1`.

### What does DevFusion store on disk?

- **Interface settings**: theme, language, favorite and recent tools, sidebar, launch behavior. Only tool IDs, never the data you typed.
- **Private Box boxes**, including the Default Secret Box and Keep: encrypted files.
- **The auto-lock setting** of the boxes and the failed-attempt counter.
- **Files you create on purpose**: exports, SSH keys, the SSH `config` and its `config.bak` backup, SSH key recovery copies, and the YAML, SVG, PNG and CSV files you export.
- **Clipboard Manager history**, only if you turn on "Keep encrypted history after restart".
- **The Local Domains CA**, if you use "Setup HTTPS".
- **Lines in the system hosts file**, if you use Local Domains.

### What stays only in memory (RAM)?

Tool input drafts and session history (until the window closes), the keys of an unlocked box, the Mock API configuration and log, Clipboard Manager history (unless encrypted storage is on), OCR results, the screen capture while picking a color, keys just generated in Key Generator, and the protected draft when a box locks. Keep in mind that the operating system may write RAM to a swap file or a crash dump, so "only in RAM" is not an absolute guarantee.

### How do I clear temporary data?

Go to **Settings > Security & privacy**, choose "Off" under "Tool input retention", or use "Clear input drafts" and "Clear session history". Closing the main window also clears them. Clipboard Manager history is cleared separately with **Clear history** in that tool.

## Install and launch

### Windows says "unknown publisher" when I run the installer.

The 0.1.0 Beta installer is not code-signed, so SmartScreen may warn. Compare the SHA-256 of the file you downloaded with the value on the **Versions** tab of the product page. See the page **Install and first launch**.

### I closed the window but the app is still running.

That is normal: DevFusion stays in the system tray. Double-click the icon to reopen it, or choose **Quit DevFusion** to quit completely. If you do not see the icon, it may be in Windows' hidden icons area.

### I started the app again but no second window appears.

The app allows one running copy. Starting it a second time brings the running window to the front.

### The window crashed and a reload dialog appeared.

Choose **Reload workspace** or **Close**. Unsaved data in the window may be lost. The encrypted files in a box remain on disk. Boxes are locked when the window crashes.

## Private Box and Keep

### I forgot my password.

It cannot be recovered. See "What cannot be recovered" on the page **Private Box and Keep**.

### I mistyped the password the first time I opened Keep.

The current version asks you to repeat the password when you create it. Earlier versions did not: the first password you typed was bound to the Default Secret Box, even if it was mistyped. For a box created with an earlier version, use exactly that string. If you cannot remember it exactly, the box cannot be opened.

### I entered wrong keys several times and got blocked.

After 5 failed attempts in a row, the app blocks further attempts for 5 minutes. Wait, then try again with the correct password.

### I copied a box folder to another machine and it will not open.

If the box is in "Only this PC" mode, it opens only on the machine that created it. Only "All PCs (portable)" mode opens on another machine, with the same two keys.

### The app says "Not a Private Box folder" or reports missing metadata.

The folder has no valid `vault.json`. If you have a backup of `.privatebox\vault.json`, copy it back. Do not create a new box on that folder: a new box cannot decrypt the old documents.

### I deleted a file or note by mistake.

Deletion is permanent and DevFusion has no recycle bin. You can only get it back from a backup of the box folder that you made earlier.

### My unsaved changes disappeared after the box locked.

When a box locks, the app keeps the unsaved copy in RAM and lets you restore it after you unlock the same box in the same window. This copy is lost if you close the window, quit the app or it crashes. See the page **Private Box and Keep**.

## Tools

### An input reports an error because the file is too large.

The editors can open a UTF-8 file of up to 8 MB. Each tool also has its own limit (for example JSON is up to 8,388,608 characters). See the page for that tool.

### I entered a sensitive value. Is it kept?

For most tools, input stays only in the RAM of the current window. Tools that handle secrets (Secure Random, Key Generator, Hash, HMAC, JWT, AES-GCM, Private Box, Keep, SSH, HTTP Client, Mock API, Local Domains, URL Tools, QR Code, OCR, and the Security Testing group) never put their input into history or drafts, not even in RAM.

### HTTP Client reports a certificate error.

The request fails when the server's TLS certificate is not valid. Check the URL, your network connection and the server's certificate.

### HTTP Client does not follow redirects.

That is by design. You receive the redirect response itself (for example 301 or 302). Take the address from the `Location` header and send a new request.

### DNS Lookup gives a different result from my browser.

The tool only asks DNS servers and does not read the hosts file. If you have a hosts mapping (for example from Local Domains), the browser sees it and DNS Lookup does not.

### Mock API will not start, or cannot be reached.

The port must be from 1024 to 65535 and not already in use. Use **Port Manager** to see which process holds the port. The server accepts requests only at `127.0.0.1`; other devices on the network cannot reach it. After editing the configuration while the server is running, remember to click **Apply changes**. Changing the port needs Stop and then Start.

### Local Domains: the domain does not open, or the app reports remaining local overrides.

Local Domains needs administrator permission to edit the hosts file, so you must approve the UAC prompt. HTTPS needs `mkcert` on your PATH. If quitting was interrupted and hosts entries remain, open Local Domains and use **Remove local overrides** or **Restore hosts entry**.

### A global shortcut does not work.

Another application may already use that combination. Go to **Settings > Global quick shortcuts**, use **Check OS availability**, and switch to another combination. Shortcuts work only while DevFusion is running.

### Clipboard Manager did not record something I just copied.

Possible reasons: capture is paused; a Private Box is unlocked or the screen is locked (capture pauses in these cases); the item is too large (text over 256 KiB, an image over 4 MiB); or the content looks like a secret (a private key, token or password) and was skipped on purpose.

### OCR is slow or times out.

Each OCR job has a 5-minute limit. Use a smaller image or fewer pages. For a PDF, turn on "OCR every PDF page" only when the PDF's text layer is missing or wrong.

### Screen color picking cannot capture the screen.

Surfaces protected by the operating system (for example DRM content) may not be capturable. You can still enter a color by hand.

## Limits of this version

- This release supports Windows 11 64-bit only.
- The 0.1.0 Beta installer is not code-signed.
- There is no web or mobile version.
- There is no automatic updater. Upgrade by downloading a new installer.
