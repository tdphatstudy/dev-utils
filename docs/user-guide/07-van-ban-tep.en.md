---
title: Text, files and utilities
---

This page covers the tools in the **Text / Dev**, **File**, **Base64**, **Convert**, **Time / Date** and **Design** groups. All of them process data on your machine.

## Regex Tester

Tests a regular expression against a string. The engine is JavaScript RegExp (ECMAScript), the same as Chrome and Node. It is not PCRE or .NET, so some syntax from other languages will not work.

Four modes: **Test**, **Replace**, **Split** and **Explain**. There are switches for the flags, a list of examples, and a **Cheatsheet**. In Replace mode you can use `$&`, `$1` and `$<name>`. In Split mode, the "Limit" field sets the maximum number of parts (0 means up to 1000 parts).

The tool runs in a worker and has a selectable time limit: 1.5 s, 3 s or 5 s. **Cancel** stops a run in progress. The preview shows at most 20,000 matches. "Explain" is a heuristic token breakdown, not a guarantee of accuracy.

## Cron Calculator

Shows the next run times of a cron expression.

- Supports 5 fields (minute, hour, day of month, month, day of week) or an optional leading seconds field (6 fields);
- choose the schedule time zone (local or UTC), the number of runs to show, and the start time (ISO, with `Z` or a UTC offset);
- preset schedules are available as a starting point.

It does not support the Quartz `L`, `W` and `#` symbols, has no year field, and has no commands or `@macros`. It is a preview only and does not create a scheduled job. The day-of-month and day-of-week rule, and the handling of daylight saving time (DST), may differ from your real scheduler, so confirm with that scheduler.

## Lorem Text

Generates placeholder text by word, sentence or paragraph count, up to 10,000 words. There is an option to start with "Lorem ipsum…". **Regenerate** produces a new version. **Save .txt** saves it as a file.

## Structured Log Explorer

Analyzes JSONL logs, one JSON object per line, for example `{"level":"info","service":"orders","durationMs":25}`. You map the log fields with JSON Pointers, filter by level, time window (a time zone is required) and service, then click **Analyze logs**.

The tool gives counts by level and by service, and latency statistics. Percentiles use nearest rank over the matching samples, so they are not fleet-wide metrics.

Limits: up to 2 MiB and 20,000 lines. Malformed lines are excluded and reported by line number (the first 100 are shown). The table shows only metadata (the first 500 matching rows), never the message text. The copied report has only aggregate counts and latency.

## OCR · Image / PDF

Recognizes text in an image or PDF, or in a region of the screen. Everything runs on your machine and needs no network.

1. Click **Choose image or PDF**, or use **Select screen region…** / **Capture current screen**.
2. Choose the language: English + Vietnamese (default), English, or Vietnamese.
3. For a PDF whose text layer is missing or wrong, turn on **OCR every PDF page**. By default, a PDF with a text layer uses that layer directly.
4. Wait for the result, review and edit the text, then **Copy** or **Save as .txt**.

Formats: PNG, JPEG, WebP, GIF, BMP, PDF. Limits: file up to 32 MB, PDF up to 50 pages, images up to 16 million pixels, result text up to 2,000,000 characters, and each job up to 5 minutes. Small, blurred or handwritten text may be wrong; the tool shows the recognition confidence so you know when to check again. Images and recognized text are not saved to history. The result is cleared when you leave the tool.

For quick recognition of a screen region, use the tray or a shortcut. See the page **System tray and quick tools**.

## QR Code

Two directions:

- **Text → QR**: enter a URL, text, JSON, a Wi-Fi string… to create a code. Choose the error correction level (L, M, Q, H), size and margin. A margin under 4 modules may stop the code from scanning; higher error correction reduces capacity. Copy it as a data URL or download a PNG;
- **QR → Text**: open an image that contains a QR code to read its content.

Images are limited to 32 MiB and 16 megapixels. When decoding, the image is scaled down to 1600 px, so if scanning fails, crop to the small QR code. URLs in a QR payload are never opened automatically.

## Clipboard Manager

Keeps a history of what you copy so you can paste it again later.

What to know first:

- Capture is **on by default**: the app checks the clipboard periodically and records new text and PNG images. If you do not want this, turn off "Capture clipboard changes" or choose "Pause clipboard capture" in the tray menu. Pause before you copy anything sensitive.
- By default the history lives only in RAM. It is lost when you quit the app. Only if you turn on "Keep encrypted history after restart" (a separate option) is the history saved, encrypted with the operating system's key store.
- The app tries to skip content that looks secret (private keys, `password=`, tokens, JWTs, AWS keys, URLs with credentials, password-like strings). This detection is a heuristic and does not guarantee that everything is caught.
- Capture pauses while a Private Box is unlocked or the screen is locked.

Limits: text up to 256 KiB, images up to 4 MiB (PNG), total memory 24 MiB. You can choose **Retain for** (1, 7 or 30 days) and **Maximum items** (20 to 300). The defaults are 1 day and 200 items. Pinned items expire too. The "Ignore text containing" field takes a list of phrases to skip (one per line); do not put secrets in it. Click **Save preferences** to apply your changes.

Quick transforms before pasting: plain text, trim, format or minify JSON, Base64 encode or decode, URL encode or decode, unique lines, sort lines. **Clear history** removes every entry, including pinned ones and the encrypted history; the current content of the system clipboard is kept. Clearing session history (in Settings) does not clear the clipboard history.

The global shortcut `Ctrl+Shift+Space` opens a small window where you pick an entry and paste it into the application you were using. See the page **System tray and quick tools**.

## Base64

### Base64 Encode / Decode

Encodes or decodes Base64. Input is UTF-8 text or hex bytes; the variant is Standard or URL-safe. **Reverse** uses the output as the input and swaps the operation. Hex bytes cannot be reversed to UTF-8 text. Base64 is only an encoding of data, not security encryption.

### Base64 Image

- **Image → Base64**: choose an image to get its Base64 string or data URL;
- **Base64 → Image**: paste `data:image/…;base64,…` or raw Base64 to preview and download the image.

Formats: PNG, JPEG, GIF, WebP, SVG, AVIF, BMP, ICO. Files up to 8 MB.

## File Hash

Computes SHA-256, SHA-512, SHA-1 or MD5 of a file on your machine. The file is read in small blocks, so large files work; nothing is uploaded. There is a progress bar and a **Cancel** button. Paste a published value into "Expected checksum" to compare; use the same algorithm as that value. A match does not prove the file's source is trustworthy. This tool needs the installed desktop app.

## Line Endings

Converts line endings between LF, CRLF and CR. The tool detects the current style and counts lines. Opening or downloading a UTF-8 file keeps the BOM and the final newline; only the line endings change. When you edit directly in the editor, line breaks are normalized to LF. Use **Apply to input** to put the result back in the input box.

## Image Convert

Converts an image to PNG, JPEG or WebP, with selectable quality and size. Resize options are Percent, Max box, or Exact; for an exact size there are three fit modes: Contain (keeps the aspect ratio), Cover (crops to fill), Stretch. JPEG has no transparency, so there is a JPEG background option.

Animated images become still images. Image metadata (for example EXIF) is removed. Limits: up to 32 MiB, up to 16 million pixels, and a longest side of 8192 pixels. Click **Convert**, then **Download**. After you change a setting you must convert again to update the output.

## Timestamp Converter

Converts between Unix timestamps and ISO date-times.

- Unix: choose Seconds (up to 3 decimal places allowed) or Milliseconds (whole numbers). Negative values are before 1970;
- ISO: a date-time needs `Z` or an explicit offset, for example `2026-10-05T09:30:00+07:00`. A date alone means midnight UTC. A local date-time without an offset is rejected to avoid ambiguity around clock changes.

Choose the display time zone (Local or UTC). **Now** loads the current instant. The largest supported value is `9999-12-31T23:59:59.999Z`.

## Date Calculator

Two modes:

- **Calendar dates**: add or subtract days, weeks, months or years; or count the days between two dates. Month and year additions clamp to the last valid day (Jan 31 + 1 month gives Feb 28 or 29). The days between two dates exclude the end date and include weekends and holidays;
- **Elapsed time**: add or subtract a duration, or compute the gap between two instants with explicit UTC offsets. An elapsed day is always 24 hours, so across a DST change a span can be 23 or 25 hours.

## Color Picker

Picks the color of any pixel on screen, or lets you enter a color by hand, then converts between HEX, RGB, HSL and HSV. Each format has its own **Copy** button. The tool also shows the contrast of the color against black and white text. Recent colors keep up to 12 colors in this view and are cleared when you close it.

To pick from the screen, click **Pick screen color** (or press `Ctrl+Shift+C` inside this tool). The app captures the current screen into RAM and shows an overlay with a magnifier; click the pixel you want, or press `Esc` to cancel. After you choose, a small window shows the color with a Copy button for each format and **Repick**. The capture stays in RAM only while you choose and is then released. It is not saved or uploaded. Picking a color does not copy anything to the clipboard by itself.

Some operating-system protected surfaces (for example DRM content) may not be capturable. If capture fails, you can still enter a color by hand.
