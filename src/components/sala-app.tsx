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
  setup: "firm setup",
};

function NoAccess({ view }: { view: View }) {
  const { access, previewing } = useDB();
  return (
    <div className="mx-auto mt-10 max-w-md rounded-lg border bg-card p-8 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
        <ShieldX className="size-6 text-muted-foreground" />
      </div>
      <h1 className="mt-4 text-lg font-semibold">You don&apos;t have access to {PAGE_NAME[view] ?? "this page"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {previewing ? "You're previewing" : "You have"} {accessLabel(access)} access. A partner can change access levels on the Team page.
      </p>
      <Button asChild className="mt-5">
        <a href="#dashboard">Go to the dashboard</a>
      </Button>
    </div>
  );
}

function Gate() {
  const signedOut = useSignedOut();
  if (signedOut) return <AuthView />;
  return <Routes />;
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
