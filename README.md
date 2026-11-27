# Viarizon One

![Viarizon One](src/assets/Viarizon%20One-Photoroom.png)

**Viarizon One** is a Windows desktop CRM for managing customers, prospects, projects, commercial documents, and follow-up in one place. It is built with Electron, JavaScript, Express, and interchangeable data stores.

| | |
| --- | --- |
| Product version | 27.1 |
| Build name | Northstar27.1 |
| Platform | Windows x64 (portable build) |
| Data stores | JSON, SQLite, MySQL / MariaDB |

## Features

- Customer and prospect records for B2B and B2C, including multiple contacts and addresses.
- Configurable sales pipeline, activities, tasks, deadlines, and a dashboard for upcoming and overdue work.
- Project tracking with customer links, status, dates, budget, and document references.
- Quote, invoice, contract, and specification document creators, with PDF preview and export.
- CRM drafts, document numbering, invoice payment tracking, and credit-note drafts based on issued invoices.
- Shared product and service catalog, reusable contract-clause library, and company profile settings.
- Search, server-side filtering and pagination, CSV import preview/export, PDF file storage, and archival/restore workflows.
- Light and dark themes, compact or comfortable density, and user-level preferences.

## Download

The portable Windows build is produced as `Viarizon-One-Portable.exe` in `portable/`. To create it locally, follow the build instructions below. GitHub Actions also runs the test suite and Windows packaging workflow for pushes and pull requests.

## Requirements

- Windows 10 or later (x64)
- Node.js and npm for development or local packaging

## Getting started

```bash
git clone https://github.com/Tellier-Neo/Viarizon-Suite-ITN.git
cd Viarizon-Suite-ITN
npm install
npm start
```

The application starts with a local JSON profile by default. Choose or change the active data store from **Settings → Data storage**.

### Build the portable Windows app

```bash
npm run build
```

The portable executable is written to `portable/Viarizon-One-Portable.exe`. The Windows icon and product branding are configured in `package.json` and `src/assets/`.

### Run the automated checks

```bash
npm test
```

## Data storage

| Engine | Intended use | Notes |
| --- | --- | --- |
| JSON | Single computer | Atomic file writes and locking; not intended for concurrent multi-computer writes. |
| SQLite | Single computer | Local relational database with versioned schema migrations. |
| MySQL / MariaDB | Shared or business database | Remote connections require TLS. Use a least-privilege database account. |

Storage configuration, connection testing, data transfer, backup export, and restore are available in the application settings. A transfer copies and validates data without automatically deleting the source. Backups can include personal customer data and stored PDFs; protect them accordingly. Do not use a synchronized folder as a multi-writer database for JSON or SQLite.

The local Express API binds to `127.0.0.1` on an ephemeral port and requires a per-launch token. MySQL credentials configured through the Windows application are protected using Electron's secure storage where available.

### User data and shared settings

Appearance preferences are stored in the Electron user-data directory. The active storage profile is kept separately there. Company profile, document preferences, numbering, catalog entries, and the contract-clause library are stored in the selected CRM database so that installations using the same database can share them.

## Documents and numbering

The document generators can reserve numbers from a central registry that is also used when CRM drafts are issued. Available formats include sequential, calendar-based, fiscal-year, random, and manual numbering, with optional prefixes. Generated drafts can be saved to a customer and optionally linked to a project; exported PDFs can also be archived in the CRM.

Invoices support partial and full payment records. An issued invoice can be used to create a credit-note draft with its original lines. Issued documents are locked against editing.

Document templates are generic and configurable. Review the fields, taxes, and required wording for each use case. The application does not certify legal, tax, or electronic-invoicing compliance.

## Project structure

```text
src/
├── assets/              # Application PNG and Windows icon
├── storage/             # JSON, SQLite, and MySQL/MariaDB adapters and schema
├── main.js              # Electron main process, windows, and PDF handling
├── preload.js           # Restricted renderer-to-main API
├── server.js            # Authenticated local CRM API
├── main.html             # Application shell and navigation
├── page-main.js          # Module routing and dashboard
├── clientdatabase.js     # Customers, projects, drafts, files, and CRM views
├── storage-settings.js   # Preferences, storage, catalog, and shared clauses
├── devis.js              # Quote creator
├── facture.js            # Invoice creator
├── contrats.js           # Contract creator
└── cahiercharges.js      # Specification document creator
```

## Security and privacy

- Viarizon One does not provide application user accounts or per-person roles. Shared database access follows the configured database account's permissions.
- Keep database credentials, backups, customer records, and exported PDFs in protected locations.
- The application API is intended for local use and should not be exposed to a network.
- The repository's generic contract clauses and document templates are editable starting points, not legal advice.

## Known limitations

- The primary release target is Windows x64. Other operating systems are not release acceptance targets.
- MySQL / MariaDB compatibility should be validated against the actual server version and deployment configuration.
- Legal and tax wording, retention policies, privacy notices, and regulated invoicing requirements require review by qualified professionals for the intended jurisdiction.
- Code signing requires the publisher's own certificate and is not included in the build configuration.

## Contributing

Changes should preserve the storage-adapter contract and include automated coverage for API or persistence behavior. Run `npm test` before submitting a pull request. The CI workflow runs tests and builds the Windows portable application.

## License

No open-source license has been selected yet. Unless a license is added to this repository, all rights remain with the copyright holder.
