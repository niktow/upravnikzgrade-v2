import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface BankTransactionOptionsResponse {
  data: {
    bank_accounts: OptionItem[];
    owners: OptionItem[];
    units: OptionItem[];
    expenses: OptionItem[];
  };
}

interface BankTransactionItem {
  id: number;
  bank_account_name: string | null;
  direction: "credit" | "debit";
  amount: number;
  transaction_date: string | null;
  value_date: string | null;
  counterparty_name: string | null;
  owner_name: string | null;
  unit_identifier: string | null;
  status: "recorded" | "reconciled" | "pending";
  statement_number: number | null;
  statement_date: string | null;
  import_batch_key: string | null;
  source: string | null;
}

interface BankTransactionListResponse {
  data: BankTransactionItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    search: string;
  };
}

interface TransactionFilterState {
  direction: "" | "credit" | "debit";
  status: "" | "recorded" | "reconciled" | "pending";
  bankAccountId: string;
  ownerId: string;
  unitId: string;
  unitAssignment: "all" | "assigned" | "unassigned";
  amountMin: string;
  amountMax: string;
  dateFrom: string;
  dateTo: string;
  statementNumber: string;
  statementDate: string;
  source: "" | "pdf_import" | "manual_entry";
}

const defaultFilters: TransactionFilterState = {
  direction: "",
  status: "",
  bankAccountId: "",
  ownerId: "",
  unitId: "",
  unitAssignment: "all",
  amountMin: "",
  amountMax: "",
  dateFrom: "",
  dateTo: "",
  statementNumber: "",
  statementDate: "",
  source: "",
};

function statusLabel(status: BankTransactionItem["status"]) {
  switch (status) {
    case "recorded":
      return "Evidentirano";
    case "reconciled":
      return "Uskladjeno";
    case "pending":
      return "Na cekanju";
    default:
      return status;
  }
}

function directionLabel(direction: BankTransactionItem["direction"]) {
  return direction === "credit" ? "Uplata" : "Isplata";
}

export function BankTransactionListPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [draftFilters, setDraftFilters] = useState<TransactionFilterState>(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState<TransactionFilterState>(defaultFilters);

  const optionsQuery = useQuery({
    queryKey: ["bank-transaction-options"],
    queryFn: () => apiGet<BankTransactionOptionsResponse>("/admin/bank-transactions/options"),
  });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("per_page", "20");

    if (search.trim() !== "") {
      params.set("search", search.trim());
    }

    if (appliedFilters.direction !== "") {
      params.set("direction", appliedFilters.direction);
    }

    if (appliedFilters.status !== "") {
      params.set("status", appliedFilters.status);
    }

    if (appliedFilters.bankAccountId !== "") {
      params.set("bank_account_id", appliedFilters.bankAccountId);
    }

    if (appliedFilters.ownerId !== "") {
      params.set("owner_id", appliedFilters.ownerId);
    }

    if (appliedFilters.unitId !== "") {
      params.set("unit_id", appliedFilters.unitId);
    }

    if (appliedFilters.unitAssignment !== "all") {
      params.set("unit_assignment", appliedFilters.unitAssignment);
    }

    if (appliedFilters.amountMin !== "") {
      params.set("amount_min", appliedFilters.amountMin);
    }

    if (appliedFilters.amountMax !== "") {
      params.set("amount_max", appliedFilters.amountMax);
    }

    if (appliedFilters.dateFrom !== "") {
      params.set("date_from", appliedFilters.dateFrom);
    }

    if (appliedFilters.dateTo !== "") {
      params.set("date_to", appliedFilters.dateTo);
    }

    if (appliedFilters.statementNumber !== "") {
      params.set("statement_number", appliedFilters.statementNumber);
    }

    if (appliedFilters.statementDate !== "") {
      params.set("statement_date", appliedFilters.statementDate);
    }

    if (appliedFilters.source !== "") {
      params.set("source", appliedFilters.source);
    }

    return params.toString();
  }, [appliedFilters, page, search]);

  const listQuery = useQuery({
    queryKey: ["bank-transactions", page, search, appliedFilters],
    queryFn: () => apiGet<BankTransactionListResponse>(`/admin/bank-transactions?${queryString}`),
    placeholderData: (previousData) => previousData,
  });

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  const applyFilters = () => {
    setPage(1);
    setAppliedFilters(draftFilters);
  };

  const resetFilters = () => {
    setPage(1);
    setDraftFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
  };

  const applyMissingUnitScenario = () => {
    const scenarioFilters: TransactionFilterState = {
      ...defaultFilters,
      amountMin: "2000",
      unitAssignment: "unassigned",
      source: "pdf_import",
    };

    setSearchInput("");
    setSearch("");
    setPage(1);
    setDraftFilters(scenarioFilters);
    setAppliedFilters(scenarioFilters);
  };

  const formatStatement = (item: BankTransactionItem): string => {
    if (item.statement_number !== null) {
      const suffix = item.statement_date ? ` (${item.statement_date})` : "";
      return `${item.statement_number}${suffix}`;
    }

    if (item.import_batch_key) {
      return `Batch ${item.import_batch_key.slice(0, 14)}`;
    }

    return "-";
  };

  const sourceLabel = (source: string | null): string => {
    if (source === "pdf_import") {
      return "PDF uvoz";
    }

    if (source === "manual_entry") {
      return "Ručni unos";
    }

    return source ? source : "Rucno";
  };

  const bankAccounts = optionsQuery.data?.data.bank_accounts ?? [];
  const owners = optionsQuery.data?.data.owners ?? [];
  const units = optionsQuery.data?.data.units ?? [];

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Transakcije</h2>
          <p className="text-sm text-slate-600">Pretraga po racunu, referenci, drugoj strani i vlasniku.</p>
        </div>
        <div className="flex w-full gap-2 md:w-auto">
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && applySearch()}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-brand-500 focus:ring md:w-72"
            placeholder="Pretraga..."
          />
          <button type="button" onClick={applySearch} className="rounded-md bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
            Trazi
          </button>
          <Link to="/admin/transakcije/nova" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Nova
          </Link>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700">Filteri po kolonama</h3>
            <p className="text-xs text-slate-600">Primer: iznos od 2000, bez jedinice, samo PDF uvoz.</p>
          </div>
          <button type="button" onClick={applyMissingUnitScenario} className="rounded-md border border-brand-300 bg-white px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
            Brzi filter: &gt;= 2000 bez jedinice
          </button>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm text-slate-700">
            <span>Smer</span>
            <select value={draftFilters.direction} onChange={(event) => setDraftFilters((current) => ({ ...current, direction: event.target.value as TransactionFilterState["direction"] }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Svi smerovi</option>
              <option value="credit">Uplate</option>
              <option value="debit">Isplate</option>
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Status</span>
            <select value={draftFilters.status} onChange={(event) => setDraftFilters((current) => ({ ...current, status: event.target.value as TransactionFilterState["status"] }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Svi statusi</option>
              <option value="recorded">Evidentirano</option>
              <option value="reconciled">Uskladjeno</option>
              <option value="pending">Na cekanju</option>
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Bankovni racun</span>
            <select value={draftFilters.bankAccountId} onChange={(event) => setDraftFilters((current) => ({ ...current, bankAccountId: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Svi racuni</option>
              {bankAccounts.map((account) => (
                <option key={account.id} value={account.id}>{account.name}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Vlasnik</span>
            <select value={draftFilters.ownerId} onChange={(event) => setDraftFilters((current) => ({ ...current, ownerId: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Svi vlasnici</option>
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>{owner.name}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Jedinica</span>
            <select value={draftFilters.unitId} onChange={(event) => setDraftFilters((current) => ({ ...current, unitId: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Sve jedinice</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>{unit.name}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Raspored po jedinici</span>
            <select value={draftFilters.unitAssignment} onChange={(event) => setDraftFilters((current) => ({ ...current, unitAssignment: event.target.value as TransactionFilterState["unitAssignment"] }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="all">Sve</option>
              <option value="assigned">Sa jedinicom</option>
              <option value="unassigned">Bez jedinice</option>
            </select>
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Iznos od</span>
            <input type="number" min="0" step="0.01" value={draftFilters.amountMin} onChange={(event) => setDraftFilters((current) => ({ ...current, amountMin: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Iznos do</span>
            <input type="number" min="0" step="0.01" value={draftFilters.amountMax} onChange={(event) => setDraftFilters((current) => ({ ...current, amountMax: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Datum od</span>
            <input type="date" value={draftFilters.dateFrom} onChange={(event) => setDraftFilters((current) => ({ ...current, dateFrom: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Datum do</span>
            <input type="date" value={draftFilters.dateTo} onChange={(event) => setDraftFilters((current) => ({ ...current, dateTo: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Broj izvoda</span>
            <input type="number" min="0" value={draftFilters.statementNumber} onChange={(event) => setDraftFilters((current) => ({ ...current, statementNumber: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Datum izvoda</span>
            <input type="date" value={draftFilters.statementDate} onChange={(event) => setDraftFilters((current) => ({ ...current, statementDate: event.target.value }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" />
          </label>

          <label className="space-y-1 text-sm text-slate-700">
            <span>Izvor</span>
            <select value={draftFilters.source} onChange={(event) => setDraftFilters((current) => ({ ...current, source: event.target.value as TransactionFilterState["source"] }))} className="w-full rounded-md border border-slate-300 bg-white px-3 py-2">
              <option value="">Svi izvori</option>
              <option value="pdf_import">PDF uvoz</option>
              <option value="manual_entry">Ručni unos</option>
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={applyFilters} className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700">
            Primeni filtere
          </button>
          <button type="button" onClick={resetFilters} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Reset
          </button>
        </div>
      </div>

      {listQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
      {listQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju podataka.</p> : null}

      {listQuery.data ? (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-2 py-2 font-medium">Datum</th>
                  <th className="px-2 py-2 font-medium">Izvod</th>
                  <th className="px-2 py-2 font-medium">Racun</th>
                  <th className="px-2 py-2 font-medium">Smer</th>
                  <th className="px-2 py-2 font-medium">Iznos</th>
                  <th className="px-2 py-2 font-medium">Druga strana</th>
                  <th className="px-2 py-2 font-medium">Vlasnik/Jedinica</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Akcija</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.data.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-700">{item.transaction_date ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">
                      <div className="font-medium text-slate-900">{formatStatement(item)}</div>
                      <div className="text-xs text-slate-500">{sourceLabel(item.source)}</div>
                    </td>
                    <td className="px-2 py-2 text-slate-900">{item.bank_account_name ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{directionLabel(item.direction)}</td>
                    <td className="px-2 py-2 text-slate-900">{item.amount.toFixed(2)} RSD</td>
                    <td className="px-2 py-2 text-slate-700">{item.counterparty_name ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{`${item.owner_name ?? "-"} / ${item.unit_identifier ?? "-"}`}</td>
                    <td className="px-2 py-2 text-slate-700">{statusLabel(item.status)}</td>
                    <td className="px-2 py-2">
                      <div className="flex flex-col items-start gap-1">
                        <Link to={`/admin/transakcije/${item.id}/uredi`} className="text-sm font-medium text-brand-700 hover:underline">
                          Uredi
                        </Link>
                        {item.source === "manual_entry" && item.import_batch_key ? (
                          <Link to={`/admin/rucni-unos-izvoda?batch_key=${encodeURIComponent(item.import_batch_key)}`} className="text-sm font-medium text-brand-700 hover:underline">
                            Dodaj stavku u izvod
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-sm text-slate-600">
            <p>
              Ukupno: <span className="font-medium text-slate-900">{listQuery.data.meta.total}</span> | Strana{" "}
              <span className="font-medium text-slate-900">{listQuery.data.meta.current_page}</span> od{" "}
              <span className="font-medium text-slate-900">{listQuery.data.meta.last_page}</span>
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={listQuery.data.meta.current_page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50">Prethodna</button>
              <button type="button" disabled={listQuery.data.meta.current_page >= listQuery.data.meta.last_page} onClick={() => setPage((value) => Math.min(listQuery.data?.meta.last_page ?? value, value + 1))} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50">Sledeca</button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
