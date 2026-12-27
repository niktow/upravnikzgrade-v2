import { createBrowserRouter, Navigate } from "react-router-dom";
import { adminResourceItems } from "./admin/catalog";
import { RequireAuth } from "./auth/RequireAuth";
import { AppLayout } from "./layouts/AppLayout";
import { AdminLayout } from "./layouts/AdminLayout";
import { TenantLayout } from "./layouts/TenantLayout";
import { AdminHomePage } from "./pages/AdminHomePage";
import { AnnouncementFormPage } from "./pages/AnnouncementFormPage";
import { AnnouncementListPage } from "./pages/AnnouncementListPage";
import { AdminResourcePage } from "./pages/AdminResourcePage";
import { AdminUnitsPage } from "./pages/AdminUnitsPage";
import { BankAccountFormPage } from "./pages/BankAccountFormPage";
import { BankAccountListPage } from "./pages/BankAccountListPage";
import { BankTransactionFormPage } from "./pages/BankTransactionFormPage";
import { BankTransactionListPage } from "./pages/BankTransactionListPage";
import { ContractFormPage } from "./pages/ContractFormPage";
import { ContractListPage } from "./pages/ContractListPage";
import { DocumentFormPage } from "./pages/DocumentFormPage";
import { DocumentListPage } from "./pages/DocumentListPage";
import { ExpenseFormPage } from "./pages/ExpenseFormPage";
import { ExpenseListPage } from "./pages/ExpenseListPage";
import { GenerateBillingStatementsPage } from "./pages/GenerateBillingStatementsPage";
import { LetterheadDocumentPage } from "./pages/LetterheadDocumentPage";
import { HomeRedirectPage } from "./pages/HomeRedirectPage";
import { HousingCommunityFormPage } from "./pages/HousingCommunityFormPage";
import { HousingCommunityListPage } from "./pages/HousingCommunityListPage";
import { InspectionFormPage } from "./pages/InspectionFormPage";
import { InspectionListPage } from "./pages/InspectionListPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OwnerFormPage } from "./pages/OwnerFormPage";
import { OwnerListPage } from "./pages/OwnerListPage";
import { ReportingPage } from "./pages/ReportingPage";
import { AssemblyMeetingFormPage } from "./pages/AssemblyMeetingFormPage";
import { AssemblyMeetingListPage } from "./pages/AssemblyMeetingListPage";
import { TenantHomePage } from "./pages/TenantHomePage";
import { TenantAnnouncementsPage } from "./pages/TenantAnnouncementsPage";
import { TenantBalancePage } from "./pages/TenantBalancePage";
import { TenantExpensesPage } from "./pages/TenantExpensesPage";
import { TenantStatementsPage } from "./pages/TenantStatementsPage";
import { UnitLedgerFormPage } from "./pages/UnitLedgerFormPage";
import { UnitLedgerListPage } from "./pages/UnitLedgerListPage";
import { BankStatementImportPage } from "./pages/BankStatementImportPage";
import { ManualBankStatementPage } from "./pages/ManualBankStatementPage";
import { BillingStatementListPage } from "./pages/BillingStatementListPage";
import { UnitFormPage } from "./pages/UnitFormPage";
import { UnitTypePricingFormPage } from "./pages/UnitTypePricingFormPage";
import { UnitTypePricingListPage } from "./pages/UnitTypePricingListPage";
import { UnauthorizedPage } from "./pages/UnauthorizedPage";
import { VendorFormPage } from "./pages/VendorFormPage";
import { VendorListPage } from "./pages/VendorListPage";
import { VendorInvoiceFormPage } from "./pages/VendorInvoiceFormPage";
import { VendorInvoiceListPage } from "./pages/VendorInvoiceListPage";

const adminResourceRoutes = adminResourceItems.flatMap((resource) => {
  if (resource.path === "jedinice") {
    return [
      {
        path: resource.path,
        element: <AdminUnitsPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <UnitFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <UnitFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "stambene-zajednice") {
    return [
      {
        path: resource.path,
        element: <HousingCommunityListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <HousingCommunityFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <HousingCommunityFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "vlasnici") {
    return [
      {
        path: resource.path,
        element: <OwnerListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <OwnerFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <OwnerFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "troskovi") {
    return [
      {
        path: resource.path,
        element: <ExpenseListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <ExpenseFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <ExpenseFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "kartice-stanova") {
    return [
      {
        path: resource.path,
        element: <UnitLedgerListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <UnitLedgerFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <UnitLedgerFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "ugovori") {
    return [
      {
        path: resource.path,
        element: <ContractListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <ContractFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <ContractFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "bankovni-racuni") {
    return [
      {
        path: resource.path,
        element: <BankAccountListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <BankAccountFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <BankAccountFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "pristigli-racuni") {
    return [
      {
        path: resource.path,
        element: <VendorInvoiceListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <VendorInvoiceFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <VendorInvoiceFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "transakcije") {
    return [
      {
        path: resource.path,
        element: <BankTransactionListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <BankTransactionFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <BankTransactionFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "cenovnik") {
    return [
      {
        path: resource.path,
        element: <UnitTypePricingListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <UnitTypePricingFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <UnitTypePricingFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "dobavljaci") {
    return [
      {
        path: resource.path,
        element: <VendorListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <VendorFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <VendorFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "oglasi") {
    return [
      {
        path: resource.path,
        element: <AnnouncementListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <AnnouncementFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <AnnouncementFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "inspekcije") {
    return [
      {
        path: resource.path,
        element: <InspectionListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <InspectionFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <InspectionFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "skupstine") {
    return [
      {
        path: resource.path,
        element: <AssemblyMeetingListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <AssemblyMeetingFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <AssemblyMeetingFormPage mode="edit" />,
      },
    ];
  }

  if (resource.path === "dokumenti") {
    return [
      {
        path: resource.path,
        element: <DocumentListPage />,
      },
      {
        path: `${resource.path}/nova`,
        element: <DocumentFormPage mode="create" />,
      },
      {
        path: `${resource.path}/:id/uredi`,
        element: <DocumentFormPage mode="edit" />,
      },
    ];
  }

  return [
    {
      path: resource.path,
      element: <AdminResourcePage title={resource.label} mode="list" />,
    },
    {
      path: `${resource.path}/nova`,
      element: <AdminResourcePage title={resource.label} mode="create" />,
    },
    {
      path: `${resource.path}/:id/uredi`,
      element: <AdminResourcePage title={resource.label} mode="edit" />,
    },
  ];
});

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <LoginPage />
      }
    ],
  },
  {
    path: "/",
    element: <HomeRedirectPage />,
  },
  {
    path: "/portal",
    element: <Navigate to="/tenant" replace />,
  },
  {
    path: "/portal/racuni",
    element: <Navigate to="/tenant/racuni" replace />,
  },
  {
    path: "/portal/oglasi",
    element: <Navigate to="/tenant/oglasi" replace />,
  },
  {
    path: "/portal/stanje",
    element: <Navigate to="/tenant/stanje" replace />,
  },
  {
    path: "/portal/troskovi",
    element: <Navigate to="/tenant/troskovi" replace />,
  },
  {
    element: <RequireAuth roles={["admin", "manager"]} />,
    children: [
      {
        path: "/admin",
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <AdminHomePage />,
          },
          {
            path: "units",
            element: <Navigate to="/admin/jedinice" replace />,
          },
          {
            path: "generisi-racune",
            element: <GenerateBillingStatementsPage />,
          },
          {
            path: "memorandum",
            element: <LetterheadDocumentPage />,
          },
          {
            path: "uvoz-izvoda",
            element: <BankStatementImportPage />,
          },
          {
            path: "rucni-unos-izvoda",
            element: <ManualBankStatementPage />,
          },
          {
            path: "izdati-racuni",
            element: <BillingStatementListPage />,
          },
          {
            path: "reporting",
            element: <ReportingPage />,
          },
          ...adminResourceRoutes,
        ],
      },
    ],
  },
  {
    element: <RequireAuth roles={["tenant"]} />,
    children: [
      {
        path: "/tenant",
        element: <TenantLayout />,
        children: [
          {
            index: true,
            element: <TenantHomePage />,
          },
          {
            path: "racuni",
            element: <TenantStatementsPage />,
          },
          {
            path: "oglasi",
            element: <TenantAnnouncementsPage />,
          },
          {
            path: "stanje",
            element: <TenantBalancePage />,
          },
          {
            path: "troskovi",
            element: <TenantExpensesPage />,
          },
        ],
      },
    ],
  },
  {
    path: "/unauthorized",
    element: <UnauthorizedPage />,
  },
  {
    path: "*",
    element: <NotFoundPage />,
  }
]);
