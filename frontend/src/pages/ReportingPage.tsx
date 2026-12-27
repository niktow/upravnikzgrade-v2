import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import PivotTableUI, { type PivotTableUIProps, type TableInput } from "react-pivottable";
import { apiGet } from "../lib/api";
import "react-pivottable/pivottable.css";

type PivotRecord = Record<string, string | number>;

interface ImportedStatement {
  import_batch_key: string | null;
  source: string | null;
  statement_number: number | null;
  statement_date: string | null;
  bank_account_id: number;
  bank_account_name: string | null;
  transactions_count: number;
  credits_count: number;
  debits_count: number;
  total_credits: number;
  total_debits: number;
  previous_balance: number | null;
  new_balance: number | null;
  imported_at: string | null;
}

interface ImportedStatementsResponse {
  data: ImportedStatement[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface PaymentsByMonthResponse {
  data: {
    year: number;
    months: Array<{
      key: string;
      label: string;
    }>;
    rows: Array<{
      unit_id: number;
      unit_identifier: string;
      community_name: string | null;
      monthly: Record<string, number>;
      total: number;
    }>;
    totals: {
      monthly: Record<string, number>;
      total: number;
    };
  };
}

interface DebitsByMonthResponse {
  data: {
    year: number;
    transactions: Array<{
      id: number;
      month_number: number;
      transaction_date: string | null;
      bank_account_name: string | null;
      counterparty_name: string | null;
      description: string | null;
      reference_number: string | null;
      amount: number;
    }>;
  };
}

function formatDate(value: string | null): string {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleDateString("sr-RS");
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleString("sr-RS");
}

function parseYear(value: string): number | null {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100) {
    return null;
  }

  return parsed;
}

function ReportingPivotTable({
  data,
  rows,
  cols = [],
  vals,
}: {
  data: PivotRecord[];
  rows: string[];
  cols?: string[];
  vals: string[];
}) {
  const [pivotState, setPivotState] = useState<Partial<PivotTableUIProps>>({});

  // The upstream typings only allow string values, while numeric measures are required for aggregation.
  const pivotInput = data as unknown as TableInput;

  return (
    <div className="reporting-pivot overflow-x-auto">
      <PivotTableUI
        {...pivotState}
        data={pivotInput}
        rows={pivotState.rows ?? rows}
        cols={pivotState.cols ?? cols}
        vals={pivotState.vals ?? vals}
        aggregatorName={pivotState.aggregatorName ?? "Sum"}
        rendererName={pivotState.rendererName ?? "Table"}
        onChange={(nextState) => setPivotState(nextState)}
      />
    </div>
  );
}

export function ReportingPage() {
  const currentYear = new Date().getFullYear();

  const [importsYear, setImportsYear] = useState<number | null>(null);
  const [importsYearInput, setImportsYearInput] = useState("");

  const [paymentsYear, setPaymentsYear] = useState(currentYear);
  const [paymentsYearInput, setPaymentsYearInput] = useState(String(currentYear));

  const [expensesYear, setExpensesYear] = useState(currentYear);
  const [expensesYearInput, setExpensesYearInput] = useState(String(currentYear));

  const importedStatementsPath = useMemo(() => {
    const params = new URLSearchParams();
    params.set("all", "1");

    if (importsYear !== null) {
      params.set("year", String(importsYear));
    }

    return `/admin/reports/imported-statements?${params.toString()}`;
  }, [importsYear]);

  const importedStatementsQuery = useQuery({
    queryKey: ["reporting", "imported-statements", importsYear],
    queryFn: () => apiGet<ImportedStatementsResponse>(importedStatementsPath),
  });

  const paymentsByMonthQuery = useQuery({
    queryKey: ["reporting", "payments-by-month", paymentsYear],
    queryFn: () => apiGet<PaymentsByMonthResponse>(`/admin/reports/payments-by-month?year=${paymentsYear}`),
  });

  const debitsByMonthQuery = useQuery({
    queryKey: ["reporting", "debits-by-month", expensesYear],
    queryFn: () => apiGet<DebitsByMonthResponse>(`/admin/reports/debits-by-month?year=${expensesYear}`),
  });

  const applyImportsYear = () => {
    const parsed = parseYear(importsYearInput);
    setImportsYear(parsed);
  };

  const resetImportsYear = () => {
    setImportsYear(null);
    setImportsYearInput("");
  };

  const applyPaymentsYear = () => {
    const parsed = parseYear(paymentsYearInput);
    if (parsed !== null) {
      setPaymentsYear(parsed);
    }
  };

  const applyExpensesYear = () => {
    const parsed = parseYear(expensesYearInput);
    if (parsed !== null) {
      setExpensesYear(parsed);
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-slate-900">Reporting</h2>
        <p className="mt-1 text-sm text-slate-600">
          Importovani izvodi, mesecne uplate po jedinicama i bankarske isplate
          po mesecima.
        </p>
      </div>

      <article className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-xl font-semibold text-slate-900">1) Importovani izvodi</h3>
            <p className="text-sm text-slate-600">Lista svih importovanih izvoda sa rednim brojem.</p>
            <p className="text-xs text-slate-500">Ako broj izvoda nije dostupan u starim podacima, prikazuje se RB-* kao redni broj importa.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-sm text-slate-700">
              <span>Godina (opciono)</span>
              <input
                value={importsYearInput}
                onChange={(event) => setImportsYearInput(event.target.value)}
                placeholder="npr. 2026"
                className="w-28 rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <button
              type="button"
              onClick={applyImportsYear}
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Primeni
            </button>
            <button
              type="button"
              onClick={resetImportsYear}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Reset
            </button>
          </div>
        </div>

        {importedStatementsQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
        {importedStatementsQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju izvoda.</p> : null}

        {importedStatementsQuery.data ? (
          <div className="space-y-3">
            {importedStatementsQuery.data.data.length ? (
              <>
                <ReportingPivotTable
                  data={importedStatementsQuery.data.data.map((item, index) => ({
                    "Rb.": index + 1,
                    "Izvod br.": item.statement_number ?? `RB-${index + 1}`,
                    "Datum izvoda": formatDate(item.statement_date),
                    "Bankovni račun": item.bank_account_name ?? "-",
                    "Način unosa": item.source === "manual_entry" ? "Ručno" : "PDF",
                    "Broj stavki": item.transactions_count,
                    "Ukupno uplate": item.total_credits,
                    "Ukupno isplate": item.total_debits,
                    "Prethodno stanje": item.previous_balance ?? 0,
                    "Novo stanje": item.new_balance ?? 0,
                    "Uvezeno": formatDateTime(item.imported_at),
                  }))}
                  rows={["Rb.", "Izvod br.", "Datum izvoda", "Bankovni račun"]}
                  cols={["Način unosa"]}
                  vals={["Ukupno uplate"]}
                />
                <p className="text-sm text-slate-600">
                  Učitano izvoda: <span className="font-medium text-slate-900">{importedStatementsQuery.data.meta.total}</span>
                </p>
                {importedStatementsQuery.data.data.some((item) => item.source === "manual_entry" && item.import_batch_key) ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span className="text-slate-600">Ručni unosi:</span>
                    {importedStatementsQuery.data.data
                      .filter(
                        (item): item is ImportedStatement & { import_batch_key: string } =>
                          item.source === "manual_entry" && item.import_batch_key !== null,
                      )
                      .map((item) => (
                        <Link
                          key={item.import_batch_key}
                          to={`/admin/rucni-unos-izvoda?batch_key=${encodeURIComponent(item.import_batch_key)}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          Dodaj stavku ({item.statement_number ?? "izvod"})
                        </Link>
                      ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-slate-500">Nema importovanih izvoda za izabrani filter.</p>
            )}
          </div>
        ) : null}
      </article>

      <article className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-xl font-semibold text-slate-900">2) Uplate po mesecima</h3>
            <p className="text-sm text-slate-600">
              Pivot pregled uplata za godinu po jedinicama i mesecima.
            </p>
          </div>
          <div className="flex items-end gap-2">
            <label className="space-y-1 text-sm text-slate-700">
              <span>Godina</span>
              <input
                value={paymentsYearInput}
                onChange={(event) => setPaymentsYearInput(event.target.value)}
                className="w-28 rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <button
              type="button"
              onClick={applyPaymentsYear}
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Primeni
            </button>
          </div>
        </div>
        {paymentsByMonthQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
        {paymentsByMonthQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju mesecnih uplata.</p> : null}
        {paymentsByMonthQuery.data ? (
          paymentsByMonthQuery.data.data.rows.length ? (
            <ReportingPivotTable
              data={paymentsByMonthQuery.data.data.rows.flatMap((row) =>
                paymentsByMonthQuery.data.data.months.map((month) => ({
                  Jedinica: row.unit_identifier,
                  Zgrada: row.community_name ?? "",
                  Mesec: Number(month.key),
                  Iznos: row.monthly[month.key] ?? 0,
                })),
              )}
              rows={["Jedinica", "Zgrada"]}
              cols={["Mesec"]}
              vals={["Iznos"]}
            />
          ) : (
            <p className="text-sm text-slate-500">Nema uplata za izabranu godinu.</p>
          )
        ) : null}
      </article>

      <article className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-xl font-semibold text-slate-900">3) Isplate po mesecima</h3>
            <p className="text-sm text-slate-600">Bankarske transakcije isplata grupisane po rednom broju meseca.</p>
          </div>
          <div className="flex items-end gap-2">
            <label className="space-y-1 text-sm text-slate-700">
              <span>Godina</span>
              <input
                value={expensesYearInput}
                onChange={(event) => setExpensesYearInput(event.target.value)}
                className="w-28 rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <button
              type="button"
              onClick={applyExpensesYear}
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700"
            >
              Primeni
            </button>
          </div>
        </div>

        {debitsByMonthQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje...</p> : null}
        {debitsByMonthQuery.isError ? <p className="text-sm text-red-600">Greška pri učitavanju isplata.</p> : null}

        {debitsByMonthQuery.data ? (
          debitsByMonthQuery.data.data.transactions.length ? (
            <ReportingPivotTable
              data={debitsByMonthQuery.data.data.transactions.map((transaction) => ({
                Mesec: transaction.month_number,
                Datum: formatDate(transaction.transaction_date),
                Račun: transaction.bank_account_name ?? "-",
                Primalac: transaction.counterparty_name ?? "-",
                Opis: transaction.description ?? "-",
                "Poziv na broj": transaction.reference_number ?? "-",
                "ID transakcije": transaction.id,
                Iznos: transaction.amount,
              }))}
              rows={["Mesec", "Datum", "Primalac", "Opis", "ID transakcije"]}
              vals={["Iznos"]}
            />
          ) : (
            <p className="text-sm text-slate-500">Nema isplata za izabranu godinu.</p>
          )
        ) : null}
      </article>
    </section>
  );
}
