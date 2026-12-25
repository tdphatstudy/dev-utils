---
title: Security and security testing
---

This page covers the **Security** group and the **Hacking / Security Testing** group. The Security tools run entirely on your machine and do not write their input to history or drafts. The Security Testing group has tools that send real network requests, so the rules for using it are at the end of the page.

## Secure Random

Generates random values using the cryptographically secure random generator of Web Crypto. Three tabs:

- **Password**: length 8 to 64; turn a–z, A–Z, 0–9 and Symbols on or off. The tool shows an entropy estimate based on the alphabet (an upper bound) and warns when it is too weak for sensitive use;
- **Random bytes**: 8 to 128 bytes, shown as Hex or Base64;
- **UUID v4**.

## Key Generator

Generates asymmetric key pairs. Algorithms: Ed25519, RSA (2048, 3072 or 4096 bits; default 2048), ECDSA P-256, P-384, P-521, and X25519 (key agreement only, not signing).

Output: the private key as PKCS#8 PEM (hidden until you click **Reveal private key**), the public key as SPKI PEM, and the public key in OpenSSH format (not for X25519). Keys stay in memory until you click **Clear keys** or leave the tool. If you need to keep a key, copy it and store it somewhere safe before clearing. To generate an SSH key and save it as a file in the SSH folder, use **SSH Keys & Hosts** in the Network group.

## Hash

Computes MD5, SHA-1, SHA-256 or SHA-512 of a piece of UTF-8 text. MD5 and SHA-1 are flagged "Not recommended for security-sensitive use": do not use them to store passwords or to authenticate. To hash a file, use **File Hash** (see the page **Text, files and utilities**).

## HMAC

Computes an HMAC with SHA-256, SHA-512 or SHA-1. The key and the message are treated as UTF-8. Output is Hex or Base64. The key is not saved.

## JWT

Three modes: **Decode**, **Verify** and **Sign (HS)**.

- **Decode** reads the header and payload. It does not check the signature and uses no key. Decoded values are untrusted.
- **Verify** checks the signature using an HMAC secret (HS256/384/512) or a PEM public key (RS, ES), with Web Crypto on your machine. It does not validate issuer, audience or application authorization, and it does not fetch keys from remote URLs. A valid signature does not mean the token is allowed to be used.
- **Sign (HS)** creates a token from a payload and a secret. The payload must be a JSON object, not an array, `null` or a single value.

You can paste a token with a `Bearer` prefix. The secret is not saved.

## AES-GCM

Encrypts and decrypts text with a password. The tool derives a key with PBKDF2-SHA256 using 100,000 iterations, then encrypts with AES-256-GCM. The output is Base64 in a DevFusion-specific format (it contains the salt, the IV and the ciphertext).

Note:

- it can only be decrypted with the same password used to encrypt;
- the password is not saved and cannot be recovered;
- the output format is DevFusion's own, so other AES tools cannot read it directly.

## Environment Compare

Compares two `KEY=value` inputs (for example `.env` files) to show which keys differ or are missing. Values are read literally. If a key appears more than once, the last assignment wins and the duplicate is flagged. Each side is limited to 256 Ki characters and 5,000 lines.

The report contains no values, so it is relatively safe to copy elsewhere. A **Differences only** filter is available.

## Security testing

The **Hacking / Security Testing** group contains: **API Stress Test**, **Hash Lab**, **HTTP Security Headers**, **CORS Policy Probe** and **JWT Security Review**.

### Rules for use

Before you use each tool you see a "Security testing warning" box and must click **Agree**. The warning says: only test systems you own or are authorized to test; do not attack, do not access without permission, do not search for other people's passwords and do not disrupt services.

Follow it. Use these tools only on your own systems, or on systems where you have written permission to test. Your agreement lasts only until you fully quit DevFusion, and you are asked again for each tool.

None of the tools in this group writes its input to history or drafts.

### API Stress Test

Sends many HTTP requests to an API of yours to measure response time and error rate. Three presets are provided: **Quick check**, **Baseline** and **Sustained load**. Click **Start stress test**.

Fixed limits:

- 1 to 10,000 requests;
- at most 50 request starts per second;
- at most 20 concurrent requests;
- at most 600 seconds;
- each request has a timeout of at most 30 seconds;
- body up to 64 KiB, headers up to 16 KiB;
- each response is read up to 256 KiB, with a total response budget of 128 MiB;
- redirects are not followed;
- the app runs only one stress test at a time.

This is not a heavy load generator. Do not point it at someone else's system.

### Hash Lab

Two modes:

- **Text → hash**: **Generate hash** (MD5, SHA-1, SHA-256, SHA-512);
- **Hash → candidate search**: you enter a hexadecimal hash and the tool tries each candidate string from your list (one per line) or generated from an alphabet, to see whether any produces exactly that hash.

It does not decode hashes. It only tries candidates, and only for raw, unsalted hashes on systems you are authorized to test (for example, checking whether your own password is weak). It does not support bcrypt or Argon2.

Limits: the list is at most 1 Mi characters, 100,000 lines, and 1,024 characters per line; at most 10,000,000 attempts; at most 600 seconds. A **Stop** button is available. A match stays hidden until you click **Reveal match**.

### HTTP Security Headers

Checks the security headers that an API or page returns. Two sources: **Live endpoint** (one GET or HEAD request, no redirects, normal TLS validation, up to 30 seconds, reads up to 256 KiB), or **Paste response headers** to check without sending any request. The report contains the check results and header names, not the raw header values.

### CORS Policy Probe

Sends two explicit requests to a URL, OPTIONS (preflight) and GET, using an origin you choose. Each request takes at most 10 seconds and 256 KiB. The tool sends no cookies, no Authorization value and follows no redirects. The "credentialed access" option is only an analysis setting and sends no credentials. The result is a policy observation for one origin, not a browser exploit test.

### JWT Security Review

Reviews a token's policy: algorithm, issuer, audience and maximum lifetime. It does not verify the signature (unlike the **Verify** mode of JWT above). The token is limited to 64 Ki characters. The report omits decoded claim values.
