import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface DocumentItem {
  id: number;
  title: string;
  category: string | null;
  issued_at: string | null;
  file_extension: string;
  documentable_type: string | null;
}

interface DocumentListResponse {
  data: DocumentItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    search: string;
  };
}

function typeLabel(value: string | null): string {
  if (!value) {
    return "-";
  }

  const labels: Record<string, string> = {
    "App\\Models\\HousingCommunity": "Zajednica",
    "App\\Models\\Inspection": "Inspekcija",
    "App\\Models\\AssemblyMeeting": "Skupstina",
    "App\\Models\\Contract": "Ugovor",
    "App\\Models\\Expense": "Trosak",
  };

  return labels[value] ?? value;
}

export function DocumentListPage() {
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
    queryKey: ["documents", page, search],
    queryFn: () => apiGet<DocumentListResponse>(`/admin/documents?${queryString}`),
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
          <h2 className="text-2xl font-semibold text-slate-900">Dokumenti</h2>
          <p className="text-sm text-slate-600">Pretraga po nazivu, kategoriji i putanji fajla.</p>
        </div>
        <div className="flex w-full gap-2 md:w-auto">
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} onKeyDown={(event) => event.key === "Enter" && applySearch()} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-brand-500 focus:ring md:w-72" placeholder="Pretraga..." />
          <button type="button" onClick={applySearch} className="rounded-md bg-brand-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">Trazi</button>
          <Link to="/admin/dokumenti/nova" className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Novi</Link>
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
                  <th className="px-2 py-2 font-medium">Kategorija</th>
                  <th className="px-2 py-2 font-medium">Datum</th>
                  <th className="px-2 py-2 font-medium">Tip fajla</th>
                  <th className="px-2 py-2 font-medium">Povezano sa</th>
                  <th className="px-2 py-2 font-medium">Akcija</th>
                </tr>
              </thead>
              <tbody>
                {listQuery.data.data.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-900">{item.title}</td>
                    <td className="px-2 py-2 text-slate-700">{item.category ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.issued_at ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.file_extension ? item.file_extension.toUpperCase() : "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{typeLabel(item.documentable_type)}</td>
                    <td className="px-2 py-2"><Link to={`/admin/dokumenti/${item.id}/uredi`} className="text-sm font-medium text-brand-700 hover:underline">Uredi</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-sm text-slate-600">
            <p>Ukupno: <span className="font-medium text-slate-900">{listQuery.data.meta.total}</span> | Strana <span className="font-medium text-slate-900">{listQuery.data.meta.current_page}</span> od <span className="font-medium text-slate-900">{listQuery.data.meta.last_page}</span></p>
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
