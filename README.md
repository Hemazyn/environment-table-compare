# T24 Environment Compare

A web app that compares T24 (Temenos Transact) components between two environments: Development, System Integration Testing (SIT) and User Acceptance Testing (UAT). The user chooses a source and a target environment and presses **Compare**. The server extracts the components and returns the results. There are no file uploads.

Built with Next.js (App Router), React, strict TypeScript, Tailwind CSS v4 and pnpm.

## Setup

Requirements: Node.js 20.9 or newer and pnpm 12.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The app starts with the seeded mock connector. A visible **Demo data** badge shows that the results are simulated.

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

### Compare flow

- Two custom dropdowns choose the source environment and the target environment. The same environment cannot be chosen on both sides.
- **Compare** starts a server-side comparison and shows clear progress steps:
  1. Connecting to environments
  2. Extracting routines
  3. Extracting VERSION and ENQUIRY definitions
  4. Extracting table structures
  5. Extracting configuration records
  6. Extracting T24 migration records
  7. Comparing results
- Progress is streamed as newline-delimited JSON from one request. Results are fetched again from stateless route handlers, so nothing depends on server memory between requests. This works on Vercel serverless functions.
- **Summary** cards show matching, different, only in source and only in target. A separate **Extraction failed** count and a warning banner appear when an extraction partly fails. A failed extraction is never counted as matching.
- Results are grouped by module: Customer, Account, Arrangement Architecture, Lending, Funds Transfer, Standing Orders, Close of Business, and Other. The module filter uses these groups.

### Component types

Five tabs show the component types:

1. **Routines**: InfoBasic and Java source code.
2. **VERSION and ENQUIRY definitions**: their definition fields.
3. **Table structures**: fields, field types, lengths and value structure (single, multi-value, sub-value).
4. **Configuration records**: configuration records only, identified by `@ID`.
5. **T24 migration checks**: metadata records from the T24 pre-deployment checklist, with rule-based findings.

#### T24 migration checks

The **T24 migration checks** tab compares these record types between the source and target environments:

- **Environment parameters**: `OFS.SOURCE`, `IRIS.METADATA`
- **Code packaging**: `EB.API`, `PGM.FILE`, `FILE.CONTROL`, `VERSION.CONTROL`, `COMPANY`, `INTERCO.PARAMETER`
- **Local fields & metadata**: `LOCAL.REF.TABLE`, `LOCAL.TABLE`, `STANDARD.SELECTION`
- **Batch & services**: `TSA.SERVICE`, `TSA.WORKLOAD.PROFILE`, `BATCH`
- **Reference & security data**: `CURRENCY`, `COUNTRY`, `CATEGORY`, `TRANSACTION`, `FT.TXN.TYPE.CONDITION`, `USER`, `USER.SMS.GROUP`, `OVERRIDE.CLASS.DETAILS`

Each row shows the record, component type, category, module, status and the number of errors and warnings. Open **View** to see check findings and side-by-side field positions. The checks flag these risks:

- an endpoint, queue or file path in the target still points to a development value, or matches the source value
- local field slot position differs, or two target local fields use the same slot
- target `STANDARD.SELECTION` rebuild status is not `REBUILT`, or local fields differ while the selection is not rebuilt
- a supporting record (`EB.API`, `PGM.FILE`, `FILE.CONTROL`, `STANDARD.SELECTION`, `VERSION.CONTROL`, `LOCAL.TABLE`, `LOCAL.REF.TABLE`) is missing in the target
- `TSA.SERVICE` control status differs or is `AUTO` in UAT
- `TSA.WORKLOAD.PROFILE` agent or thread counts differ
- `BATCH` frequency, dependency or verification routine differs
- security and user profiles differ: do not overwrite the target from a lower environment
- reference data, multi-company setup or supporting record content differs
- caches need clearing after deployment of metadata or code

Check findings do not change any environment. They are shown on screen and included in CSV and `.xlsx` exports.

The app never extracts or compares customer, account, balance or transaction records. Table comparison uses the table structure only. The connector interface has no method for table rows. Migration records are metadata only; no passwords, API keys or certificates are returned.

### Multi-value and sub-value fields

A T24 record field can have multi-value and sub-value positions. The comparison compares these position by position: field name, multi-value position and sub-value position. Two values are not joined into one string before comparison.

The detail view shows both sides side by side:

- Routines show source and target lines with changed lines highlighted.
- Table structures show fields, types, lengths and value structures with changed cells highlighted.
- VERSION, ENQUIRY and configuration records show fields with each multi-value and sub-value position, with changed positions highlighted.

### Table, filters and pagination

- 20 results per page. Pagination uses Previous, Next, first, last, neighbouring pages and ellipsis gaps.
- Search, module filter, status filter and sorting run on the server.
- Selection stays across pages. **Select all matching** selects every filtered result across all pages.
- Clicking **View** opens a detail dialog. The dialog traps focus, closes on Escape or a backdrop click, and returns focus.

### Dismiss and Undo

- Dismiss one result or many selected results from the report.
- Dismissal only changes the report in this browser session. It never changes an environment.
- A notification offers **Undo** for the last dismissal batch. Undo puts the results back in the report.

### Export

- Export the selected results or all filtered results as CSV or `.xlsx`.
- CSV uses Papa Parse; `.xlsx` uses ExcelJS.
- Every header and body cell is protected against spreadsheet formula injection. Text that starts with `=`, `+`, `-`, `@`, a tab, a carriage return, or whitespace followed by one of those characters gets a leading apostrophe.
- The file never comes from an environment. A local download starts directly.

### Themes and custom components

No component library and no native `<select>` are used.

- **Dropdown**: listbox roles, arrow keys, Enter, Escape, outside-click close, disabled-option skipping and search for long lists.
- **DataTable**: sticky header, horizontal scroll, checkboxes, header checkbox, row actions, empty and loading states.
- **Modal** provides focus trapping, Escape and backdrop close, scroll lock and focus return for the detail dialog.
- **Pagination**, **Button**, icons, **UndoToast** and **StatusBadge** are built for this app. All buttons use a pointer cursor and keep a visible keyboard focus ring.
- Light and dark tokens live in `src/app/globals.css`. The theme follows the system by default; the header button toggles it and stores the choice locally.

## Demo data: what is simulated

The only implemented connector is `MockConnector` in `src/server/connectors/mock.ts`. Its data is seeded and invented, built from `src/server/connectors/mock-data.ts`. Each environment is generated separately for each request, so no state is kept between serverless requests.

For every environment it builds:

- at least 520 routines, with InfoBasic and Java source
- 70 VERSION definitions and 70 ENQUIRY definitions
- 120 table structures
- 160 configuration records with multi-value and sub-value fields
- 60 or more T24 migration records, including local fields, `STANDARD.SELECTION`, `EB.API`, `TSA.SERVICE`, `TSA.WORKLOAD.PROFILE`, `BATCH`, `OFS.SOURCE`, reference data and security profiles

The seeded recipes add deliberate differences for SIT and UAT:

- routines, definitions, tables, configuration records and migration records that are only in source or only in target
- changed routine lines
- changed definition and configuration record field positions, including sub-values
- changed table fields, field types, lengths and value structures
- migration findings: development endpoints and paths left in SIT or UAT, a local field slot collision, a pending `STANDARD.SELECTION` rebuild, missing supporting records, changed service status and agent counts, changed batch dependencies, elevated test users and changed reference data
- simulated read timeouts for a few items, so partial failures are shown as **Extraction failed**

All names, values, routine sources, migration records and check findings are invented for the demo. The simulated credentials are reference names such as `CRED.DEV.OFS`; they are not real secrets.

## Connecting a real T24 system

`RealT24Connector` in `src/server/connectors/real-t24.ts` is a documented stub. It does not guess how a real T24/Temenos Transact system is accessed. The project owner must decide and document the access method, such as TAFJ, Temenos Service or a read-only export API.

A real connector must implement the read-only `EnvironmentConnector` interface in `src/server/connectors/types.ts`:

- `testConnection`
- `listRoutines` / `getRoutine`
- `listVersions` / `getVersion`
- `listEnquiries` / `getEnquiry`
- `listTables` / `getTableStructure`
- `listConfigRecords` / `getConfigRecord`
- `listMigrationRecords` / `getMigrationRecord`

Each `list*` method returns one page. The connector must:

- keep every call read-only and add no write operations
- extract source code, definitions, table structures, configuration records and migration metadata only
- return multi-value and sub-value positions as nested arrays
- never read customer, account, balance or transaction records
- never return passwords, API keys, certificates or other secrets in migration records
- read credentials from server environment variables only

Connection settings are read in `src/server/config.ts` from server environment variables. They are never sent to the browser. The environments route returns only `id`, `label` and `demo`.

| Variable                                                   | Purpose                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------- |
| `T24_CONNECTOR`                                            | Default connector for all environments: `mock` (default). |
| `T24_DEV_CONNECTOR`                                        | Connector for Development: `mock` or `real`.              |
| `T24_DEV_BASE_URL`                                         | Base URL for Development (server only).                   |
| `T24_DEV_USERNAME`                                         | Read-only user for Development (server only).             |
| `T24_DEV_PASSWORD`                                         | Password or token for Development (server only).          |
| `T24_SIT_CONNECTOR`                                        | Same settings for System Integration Testing:             |
| `T24_SIT_BASE_URL`, `T24_SIT_USERNAME`, `T24_SIT_PASSWORD` | `CONNECTOR`, `BASE_URL`, `USERNAME`, `PASSWORD`.          |
| `T24_UAT_CONNECTOR`                                        | Same settings for User Acceptance Testing:                |
| `T24_UAT_BASE_URL`, `T24_UAT_USERNAME`, `T24_UAT_PASSWORD` | `CONNECTOR`, `BASE_URL`, `USERNAME`, `PASSWORD`.          |

When an environment uses the real connector, the stub throws a clear "not implemented" error. The screen shows that error and does not fall back to demo data.

## API routes

All route handlers are server-only, use the Node.js runtime and read no shared server state.

| Route                               | Method | Purpose                                                    |
| ----------------------------------- | ------ | ---------------------------------------------------------- |
| `/api/environments`                 | GET    | Environment choices and demo flags. No credentials.        |
| `/api/compare`                      | POST   | Streams progress events and the final summary as NDJSON.   |
| `/api/compare/routines`             | POST   | Routines list with server search, filter, sort and page.   |
| `/api/compare/definitions`          | POST   | VERSION and ENQUIRY definitions list.                      |
| `/api/compare/tables`               | POST   | Table structures list.                                     |
| `/api/compare/config-records`       | POST   | Configuration records list.                                |
| `/api/compare/t24-checks`           | POST   | T24 migration records with rule-based findings.            |
| `/api/compare/routine-detail`       | POST   | Side-by-side routine source with changed lines.            |
| `/api/compare/definition-detail`    | POST   | Definition fields with position-by-position changes.       |
| `/api/compare/table-detail`         | POST   | Side-by-side table fields with changed fields highlighted. |
| `/api/compare/config-record-detail` | POST   | Configuration record fields with position changes.         |
| `/api/compare/t24-check-detail`     | POST   | Migration record fields and check findings.                |
| `/api/compare/export`               | POST   | Filtered or selected export rows.                          |

List, detail and export requests accept `dismissed` keys. Dismissal is stored in browser state and sent with each request, so the stateless server returns the report without those results.

## Project structure

```text
src/
├── app/
│   ├── api/
│   │   ├── environments/route.ts
│   │   └── compare/
│   │       ├── route.ts
│   │       ├── routines/route.ts
│   │       ├── definitions/route.ts
│   │       ├── tables/route.ts
│   │       ├── config-records/route.ts
│   │       ├── t24-checks/route.ts
│   │       ├── routine-detail/route.ts
│   │       ├── definition-detail/route.ts
│   │       ├── table-detail/route.ts
│   │       ├── config-record-detail/route.ts
│   │       ├── t24-check-detail/route.ts
│   │       └── export/route.ts
│   ├── globals.css              Tailwind import, light/dark tokens, theme mapping
│   ├── icon.svg                 App icon
│   ├── layout.tsx               Metadata, theme bootstrap, root layout
│   └── page.tsx                 Server page that renders the client Workspace
├── components/
│   ├── dialog/                  Modal + barrel
│   ├── dropdown/                Dropdown, index.ts, Dropdown.test.tsx
│   ├── table/                   DataTable, Pagination, Checkbox + barrel
│   ├── ui/                      Button, Icons + barrel
│   └── workspace/               Workspace, ComparePanel, SummaryCards,
│                                ComponentResultsView, DetailDialog, StatusBadge,
│                                UndoToast, ThemeToggle + barrel, Workspace.test.tsx
├── lib/
│   ├── types.ts                 Shared strict types
│   ├── constants.ts             Component labels, modules, statuses, progress steps
│   ├── pagination.ts            Page ranges, page info, clamped slices
│   ├── export.ts                CSV/XLSX output and formula-injection protection
│   ├── api.ts                   Browser calls to the route handlers
│   ├── cn.ts                    className join helper
│   └── __tests__/               Export and pagination tests
└── server/
    ├── config.ts                Server environment settings and connector factory
    ├── http.ts                  Request validation and JSON responses
    ├── connectors/
    │   ├── types.ts             EnvironmentConnector interface and types
    │   ├── mock.ts              MockConnector
    │   ├── mock-data.ts         Seeded demo data generator
    │   ├── mock-migration-data.ts  Seeded T24 migration records
    │   └── real-t24.ts          Documented real connector stub
    ├── compare/
    │   ├── diff.ts              Line, multi-value position and table structure diffs
    │   ├── checks.ts            T24 migration record comparison and rules
    │   ├── engine.ts            Extraction and comparison for all component types
    │   └── report.ts            Summary, filtering, sorting, export rows
    └── __tests__/               Connector, comparison and route handler tests
```

There is no explicit `any` in the source. The upload, file parsing, row editing and environment rename code was removed.

## Tests

```bash
pnpm test
```

The suite covers:

- **Connector**: seeded data counts, pagination, deterministic data, multi-value positions, migration records, simulated failures, the real connector stub and environment choices without credentials.
- **Comparison**: line diffs, multi-value and sub-value comparison by position, table field/type/value structure differences, all comparison statuses, partial failures never matching, summary with dismissals, T24 migration record comparison and rule findings, server-side search/filter/sort/pagination and exports.
- **Route handlers**: environment route, validation errors, NDJSON progress stream and summary, list routes, T24 migration checks route, all detail routes, 404 detail, selected and filtered export.
- **Screens**: demo badge, two environment dropdowns, compare progress steps, summary, five tabs, server-side filters, routine/table/configuration/T24 check detail highlights, dismiss with Undo, selection across pages, selected export and a stream error.
- **Export**: formula-injection protection for CSV and XLSX, CSV escaping, workbook text cells, sheet names and file names.
- **Pagination and Dropdown**: page ranges, clamping and slices; roles, keyboard navigation, search, disabled options and outside click.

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
