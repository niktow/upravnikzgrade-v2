import { type FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "../lib/api";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "/api/v1";

interface OptionItem {
  id: number;
  name: string;
  housing_community_id?: number;
}

interface BillingOptionsResponse {
  data: {
    communities: OptionItem[];
    units: OptionItem[];
  };
}

interface GenerateResponse {
  message: string;
  data: {
    period: string;
    generated_count: number;
    items: Array<{
      unit_id: number;
      identifier: string;
      pdf_path: string;
      opening_balance: number;
      charges: number;
      payments: number;
      closing_balance: number;
    }>;
  };
}

export function GenerateBillingStatementsPage() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    return `${now.getFullYear()}-${month}`;
  });
  const [communityId, setCommunityId] = useState("");
  const [unitId, setUnitId] = useState("");

  const optionsQuery = useQuery({
    queryKey: ["billing-statement-options"],
    queryFn: () => apiGet<BillingOptionsResponse>("/admin/billing-statements/options"),
  });

  const filteredUnits = useMemo(() => {
    const units = optionsQuery.data?.data.units ?? [];
    if (!communityId) {
      return units;
    }

    return units.filter((item) => item.housing_community_id === Number(communityId));
  }, [optionsQuery.data, communityId]);

  const generateMutation = useMutation({
    mutationFn: () =>
      apiPost<GenerateResponse>("/admin/billing-statements/generate", {
        period,
        housing_community_id: communityId ? Number(communityId) : null,
        unit_id: unitId ? Number(unitId) : null,
      }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const emailMutation = useMutation({
    mutationFn: () =>
      apiPost<{ message: string; data: { sent: number; skipped: number } }>("/admin/billing-statements/send-emails", {
        period,
        housing_community_id: communityId ? Number(communityId) : null,
        unit_id: unitId ? Number(unitId) : null,
      }),
  });

  const getPdfDownloadUrl = (unitIdVal: number) => {
    const params = new URLSearchParams({ unit_id: String(unitIdVal), period });
    return `${API_BASE_URL}/admin/billing-statements/download?${params.toString()}`;
  };

  const getZipDownloadUrl = () => {
    const params = new URLSearchParams({ period });
    if (communityId) params.set("housing_community_id", communityId);
    return `${API_BASE_URL}/admin/billing-statements/download-all?${params.toString()}`;
  };

  const getQuestionnaireDownloadUrl = (unitIdVal: number) => {
    const params = new URLSearchParams({ unit_id: String(unitIdVal), period });
    return `${API_BASE_URL}/admin/billing-statements/questionnaire/download?${params.toString()}`;
  };

  const getQuestionnaireZipDownloadUrl = () => {
    const params = new URLSearchParams({ period });
    if (communityId) params.set("housing_community_id", communityId);
    if (unitId) params.set("unit_id", unitId);
    return `${API_BASE_URL}/admin/billing-statements/questionnaires/download-all?${params.toString()}`;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    generateMutation.mutate();
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Generiši račune</h2>
        <p className="text-sm text-slate-600">Mesečni obračun po jedinicama i automatski upis izvoda.</p>
      </div>

      {optionsQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje opcija...</p> : null}
      {optionsQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju opcija.</p> : null}

      {optionsQuery.data ? (
        <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-3">
          <label className="space-y-1 text-sm text-slate-700">
            <span>Period *</span>
            <input type="month" value={period} onChange={(event) => setPeriod(event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Stambena zajednica</span>
            <select value={communityId} onChange={(event) => { setCommunityId(event.target.value); setUnitId(""); }} className="w-full rounded-md border border-slate-300 px-3 py-2">
              <option value="">Sve zajednice</option>
              {optionsQuery.data.data.communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Jedinica</span>
            <select value={unitId} onChange={(event) => setUnitId(event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2">
              <option value="">Sve jedinice</option>
              {filteredUnits.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>

          <div className="md:col-span-3">
            <button type="submit" disabled={generateMutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
              {generateMutation.isPending ? "Generisanje..." : "Generisi"}
            </button>
          </div>
        </form>
      ) : null}

      {generateMutation.isError ? <p className="text-sm text-red-600">{generateMutation.error instanceof Error ? generateMutation.error.message : "Greška pri generisanju."}</p> : null}

      {generateMutation.data ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm text-slate-700">{generateMutation.data.message}</p>

          <div className="flex flex-wrap gap-2">
            <a
              href={getZipDownloadUrl()}
              className="inline-flex items-center rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Preuzmi sve (ZIP)
            </a>
            <a
              href={getQuestionnaireZipDownloadUrl()}
              className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Preuzmi upitnike (ZIP)
            </a>
            <button
              type="button"
              disabled={emailMutation.isPending}
              onClick={() => emailMutation.mutate()}
              className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {emailMutation.isPending ? "Slanje..." : "Pošalji na email"}
            </button>
          </div>

          {emailMutation.isSuccess ? (
            <p className="text-sm text-emerald-700">{emailMutation.data.message}</p>
          ) : null}
          {emailMutation.isError ? (
            <p className="text-sm text-red-600">{emailMutation.error instanceof Error ? emailMutation.error.message : "Greška pri slanju."}</p>
          ) : null}

          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-2 py-2 font-medium">Jedinica</th>
                  <th className="px-2 py-2 font-medium">Pocetno</th>
                  <th className="px-2 py-2 font-medium">Zaduzenja</th>
                  <th className="px-2 py-2 font-medium">Uplate</th>
                  <th className="px-2 py-2 font-medium">Krajnje</th>
                  <th className="px-2 py-2 font-medium">PDF</th>
                  <th className="px-2 py-2 font-medium">Upitnik</th>
                </tr>
              </thead>
              <tbody>
                {generateMutation.data.data.items.map((item) => (
                  <tr key={item.unit_id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-slate-900">{item.identifier}</td>
                    <td className="px-2 py-2 text-slate-700">{item.opening_balance.toFixed(2)} RSD</td>
                    <td className="px-2 py-2 text-slate-700">{item.charges.toFixed(2)} RSD</td>
                    <td className="px-2 py-2 text-slate-700">{item.payments.toFixed(2)} RSD</td>
                    <td className="px-2 py-2 text-slate-900">{item.closing_balance.toFixed(2)} RSD</td>
                    <td className="px-2 py-2">
                      <a href={getPdfDownloadUrl(item.unit_id)} className="text-brand-600 hover:text-brand-800 underline" title="Preuzmi PDF">
                        Preuzmi
                      </a>
                    </td>
                    <td className="px-2 py-2">
                      <a href={getQuestionnaireDownloadUrl(item.unit_id)} className="text-indigo-600 hover:text-indigo-800 underline" title="Preuzmi upitnik za jedinicu">
                        Preuzmi
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
