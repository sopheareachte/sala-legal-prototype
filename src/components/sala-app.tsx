"use client";

import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { AppShell } from "@/components/app-shell";
import { DBProvider, useDB } from "@/lib/store";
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

function Routes() {
  const { view, id } = useRoute();
  const { db } = useDB();
  const ui = useUI();

  if (!db.firm.setupDone || view === "setup") return <SetupView />;

  let page: React.ReactNode;
  switch (view) {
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
          <Routes />
          <Toaster position="bottom-right" richColors closeButton />
        </TooltipProvider>
      </UIStateProvider>
    </DBProvider>
  );
}
