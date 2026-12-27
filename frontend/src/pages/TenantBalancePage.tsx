import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface RecentEntry {
  id: number;
  date: string | null;
  type: "charge" | "payment";
  description: string;
  amount: number;
}

interface BalanceItem {
  unit_id: number;
  unit_identifier: string;
  housing_community: string | null;
  total_charges: number;
  total_payments: number;
  current_balance: number;
  recent_entries: RecentEntry[];
}

interface Response {
  data: BalanceItem[];
}

export function TenantBalancePage() {
  const query = useQuery({
    queryKey: ["tenant-balance"],
    queryFn: () => apiGet<Response>("/tenant/balance"),
  });

  return (
    <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-indigo-900">Stanje</h2>
      {query.isLoading ? <p className="text-indigo-700">Učitavanje...</p> : null}
      {query.isError ? <p className="text-red-600">Greška pri ucitavanju.</p> : null}
      {query.data?.data.map((item) => (
        <article key={item.unit_id} className="space-y-2 rounded-lg border border-indigo-100 p-3">
          <p className="font-medium text-indigo-900">{item.unit_identifier} | {item.housing_community ?? "-"}</p>
          <p className="text-sm text-indigo-700">Zaduzenja: {item.total_charges.toFixed(2)} RSD | Uplate: {item.total_payments.toFixed(2)} RSD | Bilans: {item.current_balance.toFixed(2)} RSD</p>
        </article>
      ))}
    </section>
  );
}
