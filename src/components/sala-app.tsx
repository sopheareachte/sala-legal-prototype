"use client";

import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { AppShell } from "@/components/app-shell";
import { DBProvider, useDB, useSignedOut } from "@/lib/store";
import type { Permission } from "@/lib/permissions";
import { accessLabel } from "@/lib/permissions";
import { AuthView } from "@/views/auth";
import { AuditView } from "@/views/audit";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { View } from "@/lib/router";
import { useRoute } from "@/lib/router";
import { UIStateProvider, useUI } from "@/lib/ui-state";
import { DashboardView } from "@/views/dashboard";
import { CasesView } from "@/views/cases/cases-list";
import { CaseDetailView } from "@/views/cases/case-detail";
import { NewCaseDialog } from "@/views/cases/new-case-dialog";
import { ContractsView } from "@/views/contracts/contracts-list";
import { ContractDetailView } from "@/views/contracts/contract-detail";
import { NewContractDialog } from "@/views/contracts/new-contract-dialog";
import { ClientsView } from "@/views/clients/clients-view";
import { ClientDetailView } from "@/views/clients/client-detail";
import { ClientDialog } from "@/views/clients/client-dialog";
import { TeamView } from "@/views/team";
import { StaffDialog } from "@/views/team-dialog";
import { BillingView } from "@/views/billing";
import { CalendarView } from "@/views/calendar";
import { TemplatesView } from "@/views/templates";
import { SettingsView } from "@/views/settings";
import { SetupView } from "@/views/setup";
import { IntakeView } from "@/views/intake";
import { ReportsView } from "@/views/reports";
import { LibraryView, LawView } from "@/views/library";
import { RemindersView } from "@/views/reminders";
import { LangProvider, useT } from "@/lib/i18n";

const NEEDS: Partial<Record<View, Permission>> = {
  cases: "matters.view",
  case: "matters.view",
  contracts: "matters.view",
  contract: "matters.view",
  templates: "matters.view",
  clients: "clients.view",
  client: "clients.view",
  billing: "billing.view",
  team: "team.view",
  settings: "settings.manage",
  audit: "audit.view",
  intake: "clients.view",
  reports: "reports.view",
  reminders: "calendar.edit",
  library: "library.view",
  law: "library.view",
  setup: "settings.manage",
};

const PAGE_NAME: Partial<Record<View, string>> = {
  cases: "cases",
  case: "this case",
  contracts: "contracts",
  contract: "this contract",
  templates: "document templates",
  clients: "clients",
  client: "this client",
  billing: "billing",
  team: "the team list",
  settings: "firm settings",
  audit: "the audit trail",
  intake: "consultations",
  reports: "reports",
  reminders: "Telegram reminders",
  library: "the law library",
  law: "the law library",
  setup: "firm setup",
};

function NoAccess({ view }: { view: View }) {
  const { access, previewing } = useDB();
  const t = useT();
  const level = t(accessLabel(access));
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border bg-card p-8 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
        <ShieldX className="size-6 text-muted-foreground" />
      </div>
      <h1 className="mt-4 text-lg font-semibold">{t("You don't have access to {page}", { page: t(PAGE_NAME[view] ?? "this page") })}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {previewing
          ? t("You're previewing {level} access. A partner can change access levels on the Team page.", { level })
          : t("You have {level} access. A partner can change access levels on the Team page.", { level })}
      </p>
      <Button asChild className="mt-5">
        <a href="#dashboard">{t("Go to the dashboard")}</a>
      </Button>
    </div>
  );
}

function Gate() {
  const signedOut = useSignedOut();
  if (signedOut)
    return (
      <LangProvider>
        <AuthView />
      </LangProvider>
    );
  return <SignedIn />;
}

function SignedIn() {
  const { me, updateMe } = useDB();
  // Until the person picks a language, the one last used on this browser (for example on the sign-in screen) is kept.
  return (
    <LangProvider userLang={me.uiLang} onChange={(l) => updateMe({ uiLang: l })}>
      <Routes />
    </LangProvider>
  );
}

function Routes() {
  const { view, id } = useRoute();
  const { db, can } = useDB();
  const ui = useUI();

  if ((!db.firm.setupDone || view === "setup") && can("settings.manage")) return <SetupView />;

  const need = NEEDS[view];
  let page: React.ReactNode;
  if (need && !can(need)) page = <NoAccess view={view} />;
  else switch (view) {
    case "cases":
      page = <CasesView />;
      break;
    case "case":
      page = <CaseDetailView key={id} id={id!} />;
      break;
    case "contracts":
      page = <ContractsView />;
      break;
    case "contract":
      page = <ContractDetailView key={id} id={id!} />;
      break;
    case "clients":
      page = <ClientsView />;
      break;
    case "client":
      page = <ClientDetailView key={id} id={id!} />;
      break;
    case "team":
      page = <TeamView />;
      break;
    case "billing":
      page = <BillingView />;
      break;
    case "calendar":
      page = <CalendarView />;
      break;
    case "templates":
      page = <TemplatesView />;
      break;
    case "settings":
      page = <SettingsView />;
      break;
    case "audit":
      page = <AuditView />;
      break;
    case "intake":
      page = <IntakeView />;
      break;
    case "reports":
      page = <ReportsView />;
      break;
    case "reminders":
      page = <RemindersView />;
      break;
    case "library":
      page = <LibraryView />;
      break;
    case "law":
      page = <LawView key={id} id={id!} />;
      break;
    default:
      page = <DashboardView />;
  }
  return (
    <AppShell current={view}>
      {page}
      <NewCaseDialog open={ui.newCase} onOpenChange={ui.setNewCase} />
      <NewContractDialog open={ui.newContract} onOpenChange={ui.setNewContract} />
      <ClientDialog open={ui.newClient} onOpenChange={ui.setNewClient} />
      <StaffDialog open={ui.newStaff} onOpenChange={ui.setNewStaff} />
    </AppShell>
  );
}

export function SalaApp() {
  return (
    <DBProvider>
      <UIStateProvider>
        <TooltipProvider>
          <Gate />
          <Toaster position="bottom-right" closeButton />
        </TooltipProvider>
      </UIStateProvider>
    </DBProvider>
  );
}
