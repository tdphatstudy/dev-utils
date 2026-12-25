---
title: Network and API
---

The **Network** group has tools for APIs, DNS, IP addresses, a mock server, local domains, network ports and SSH keys. Only **HTTP Client**, **DNS Lookup** and the SSH **Test connection (TCP)** send data over the network, and only when you press run. The other tools run on your machine.

## HTTP Client

Sends one HTTP request and shows the response.

1. Choose the method: GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS.
2. Enter the URL. Only `http://` and `https://` are accepted, up to 8,192 characters, and the URL must not contain a user name or password.
3. Fill in **Params**, **Headers** and **Body**. Body types are None, JSON, Raw, `x-www-form-urlencoded`, and Form data (multipart, text fields only, no file upload).
4. Choose a **Timeout**: 5, 15, 30 or 60 seconds (default 30 seconds).
5. Click **Send**, or press `Ctrl+Enter`. A Cancel button is available while sending.

The result has a **Response** section and a **Code** section. Code generates an equivalent snippet for cURL (Bash), PowerShell 7, JavaScript fetch, Axios (Node.js), Python requests, HTTPie, Go net/http and Java HttpClient. Use "Copy snippet" to copy it.

Limits:

- up to 200 headers, at most 64 KB in total;
- the request body is at most 5 MB of text; GET and HEAD carry no body;
- Host, Content-Length and Transfer-Encoding are managed by the app;
- redirects are not followed: you receive the redirect response itself;
- a response larger than 5 MB produces an error;
- binary or non-UTF-8 responses are shown as Base64 ("Copy Base64");
- only one request runs at a time;
- an invalid TLS certificate makes the request fail.

HTTP Client does not store what you type in session history.

## DNS Lookup

Looks up DNS records for a domain. Record types: A, AAAA, MX, TXT, CNAME, NS, SRV, SOA and PTR. Enter an IP address for a reverse lookup. Click **Lookup**.

The tool uses the DNS servers configured on your machine and does not read the hosts file, so its result can differ from what a browser sees if you have a hosts mapping. Each lookup has a 5-second timeout. Only one lookup runs at a time.

## URL Tools

Parse, encode and decode URLs. Three encoding modes: URI component, Whole URL, and Form / query value (spaces become `+`). "Reverse using output" moves the output into the input and swaps the operation.

## IP / CIDR

Two jobs:

- **IP info**: enter an IPv4 or IPv6 address to learn whether it is private, loopback, link-local or multicast;
- **IPv4 CIDR**: enter a CIDR block to see the network address, prefix length, netmask, broadcast address, first host, last host and number of usable hosts. /31 has its own note.

## API Contract Review

Reads an OpenAPI 3.0.x or 3.1.x specification as JSON or YAML and lists problems. If you also paste a specification into the "Target OpenAPI (optional)" box, the tool compares the two and reports changes at three levels: **Breaking**, **Review**, **Informational**.

Limits: only local `$ref` references (a JSON Pointer inside the same document) are understood; at most 1,000 findings are shown; input up to 2 MiB. The tool does not call any API and does not fetch remote files.

## Mock API

Runs a fake HTTP server on your machine so a frontend can call it. The server listens only on `127.0.0.1` (it is not exposed to your LAN), on a port from 1024 to 65535; the example default is 4010.

Main buttons: **Start server**, **Stop server**, **Apply changes**, **Import YAML**, **Export YAML**, **Copy YAML**, **Copy base URL**, **Add endpoint**, **Save endpoint**, **Save response**, **Load example configuration**, and the **Try rules** tab to try a request against the current rules.

### YAML example

This example defines one endpoint, `GET /api/users/:id`. If the request has no `Authorization` header it returns 401. Otherwise it returns 200.

```yaml
version: 1
name: User detail API
port: 4010
cors:
  enabled: true
  origins:
    - http://localhost:*
    - http://127.0.0.1:*
endpoints:
  - id: user-detail
    name: User detail
    method: GET
    path: /api/users/:id
    responses:
      - id: unauthorized
        name: Missing token
        when:
          all:
            - source: header
              key: authorization
              operator: missing
        status: 401
        body: {error: Token is required}
      - id: default
        name: User (fallback)
        status: 200
        bodyType: json
        body: {id: 1, name: Sam, active: true}
```

Paste this YAML into the tool (or click **Import YAML**), choose **Start server**, then try it:

```powershell
curl.exe -i http://127.0.0.1:4010/api/users/42
curl.exe -i -H "Authorization: Bearer x" http://127.0.0.1:4010/api/users/42
```

The first call returns 401 and the second returns 200.

### Rules to remember

- Each endpoint has a list of responses. The first response whose condition (`when`) matches is used.
- The last response must be a fallback with no `when`. Every response before it must have a `when`.
- Condition sources: `header`, `query`, `path`, `body`. Operators: `exists`, `missing`, `equals`, `notEquals`, `contains`, `gt`, `gte`, `lt`, `lte`.
- `status` is 200 to 599. `delayMs` is 0 to 10000 (0 to 10 seconds).
- Paths match in endpoint order. Put `/users/me` before `/users/:id`.
- An unknown path returns 404. A known path with a different method returns 405.
- When CORS is enabled it needs at least one origin. If CORS is disabled, requests that carry an Origin header are rejected.
- YAML aliases, custom tags and duplicate keys are rejected. CORS control headers (starting with `access-control-`) and `Set-Cookie` cannot be set.
- Limits: YAML and bodies 1 MiB; 100 endpoints; 20 responses per endpoint; 50 response headers.

### Lifecycle

- While the server runs, editing an endpoint only changes a draft. Click **Apply changes** so the server uses the new configuration.
- Changing the port needs **Stop server** and then **Start server**. "Apply changes" rejects a new port.
- Closing the main window does not stop the server. It keeps running in the tray until you Stop it or Quit DevFusion, and it does not start again the next time you open the app.
- The configuration and the activity log live in RAM and are not written to disk. The log has only the method, route template, rule name, status and time, with no URL, headers or request body. At most 100 entries are kept.
- Stopping the server clears the configuration and the log. **Export YAML** first if you want to keep the configuration.
- The exported YAML is plain text. Do not put real data or secrets in sample responses.

## Local Domains

Points a domain name (for example `app.test`) at your machine so you can open a service on a loopback port by a memorable name. The tool does two things: it adds entries to the system hosts file and runs a local reverse proxy to the loopback HTTP port you specify.

Things to know:

- It needs administrator permission. On Windows the app uses PowerShell and a UAC prompt to edit the hosts file.
- At most 16 mappings.
- The proxy uses ports 80 and 443 by default; the alternate ports are 8080 and 8443. Change them with **Apply ports**.
- The target must be an HTTP loopback address. WebSocket is forwarded.
- Limits: 8 MiB per request, 64 concurrent connections, a 30-second wait for the target, and 120 seconds of WebSocket idle time.
- HTTPS needs `mkcert` already installed on your PATH. The app does not install `mkcert`. Click **Setup HTTPS** to create the app's own CA. **Remove HTTPS trust** removes that CA.
- The `.app`, `.dev` and `.page` domains always need HTTPS.
- If you map a real domain, it is overridden on your machine until you disable the mapping.

Main buttons: **Save mapping**, **Enable mapping**, **Disable**, **Disable all**, **Open**, **Copy URL for {domain}**, **Remove mapping**, **Check address**.

Mappings keep working while the app is in the tray. When you Quit DevFusion, the app tries to remove the hosts entries. If that is interrupted (for example by a crash), the tool shows "Local overrides need attention". Use **Remove local overrides**, **Resume mapping** or **Restore hosts entry** to clean up.

## Port Manager

Lists processes that are listening on a TCP port (LISTEN state only). Filter by port, PID or process name. Each process is in one of two tiers:

- **Application** (green): a simple confirmation;
- **System** (amber): you must type a confirmation phrase.

The **Kill** button ends the process. This closes every port that process is listening on, not just one. DevFusion will not stop itself, protected PIDs, or known critical system processes.

This is a real action on your machine: stopping the wrong process can lose that application's unsaved work.

## SSH Keys & Hosts

Manages your SSH config file and keys. The default folder is `~/.ssh`. Change it with "Set SSH dir…" and "Set config…". Two tabs: **Hosts** and **Keys**.

### Hosts

Add or edit an entry: Alias (Host), HostName, User, Port, IdentityFile. When writing, the app creates `config.bak` and preserves other directives, comments and order. `Include` and `Match` are not resolved.

### Keys

Generate an Ed25519 or RSA key pair (2048, 3072 or 4096 bits; default 4096), in OpenSSH format, with no passphrase. If you choose "Replace existing pair (keeps a recovery copy)" or delete a key, the app keeps a recovery copy inside the SSH folder, in a subfolder whose name starts with `.devutils-key-backup-`. **Restore key** never overwrites an existing key. **Rename key** does not update IdentityFile in the config; edit it yourself.

Private key content is not loaded into the interface.

### Test connection (TCP)

Tries to open a TCP connection to a host and port (1 to 65535). The default timeout is 5 seconds (500 to 30,000 ms). It only tells you whether the port is reachable. It does not authenticate over SSH and does not check the host key.
