import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiGet } from "../lib/api";

interface AdminDashboardResponse {
  period: {
    from: string;
    to: string;
  };
  stats: {
    total_units: number;
    active_units: number;
    total_owners: number;
    monthly_charges: number;
    monthly_payments: number;
    total_balance: number;
  };
}

export function AdminHomePage() {
  const dashboardQuery = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => apiGet<AdminDashboardResponse>("/admin/dashboard"),
  });

  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-slate-900">Admin dashboard</h2>
      <div className="flex flex-wrap gap-2">
        <Link to="/admin/oglasi" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
          Oglasi
        </Link>
        <Link to="/admin/generisi-racune" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
          Generiši račune
        </Link>
        <Link to="/admin/uvoz-izvoda" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
          Uvoz izvoda
        </Link>
        <Link to="/admin/reporting" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
          Reporting
        </Link>
      </div>
      {dashboardQuery.isLoading ? <p className="text-slate-600">Ućitavanje podataka...</p> : null}
      {dashboardQuery.isError ? <p className="text-red-600">Greška pri učitavanju dashboard podataka.</p> : null}

      {dashboardQuery.data ? (
        <>
          <p className="text-sm text-slate-500">
            Period: {dashboardQuery.data.period.from} - {dashboardQuery.data.period.to}
          </p>
          <div className="grid gap-3 md:grid-cols-3">
            <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Jedinice</p>
              <p className="text-xl font-semibold text-slate-900">{dashboardQuery.data.stats.total_units}</p>
              <p className="text-xs text-slate-500">Aktivne: {dashboardQuery.data.stats.active_units}</p>
            </article>
            <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Vlasnici</p>
              <p className="text-xl font-semibold text-slate-900">{dashboardQuery.data.stats.total_owners}</p>
            </article>
            <article className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Stanje bankovnih računa</p>
              <p className="text-xl font-semibold text-slate-900">
                {dashboardQuery.data.stats.total_balance.toFixed(2)} RSD
              </p>
              <p className="text-xs text-slate-500">Početno stanje + uplate - isplate</p>
            </article>
            <article className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Mesečna zaduženja</p>
              <p className="text-lg font-semibold text-slate-900">
                {dashboardQuery.data.stats.monthly_charges.toFixed(2)} RSD
              </p>
            </article>
            <article className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">Mesečne uplate</p>
              <p className="text-lg font-semibold text-slate-900">
                {dashboardQuery.data.stats.monthly_payments.toFixed(2)} RSD
              </p>
            </article>
          </div>
        </>
      ) : null}
    </section>
  );
}
