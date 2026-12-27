import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface ContractItem {
  id: number;
  title: string;
  vendor_name: string | null;
  housing_community_name: string | null;
  amount: number | null;
  payment_interval: string | null;
  status: "draft" | "active" | "expired" | "cancelled";
  start_date: string | null;
  end_date: string | null;
}

interface ContractListResponse {
  data: ContractItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    search: string;
  };
}

function statusLabel(status: ContractItem["status"]) {
  switch (status) {
    case "draft":
      return "U pripremi";
    case "active":
      return "Aktivan";
    case "expired":
      return "Istekao";
    case "cancelled":
      return "Otkazan";
    default:
      return status;
  }
}

export function ContractListPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("per_page", "20");

    if (search.trim() !== "") {
      params.set("search", search.trim());
    }

    return params.toString();
  }, [page, search]);

  const listQuery = useQuery({
    queryKey: ["contracts", page, search],
    queryFn: () => apiGet<ContractListResponse>(`/admin/contracts?${queryString}`),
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
          <h2 className="text-2xl font-semibold text-slate-900">Ugovori</h2>
          <p className="text-sm text-slate-600">Pretraga po nazivu, dobavljacu i zajednici.</p>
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
          <Link to="/admin/ugovori/nova" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Novi
          </Link>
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
                  <th className="px-2 py-2 font-medium">Naziv</th>
                  <th className="px-2 py-2 font-medium">Dobavljac</th>
                  <th className="px-2 py-2 font-medium">Zajednica</th>
                  <th className="px-2 py-2 font-medium">Iznos</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 font-medium">Akcija</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.data.map((contract) => (
                  <tr key={contract.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-900">{contract.title}</td>
                    <td className="px-2 py-2 text-slate-700">{contract.vendor_name ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{contract.housing_community_name ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-900">{contract.amount !== null ? `${contract.amount.toFixed(2)} RSD` : "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{statusLabel(contract.status)}</td>
                    <td className="px-2 py-2 text-slate-700">{`${contract.start_date ?? "-"} / ${contract.end_date ?? "-"}`}</td>
                    <td className="px-2 py-2">
                      <Link to={`/admin/ugovori/${contract.id}/uredi`} className="text-sm font-medium text-brand-700 hover:underline">
                        Uredi
                      </Link>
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
