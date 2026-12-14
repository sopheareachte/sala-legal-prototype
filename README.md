# Sala: legal case management prototype (Cambodia)

A clickable UI prototype of a case management web app for a Cambodian law firm.
It shows the screens and the flow only: all data is sample data kept in your
browser (localStorage). There is no backend, no login and nothing is sent anywhere.

Built with Next.js (App Router), shadcn/ui components, Magic UI style animations
(motion), Tiptap for the document editor and dnd-kit for the kanban boards.

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Other scripts:

- `npm run build` makes a static export in `out/`.
- `npm run preview` builds and then makes `preview/`, a self-contained copy with
  relative asset paths you can host from any folder.
- `npm run lint` runs ESLint.

To start over with fresh sample data, open Firm settings and press
"Reset sample data" (or clear the site's localStorage).

## What is in it

- **First run setup:** firm name (English and Khmer), logo, address, email, phone,
  VAT TIN, all optional, then lawyers and staff (name, ID, photo). "Skip and use the
  sample firm" loads Mekong Law Group.
- **Dashboard:** today's hearings and deadlines, my tasks, active cases and
  contracts, billing totals in USD and KHR, recent activity.
- **Cases:** create a case (civil, criminal, commercial, labor, family, land and
  property, administrative), pick the court, assign lawyers, add or pick a
  client. Each case has an overview, calendar with reminders, to do list, kanban
  board, documents, billing (invoices and receipts) and legal documents written
  from sample templates in an editor.
- **Contracts:** lease, sale, gift, loan, service, employment and power of
  attorney. Add parties (name, phone, address, birthday, Khmer ID or passport),
  draft from a template in the editor, documents, billing, to do, kanban, calendar.
- **Clients (CRM):** every client with their cases, contracts, invoices,
  documents, notes and timeline.
- **Team:** lawyers and staff, roles, bar numbers, workload.
- **Billing:** all invoices and receipts, payment recording, printable invoice
  with VAT 10% and KHR conversion.
- **Calendar** for the whole firm, and a **Templates** library.
- **Consultations (intake)** with a conflict-of-interest check before a matter opens.
- **Time and expenses** per matter, turned into invoice lines at the firm's hourly rate.
- **Hearing log** with outcomes, and appeal deadlines counted from the judgment date
  (sample day counts; weekends skipped, public holidays not counted).
- **Contract versions** with a side-by-side comparison.
- **Telegram reminders** (simulated) for hearings, deadlines and unpaid invoices.
- **Reports:** billing, collections, hours and matters by lawyer.
- **Law library:** searchable in Khmer and English, with a panel beside the contract
  and legal document editors that inserts citations and links articles to a matter.
  The seeded laws are sample summaries, not official text; check the Royal Gazette.
- **Client document checklist:** the papers each matter needs, ticked off as they
  arrive, and a list in Khmer and English to send the client by Telegram or email.
- **Khmer interface:** every screen can switch between English and Khmer.

## Design choices

- **Routing:** one page with hash routes (`#cases`, `#case-c1`, `#contract-k1`
  and so on) so the static build works anywhere, including inside a sandboxed
  preview frame. In a real app these would be normal Next.js routes.
- **shadcn/ui and Magic UI:** the component files in `src/components/ui` and
  `src/components/magicui` follow the shadcn "nova" style and Magic UI's
  components, written in by hand because the registries could not be reached when
  this was built. You can replace any of them with the CLI versions, for example
  `npx shadcn@latest add button` or `npx shadcn@latest add @magicui/number-ticker`.
- **Cambodian context:** courts (Courts of First Instance, Court of Appeal,
  Supreme Court, Arbitration Council, NCAC, Cadastral Commission), Khmer names,
  Phnom Penh and provincial addresses, +855 phone numbers, Khmer ID and passport
  numbers, USD with KHR at a set rate (4,100 by default, editable in settings).
- **Khmer labels** appear beside the English ones in the menu and on case and
  contract types. They should be checked by a native speaker.
- **Templates** for legal documents and contracts are samples to show the editor
  flow. They are not legal advice and are not reviewed for use under Cambodian law.
- **Colours:** a deep blue and a red taken from the Cambodian flag, with dark mode.
- **Screen sizes:** works on phones, tablets and wide screens. The sidebar becomes a
  menu on small screens, lists switch to cards on phones, table columns appear as
  their box gets wider (Tailwind container queries), boards and tab bars scroll
  sideways, and the month calendar shows coloured bars instead of titles on phones.

## Where things live

- `src/lib`: types, constants (case types, courts, contract types), sample data,
  templates, the in-browser store and the hash router.
- `src/components`: app shell, shared pieces and the case/contract building blocks
  (tasks, kanban, calendar, documents, billing, editor).
- `src/views`: one folder or file per screen.
