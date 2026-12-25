---
title: Charts and diagrams
---

These two tools draw charts from a data table and diagrams on a canvas or from Mermaid code. Both run on your machine. Data lives only in memory, so export a project if you want to continue later.

## Chart Studio

### Purpose

Turn a table of numbers into a chart and export it to a file.

### Chart types

Line, area, bar, stacked bar, pie, donut, scatter, bubble, histogram, box plot, heatmap and radar.

### Steps

1. Enter data in the grid, or import a `.csv` or `.json` file. You can also edit the text source in the "JSON / CSV source" area, then click **Apply data** (or "Revert source" to discard the change).
2. Choose the chart type.
3. Map the columns, depending on the chart type: Category / X column, Group / Y category, Bubble size column, Histogram bins, Value columns, and Chart title.
4. Click **Draw chart**.
5. Export the result.

An empty cell is treated as a gap only in line and area charts. Undo and Redo are available.

### Export

- **Export project**: a `.chart.json` file, default name `Untitled.chart.json`. Use it to reopen the chart later.
- **Export CSV**: has a "Protect spreadsheet formulas" option. When on, cells that a spreadsheet could read as a formula get an apostrophe prefix so they are not run.
- **Export SVG**.
- **Export PNG**: transparent or white background. The image can be at most 4096 pixels on its longest side and at most 8 Mi pixels (8 × 1,048,576) in total.

### Limits

| Item | Limit |
| --- | --- |
| Input data | 1 MiB of characters |
| Rows | 5,000 |
| Columns | 24 |
| Cell length | 200 characters |
| Column name length | 80 characters |
| Value magnitude | 1e12 |
| Value series | 8 |
| Plotted values | 12,000 |
| Groups | 32 |
| Slices (pie, donut) | 200 |
| Axes (radar) | 32 |

Chart Studio does not store its data in session history.

## Diagram Studio

### Purpose

Draw diagrams two ways: drag shapes on the **Canvas**, or write **Mermaid source**.

### Canvas

Built-in shapes: Rectangle, Rounded rectangle, Ellipse, Decision, Database and Note. Tools: Select, Connect, Pan canvas. There are also Duplicate shape, Delete selected, Snap to grid, zoom, Fit, align and distribute, and a Properties panel.

Controls:

| Action | How |
| --- | --- |
| Zoom | `Ctrl` (or `Cmd`) + mouse wheel; or pinch on a trackpad |
| Pan | Hold `Space` and drag; or two-finger scroll on a trackpad |
| Select more | `Shift` + click |
| Select all | `Ctrl+A` |
| Duplicate | `Ctrl+D` |
| Delete | `Delete` |
| Zoom by key | `+` and `-` |
| Fit | `0` |
| Move a shape | Arrow keys |

### Mermaid source

Six types are supported: Flowchart, Sequence, Class, ER, State and Gantt.

This is a bounded subset of Mermaid, processed entirely on your machine. Links, images, HTML and embedded configuration are disabled. Some Mermaid syntax you use on other platforms may therefore not work here.

### Save and export

- Save and open projects as `.diagram.json` files.
- Export SVG, export PNG, and export the source ("Export source").

### Limits

| Item | Limit |
| --- | --- |
| Shapes | 150 |
| Connections | 200 |
| Project size | 1 MiB |
| SVG size | 2 MiB |
| Mermaid source | up to 16 KiB, 200 lines, 150 statements, depth 20 |

Diagram Studio also does not store its data in session history.
