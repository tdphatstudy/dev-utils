---
title: Data tools
---

The tools on this page work on structured text: JSON, YAML, HTML, XML and SQL, plus conversion between JSON and YAML. They all run on your machine and send no data anywhere.

## Opening and exporting files

Most editors have buttons to open a local UTF-8 file (up to 8 MB), download the result, and clear the content. If a file is larger than 8 MB, the app shows an error and does not read it. Many tools also have a **Save to Box** button that saves the result into the Default Secret Box. It can save only text, Markdown and JSON; see the page **Private Box and Keep**.

## JSON

### JSON Studio

Use it to format, minify and browse JSON.

- **Format** or **Minify** the content.
- Choose an indent of 2 or 4 spaces.
- Turn on "Sort keys" to order the keys.
- Switch between **Tree** and **Raw** views. Click a key in the tree to copy its path.
- **Sample** loads example data. **Undo** restores the input from before the last action.

Limits: input up to 8,388,608 characters, nesting up to 128 levels, and up to 250,000 values in tree view.

### JSON Diff

Compares two JSON documents, A and B. There are two views: by line or by tree. You choose what to compare:

- "Compare formatted JSON": ignores whitespace differences;
- "Compare original text": compares exactly what you typed;
- "Compare values by JSONPath": compares only the values a JSONPath expression selects.

"Swap A / B" exchanges the two sides and "Copy diff" copies the result. For large input, the identical beginning and end are grouped, and only the differing middle is shown in full.

### JSONPath

Runs a JSONPath expression on JSON and shows the result. Supported: `$`, `.key`, `[n]`, `[-n]`, `[*]`, `["key"]` and `..key`. Filters such as `[?(@.x > 1)]` are not supported. There are three output modes: paths with values, values only, or paths only.

### JSON Schema Validator

Checks a JSON document against a schema. Draft 7 and 2020-12 are supported. Click **Validate payload**.

Important limits:

- it stops at the first failure and does not list all of them;
- it shows at most 200 findings;
- it refuses schemas that use external `$ref`, nested `$id`, dynamic or recursive reference keywords, content keywords, and custom vocabularies.

### Data Reconciliation

Compares two lists of JSON records and shows records that were added, missing or changed. You enter the record ID field as a JSON pointer, for example `/id`, and can enter a list of fields to ignore. Click **Reconcile records**.

Limits: up to 20,000 objects per side; the first 1,000 rows are shown; each row reports at most 100 changed fields. The report contains only row numbers and pointers, never values, so it is relatively safe to copy elsewhere.

## YAML

### YAML Studio

Formats and validates YAML and converts it to JSON, with a tree view. Two format modes:

- **Format**: keeps comments and aliases (`&` anchors and `*` references);
- **Normalize via JSON**: goes through JSON, so it removes comments and aliases.

If you need to keep comments, do not use the second mode.

### YAML Diff

Like JSON Diff, but for YAML. The compare-original-text option includes comments.

## HTML and XML

### HTML Studio

Formats and minifies HTML, lets you choose the indent, checks structure, and shows a static preview. The preview disables scripts and remote resources, so the previewed page runs no code and loads no images from the network.

### XML Studio

Formats and minifies XML, lets you choose the indent, and checks whether the XML is well-formed.

## SQL

### SQL Studio

Formats or minifies SQL statements. Dialects: Generic SQL, MySQL, MariaDB, PostgreSQL, SQL Server (T-SQL), SQLite, Oracle (PL/SQL), BigQuery, Snowflake. Options include indent and uppercase keywords.

Note: the tool is mainly for formatting. For "Generic SQL", syntax checking is close to MySQL. For Oracle (PL/SQL), syntax is not fully validated. Do not treat a "valid" result as proof that a statement runs on a real database. The tool does not connect to any database.

Limits: up to 1 MiB, 50,000 tokens, 1,000 statements and depth 100. Each job has a 5-second time limit. If it times out, you get Cancel and Retry buttons.

## Convert

### Convert File Ext

Converts between JSON and YAML, in both directions. Choose "From" and "To" (or use "Swap"), and choose the indent. This tool does not convert to CSV, XML or other formats.

To convert images, use **Image Convert** (see the page **Text, files and utilities**).
