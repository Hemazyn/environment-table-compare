# Environment Table Compare

A browser-only web app that compares exports of the same table from different software environments, such as development, system integration testing (SIT) and user acceptance testing (UAT). Columns are dynamic: load any `.csv` or `.xlsx` table and pick the column that identifies each row.

Built with Next.js (App Router), React, strict TypeScript, Tailwind CSS v4 and pnpm. Files are parsed, compared, deleted and exported in the browser. Nothing is sent to a server.

## Setup

Requirements: Node.js 20.9 or newer and pnpm 12.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

To try the app quickly, select **Load sample data** on the first screen. It creates 500 records for each of three environments.

## Scripts

| Command             | Purpose                                                   |
| ------------------- | --------------------------------------------------------- |
| `pnpm dev`          | Start the development server.                             |
| `pnpm build`        | Create a production build.                                |
| `pnpm start`        | Serve the production build.                               |
| `pnpm lint`         | Run ESLint.                                               |
| `pnpm typecheck`    | Run the TypeScript compiler with no output.               |
| `pnpm test`         | Run the Jest test suite.                                  |
| `pnpm test:watch`   | Run Jest in watch mode.                                   |
| `pnpm format`       | Format files with Prettier and sort Tailwind class names. |
| `pnpm format:check` | Check formatting without writing files.                   |

## Features

### Import

- Add `.csv` and `.xlsx` files with the file picker or by dropping them on the import panel.
- The environments panel can be collapsed from its header or from the **Environments** button in the app header. When it is hidden, the table views use the full width and a **Show environments** bar reopens it. Collapsing moves keyboard focus to the header toggle.
- **Import as** chooses the destination:
  - **New environment** (default): select or drop several files at once. Each file becomes one environment.
  - **Replace selected**: select or drop one file. It replaces the rows and columns of the selected environment, keeps that environment's name, clears its deleted-row markers and resets the Records view. A multi-file drop in this mode shows an error and changes nothing.
  - **Add to selected**: select or drop one or more files. A row whose identifier matches a row in the environment updates that row in place. If that row was deleted in this session, it becomes active again. Rows with new identifiers are appended to the end. Identifiers may not repeat inside one file. Every file must have the same column names as the environment (any order). The current view and other rows stay as they are. The source label shows the combined file names. Multiple files are applied in order.
- After a replacement, **Import as** returns to **New environment**. **Add to selected** stays selected so more files can be added. Selecting, removing or loading sample environments resets the target to **New environment**. If an import fails validation, the current environments stay unchanged.
- Rename, select and remove environments. Choose one baseline and one identifier column.
- Clear errors are shown for:
  - empty files or tables without data rows
  - unsupported file types
  - empty column names and repeated column names
  - data past the last named column
  - missing identifier column, empty identifiers and repeated identifiers
  - no column that can identify every row
  - more than one file when replacing the selected environment
  - columns that do not match the selected environment when adding rows
- The first imported table gets an inferred identifier (common names such as `id` or `record_id` first, then any column with unique, non-empty values). Later files must contain that column and pass the same checks.

### Views

- **Records** shows every active row in the selected environment. You can search all columns or one column, filter by row status against the baseline and sort by any column.
- **Differences** compares the selected environment with the baseline. It shows:
  - missing rows
  - extra rows
  - changed values (old value and new value)
  - missing columns
  - extra columns

  Each type has a colour, a row tint and a text label. Search, difference type, column filter and column sorting work on the difference table. A summary strip shows the count for each type.

### Selection, delete and Undo

- Records rows have checkboxes and icon-only actions with tooltips and accessible names: export as CSV, export as XLSX, edit and delete.
- **Edit** opens a custom dialog with every column of the row. The identifier must stay non-empty and unique among the other active rows. Saving updates the row in memory only, and the Records and Differences views update at once. Cancel, Escape and backdrop click close the dialog without saving; focus returns to the edit action.
- The header checkbox selects the current page. **Select all matching rows** selects every row that matches the current search and filters, across all pages.
- Selection stays when you move between pages. It is shown as a count and can be cleared.
- Delete one row or several selected rows. A custom dialog always asks for confirmation first.
- After a deletion, a notification offers **Undo** for the last delete batch. Undo puts rows back in their original positions.
- Deleting changes the data in memory only. The parsed source rows and the original file never change. The Differences view recalculates immediately.

### Export

- Export one row from its row actions, the selected rows or all filtered rows.
- Choose CSV or Excel (`.xlsx`).
- CSV export uses Papa Parse; `.xlsx` export uses ExcelJS.
- Every header and body cell is protected against spreadsheet formula injection. Text that starts with `=`, `+`, `-`, `@`, a tab, a carriage return, or whitespace followed by one of those characters gets a leading apostrophe.
- The file never leaves the browser. A local download starts directly.

### Pagination

- 20 rows per page.
- Previous and Next buttons, the first and last page, and the neighbours of the current page.
- Large gaps become an ellipsis, for example `1 … 6 7 8 … 25`. A gap of only one page shows that page instead.
- The footer shows text such as `Showing 121 to 140 of 500`.
- Search, filters and sorting return to page 1. After a deletion the page is clamped, so the user never lands on an empty page.

### Custom components

No component library and no native `<select>` are used.

- **Dropdown**: single choice, listbox roles, arrow-key navigation, Enter to select, Escape to close, outside-click close, disabled-option skipping and search for long lists (more than seven options by default).
- **DataTable**: sticky header, horizontal scroll, optional checkboxes, header checkbox, row actions, empty state and loading state.
- **Modal** provides focus trapping, Escape and backdrop close, scroll lock and focus return for **ConfirmDialog** and **EditRowDialog**.
- **Pagination**, **ConfirmDialog**, **EditRowDialog**, **Button**, icons and **UndoToast** are also built for this app. All buttons use a pointer cursor and keep a visible keyboard focus ring.
- Styling uses Tailwind CSS v4 classes in `className`. Light and dark tokens live in `src/app/globals.css`. The theme follows the system by default; the header button toggles it and stores the choice locally. Keyboard focus uses visible focus rings.

### Sample data

`Load sample data` builds three invented environments with a fixed seed (`20261222`):

- Development: 500 records, the baseline.
- System Integration Testing (SIT): 500 records with missing rows, extra rows, changed values and one extra column (`integration_batch`).
- User Acceptance Testing (UAT): 500 records with missing rows, extra rows, changed values, a missing column (`manager`) and one extra column (`acceptance_notes`).

All names, emails (`@example.test`), dates and other values are generated for the sample.

## Project structure

```text
src/
├── app/
│   ├── globals.css              Tailwind import, light/dark tokens, theme mapping
│   ├── icon.svg                 App icon
│   ├── layout.tsx               Metadata, theme bootstrap, root layout
│   └── page.tsx                 Server page that renders the client Workspace
├── components/
│   ├── dialog/                  Modal, ConfirmDialog, EditRowDialog + barrel
│   ├── dropdown/                Dropdown, index.ts, Dropdown.test.tsx
│   ├── table/                   DataTable, Pagination, Checkbox + barrel
│   ├── ui/                      Button, Icons + barrel
│   ├── views/                   RecordsView, DifferencesView + barrel
│   └── workspace/               Workspace, EnvironmentSidebar, EmptyLanding,
│                                UndoToast, ThemeToggle + barrel, Workspace.test.tsx
└── lib/
    ├── types.ts                 Shared strict types
    ├── pagination.ts            Page ranges, page info, clamped slices
    ├── parsing.ts               CSV/XLSX parsing, identifier checks
    ├── comparison.ts            Row, cell and column comparison, sorting/filtering
    ├── records.ts               Record search, status filters, sorting
    ├── export.ts                CSV/XLSX output and formula-injection protection
    ├── sample-data.ts           Seeded sample generator
    ├── workspace.ts             Pure environment state changes
    ├── cn.ts                    className join helper
    └── __tests__/               Logic tests
```

Parsing, comparison, export, preview/export filtering and pagination logic live in typed functions outside the components. There is no explicit `any` in the source.

## Tests

```bash
pnpm test
```

The suite covers:

- **Comparison logic**: missing rows, extra rows, changed values, missing/extra columns, equal tables, whitespace changes, identifier matching, sorting, filtering and summaries.
- **Pagination ranges**: ellipsis gaps, first/last pages, neighbours, clamping, zero rows, page info and slices.
- **Dropdown**: combobox/listbox/option roles, mouse selection, arrow keys, Enter, Escape, outside click, search, empty search results and disabled options.
- **Workspace UI**: custom confirm dialog, cancel, focus return, single row delete, no empty page, Undo restore, selection across pages, select-all matching rows and Differences updating after a Records delete; collapsing and reopening the environments panel; replacing the selected environment from a file upload; adding a file that restores a deleted row and adds a new row in the selected environment; editing a row with empty and repeated identifier validation and checking that the Differences count updates.
- **Export**: formula-injection protection for CSV and XLSX, CSV escaping, workbook text cells, sheet names and file names.
- **Parsing and workspace state**: CSV/XLSX parsing and errors, identifier validation, import rules, sample data counts/determinism, delete/restore, replacing an environment table, adding rows to an environment (column match, updating existing rows, restoring deleted rows, repeated identifiers in a file, source labels), editing a row in place and environment management.

## Quality commands

Run all checks before a change is complete:

```bash
pnpm format
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Prettier is configured in `.prettierrc` with `prettier-plugin-tailwindcss`, `tailwindStylesheet: "./src/app/globals.css"` and `tailwindFunctions: ["cn", "clsx"]` so class names are sorted in JSX and in the `cn()` helper.
