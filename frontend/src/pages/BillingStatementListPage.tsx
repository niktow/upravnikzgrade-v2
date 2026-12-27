import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "/api/v1";

interface StatementItem {
  id: number;
  period: string;
  period_label: string;
  has_pdf: boolean;
}

interface UnitSummaryItem {
  unit_id: number;
  unit_identifier: string | null;
  owner_names: string[];
  opening_balance: number;
  charges: number;
  payments: number;
  closing_balance: number;
  statements: StatementItem[];
  bank_statements: {
    bank_account_id: number;
    statement_number: number | null;
    statement_date: string | null;
  }[];
}

interface OptionItem {
  id: number;
  name: string;
}

interface StatementsResponse {
  data: UnitSummaryItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface OptionsResponse {
  data: {
    communities: OptionItem[];
    units: OptionItem[];
  };
}

export function BillingStatementListPage() {
  const [communityId, setCommunityId] = useState("");
  const [page, setPage] = useState(1);

  const optionsQuery = useQuery({
    queryKey: ["billing-statement-options"],
    queryFn: () => apiGet<OptionsResponse>("/admin/billing-statements/options"),
  });

  const queryParams = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), per_page: "25" });
    if (communityId) params.set("housing_community_id", communityId);
    return params.toString();
  }, [page, communityId]);

  const query = useQuery({
    queryKey: ["billing-statements", "summary", queryParams],
    queryFn: () => apiGet<StatementsResponse>(`/admin/billing-statements/summary?${queryParams}`),
  });

  const getPdfDownloadUrl = (unitId: number, item: StatementItem) => {
    const params = new URLSearchParams({ unit_id: String(unitId), period: item.period });
    return `${API_BASE_URL}/admin/billing-statements/download?${params.toString()}`;
  };

  const meta = query.data?.meta;

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Izdati računi</h2>
        <p className="text-sm text-slate-600">Zbirni pregled aktivnih jedinica: početno stanje 0, izdati računi i bankovne uplate, uz ručne stavke kartice. Uplate se ne povezuju sa pojedinačnim računima.</p>
        <p className="text-xs text-slate-500">Pozitivan saldo je dug, a negativan pretplata. Početno stanje bankovnog računa nije deo salda stanova.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-1 text-sm text-slate-700">
          <span>Stambena zajednica</span>
          <select
            value={communityId}
            onChange={(e) => { setCommunityId(e.target.value); setPage(1); }}
            className="w-full rounded-md border border-slate-300 px-3 py-2"
          >
            <option value="">Sve zajednice</option>
            {(optionsQuery.data?.data.communities ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
      </div>

      {query.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
      {query.isError ? <p className="text-sm text-red-600">Greška pri učitavanju računa.</p> : null}

      {query.data ? (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-2 py-2 font-medium">Jedinica</th>
                  <th className="px-2 py-2 font-medium">Vlasnik</th>
                  <th className="px-2 py-2 font-medium">Početno stanje</th>
                  <th className="px-2 py-2 font-medium">Ukupno zaduženje</th>
                  <th className="px-2 py-2 font-medium">Ukupno uplate</th>
                  <th className="px-2 py-2 font-medium">Saldo</th>
                  <th className="px-2 py-2 font-medium">Izdati računi / PDF</th>
                  <th className="px-2 py-2 font-medium">Izvodi uplata</th>
                </tr>
              </thead>
              <tbody>
                {query.data.data.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-2 py-4 text-center text-slate-500">Nema aktivnih jedinica za izabrane filtere.</td>
                  </tr>
                ) : null}
                {query.data.data.map((item) => (
                  <tr key={item.unit_id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-900">{item.unit_identifier ?? "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.owner_names.join(", ") || "-"}</td>
                    <td className="px-2 py-2 text-slate-700">{item.opening_balance.toFixed(2)}</td>
                    <td className="px-2 py-2 text-slate-700">{item.charges.toFixed(2)}</td>
                    <td className="px-2 py-2 text-slate-700">{item.payments.toFixed(2)}</td>
                    <td className="px-2 py-2 text-slate-900 font-medium">{item.closing_balance.toFixed(2)}</td>
                    <td className="px-2 py-2">
                      {item.statements.length > 0 ? (
                        <details>
                          <summary className="cursor-pointer text-brand-700">Računi ({item.statements.length})</summary>
                          <ul className="mt-2 space-y-1">
                            {item.statements.map((statement) => (
                              <li key={statement.id}>
                                {statement.has_pdf ? (
                                  <a href={getPdfDownloadUrl(item.unit_id, statement)} className="text-brand-600 hover:text-brand-800 underline">
                                    {statement.period_label} — Preuzmi
                                  </a>
                                ) : (
                                  <span className="text-slate-500">{statement.period_label} — bez PDF-a</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : (
                        <span className="text-slate-400">Nema izdatih računa</span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {item.bank_statements.length > 0 ? (
                        <details>
                          <summary className="cursor-pointer text-brand-700">Izvodi ({item.bank_statements.length})</summary>
                          <ul className="mt-2 space-y-1 text-slate-700">
                            {item.bank_statements.map((statement) => (
                              <li key={`${statement.bank_account_id}-${statement.statement_date}-${statement.statement_number}`}>
                                {statement.statement_number === null ? "Bez broja" : `Br. ${statement.statement_number}`}
                                {statement.statement_date ? ` (${statement.statement_date})` : ""}
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : (
                        <span className="text-slate-400">Nema izvoda uplata</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.last_page > 1 ? (
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>Strana {meta.current_page} od {meta.last_page} (ukupno {meta.total})</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={meta.current_page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
                >
                  Prethodna
                </button>
                <button
                  type="button"
                  disabled={meta.current_page >= meta.last_page}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
                >
                  Sledeća
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
