import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";

interface ExpenseItem {
  id: number;
  description: string | null;
  amount: number;
  status: string;
  type: string;
  incurred_on: string | null;
  due_date: string | null;
  category_name: string | null;
  unit_identifier: string | null;
}

interface Response {
  data: ExpenseItem[];
}

export function TenantExpensesPage() {
  const query = useQuery({
    queryKey: ["tenant-expenses"],
    queryFn: () => apiGet<Response>("/tenant/expenses"),
  });

  return (
    <section className="space-y-3 rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-indigo-900">Troskovi</h2>
      {query.isLoading ? <p className="text-indigo-700">Učitavanje...</p> : null}
      {query.isError ? <p className="text-red-600">Greška pri ucitavanju.</p> : null}
      {query.data ? (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-indigo-200 text-indigo-700">
                <th className="px-2 py-2 font-medium">Datum</th>
                <th className="px-2 py-2 font-medium">Opis</th>
                <th className="px-2 py-2 font-medium">Kategorija</th>
                <th className="px-2 py-2 font-medium">Jedinica</th>
                <th className="px-2 py-2 font-medium">Iznos</th>
              </tr>
            </thead>
            <tbody>
              {query.data.data.map((item) => (
                <tr key={item.id} className="border-b border-indigo-100">
                  <td className="px-2 py-2 text-indigo-900">{item.incurred_on ?? "-"}</td>
                  <td className="px-2 py-2 text-indigo-800">{item.description ?? "-"}</td>
                  <td className="px-2 py-2 text-indigo-800">{item.category_name ?? "-"}</td>
                  <td className="px-2 py-2 text-indigo-800">{item.unit_identifier ?? "Zajednicki"}</td>
                  <td className="px-2 py-2 text-indigo-900">{item.amount.toFixed(2)} RSD</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
