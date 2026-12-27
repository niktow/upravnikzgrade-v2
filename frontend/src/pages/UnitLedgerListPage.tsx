import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface UnitLedgerItem {
  id: number;
  source: "manual" | "invoice" | "bank";
  balance: number;
  unit_identifier: string | null;
  housing_community_name: string | null;
  date: string | null;
  type: "charge" | "payment";
  description: string;
  amount: number;
  period: string | null;
}

interface UnitLedgerListResponse {
  data: UnitLedgerItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    search: string;
  };
}

function typeLabel(type: UnitLedgerItem["type"]) {
  return type === "charge" ? "Zaduzenje" : "Uplata";
}

export function UnitLedgerListPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [unitId, setUnitId] = useState("");

  const optionsQuery = useQuery({
    queryKey: ["unit-ledger-options"],
    queryFn: () => apiGet<{ data: { units: { id: number; name: string }[] } }>("/admin/unit-ledgers/options"),
  });

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("per_page", "20");
    if (unitId) params.set("unit_id", unitId);
    if (search.trim() !== "") {
      params.set("search", search.trim());
    }
    return params.toString();
  }, [page, search, unitId]);

  const listQuery = useQuery({
    queryKey: ["unit-ledgers", page, search, unitId],
    queryFn: () => apiGet<UnitLedgerListResponse>(`/admin/unit-ledgers?${queryString}`),
    placeholderData: (previousData) => previousData,
  });

  const applySearch = () => {
    setPage(1);
    setSearch(searchInput);
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Kartice stanova</h2>
          <p className="text-sm text-slate-600">Hronološki pregled računa, uplata i ručnih stavki. Saldo se računa za svaki stan, bez povezivanja uplate sa računom.</p>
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
          <Link to="/admin/kartice-stanova/nova" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Nova
          </Link>
        </div>
      </div>

      <label className="block max-w-md space-y-1 text-sm text-slate-700">
        <span>Stan</span>
        <select value={unitId} onChange={(event) => { setUnitId(event.target.value); setPage(1); }} className="w-full rounded-md border border-slate-300 px-3 py-2">
          <option value="">Svi stanovi</option>
          {optionsQuery.data?.data.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
        </select>
      </label>
      {optionsQuery.isError ? <p className="text-sm text-red-600">Greška pri učitavanju stanova.</p> : null}
      {listQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
      {listQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju podataka.</p> : null}

      {listQuery.data ? (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-2 py-2 font-medium">Stan</th>
                  <th className="px-2 py-2 font-medium">Zajednica</th>
                  <th className="px-2 py-2 font-medium">Datum</th>
                  <th className="px-2 py-2 font-medium">Tip</th>
                  <th className="px-2 py-2 font-medium">Opis</th>
                  <th className="px-2 py-2 font-medium">Iznos</th>
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 font-medium">Saldo stana</th>
                  <th className="px-2 py-2 font-medium">Akcija</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.data.map((item) => (
                  <tr key={`${item.source}-${item.id}`} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-900">{item.unit_identifier ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.housing_community_name ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.date ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{typeLabel(item.type)}</td>
                    <td className="px-2 py-2 text-slate-700">{item.description}</td>
                    <td className="px-2 py-2 text-slate-900">{item.amount.toFixed(2)} RSD</td>
                    <td className="px-2 py-2 text-slate-700">{item.period ?? "-"}</td>
                    <td className="px-2 py-2 font-medium text-slate-900">{item.balance.toFixed(2)} RSD</td>
                    <td className="px-2 py-2">
                      {item.source === "invoice" ? "Izdati račun" : (
                        <Link to={item.source === "bank" ? `/admin/transakcije/${item.id}/uredi` : `/admin/kartice-stanova/${item.id}/uredi`} className="text-sm font-medium text-brand-700 hover:underline">
                          {item.source === "bank" ? "Uredi uplatu" : "Uredi"}
                        </Link>
                      )}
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
