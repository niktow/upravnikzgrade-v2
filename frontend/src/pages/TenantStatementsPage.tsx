import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

const API_BASE_URL =
  typeof import.meta.env.VITE_API_BASE_URL === "string" && import.meta.env.VITE_API_BASE_URL.trim() !== ""
    ? import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")
    : "/api/v1";

interface Entry {
  id: number;
  source: string;
  balance: number;
  unit_id: number;
  unit_identifier: string | null;
  date: string | null;
  type: "charge" | "payment";
  description: string;
  amount: number;
  period: string | null;
  pdf_available: boolean;
}

interface Response {
  data: Entry[];
  meta: {
    current_page: number;
    last_page: number;
    total: number;
  };
}

export function TenantStatementsPage() {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["tenant-statements", page],
    queryFn: () => apiGet<Response>(`/tenant/statements?page=${page}`),
  });

  const getPdfDownloadUrl = (entry: Entry): string => {
    const params = new URLSearchParams({
      unit_id: String(entry.unit_id),
      period: entry.period ?? "",
    });

    return `${API_BASE_URL}/tenant/statements/download?${params.toString()}`;
  };

  return (
    <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-indigo-900">Moja kartica — računi i uplate</h2>
      {query.isLoading ? <p className="text-indigo-700">Učitavanje...</p> : null}
      {query.isError ? <p className="text-red-600">Greška pri učitavanju.</p> : null}
      {query.data ? (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-indigo-200 text-indigo-700">
                <th className="px-2 py-2 font-medium">Datum</th>
                <th className="px-2 py-2 font-medium">Jedinica</th>
                <th className="px-2 py-2 font-medium">Opis</th>
                <th className="px-2 py-2 font-medium">Tip</th>
                <th className="px-2 py-2 font-medium">Iznos</th>
                <th className="px-2 py-2 font-medium">Saldo</th>
                <th className="px-2 py-2 font-medium">PDF</th>
              </tr>
            </thead>
            <tbody>
              {query.data.data.map((entry) => (
                <tr key={`${entry.source}-${entry.id}`} className="border-b border-indigo-100">
                  <td className="px-2 py-2 text-indigo-900">{entry.date ?? "-"}</td>
                  <td className="px-2 py-2 text-indigo-800">{entry.unit_identifier ?? "-"}</td>
                  <td className="px-2 py-2 text-indigo-800">{entry.description}</td>
                  <td className="px-2 py-2 text-indigo-800">{entry.type === "charge" ? "Zaduženje" : "Uplata"}</td>
                  <td className="px-2 py-2 text-indigo-900">{entry.amount.toFixed(2)} RSD</td>
                  <td className="px-2 py-2 text-indigo-900">{entry.balance.toFixed(2)} RSD</td>
                  <td className="px-2 py-2 text-indigo-900">
                    {entry.pdf_available && entry.period ? (
                      <a
                        href={getPdfDownloadUrl(entry)}
                        className="inline-flex items-center rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        Preuzmi PDF
                      </a>
                    ) : (
                      <span className="text-xs text-indigo-400">Nije dostupno</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex items-center justify-between gap-3 text-sm text-indigo-800">
            <span>Strana {query.data.meta.current_page} od {query.data.meta.last_page}</span>
            <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="disabled:opacity-40">Prethodna</button>
            <button type="button" disabled={page >= query.data.meta.last_page} onClick={() => setPage((current) => current + 1)} className="disabled:opacity-40">Sledeća</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
