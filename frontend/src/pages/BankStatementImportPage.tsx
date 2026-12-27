import { type ChangeEvent, type FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiGet, apiPost, apiPostForm } from "../lib/api";

// ---- Types ----

interface BankAccountOption {
  id: number;
  name: string;
}

interface BankTransactionOptions {
  data: {
    bank_accounts: BankAccountOption[];
    owners: { id: number; name: string }[];
    units: { id: number; name: string; owner_id?: number | null; owner_name?: string | null }[];
  };
}

interface ImportedStatementItem {
  import_batch_key: string | null;
  source: string | null;
  statement_number: number | null;
  statement_date: string | null;
  bank_account_name: string | null;
  transactions_count: number;
  total_credits: number;
  total_debits: number;
  imported_at: string | null;
}

interface ImportedStatementsResponse {
  data: ImportedStatementItem[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface ParsedTransaction {
  direction: "credit" | "debit";
  amount: number;
  reference_number: string | null;
  purpose_code: string | null;
  counterparty_name: string | null;
  counterparty_account: string | null;
  transaction_date: string | null;
  purpose: string | null;
  matched_unit_id: number | null;
  matched_period: string | null;
  reference_valid: boolean;
  is_duplicate: boolean;
}

interface PreviewResponse {
  data: {
    statement_number: number | null;
    statement_date: string | null;
    account_number: string | null;
    bank_name: string | null;
    bank_account_id: number;
    bank_account_name: string;
    previous_balance: number | null;
    new_balance: number | null;
    transactions: ParsedTransaction[];
  };
}

interface ImportResponse {
  message: string;
  data: { imported: number; skipped: number; duplicates: number };
}

// ---- Helpers ----

function formatAmount(amount: number): string {
  return new Intl.NumberFormat("sr-RS", {
    style: "currency",
    currency: "RSD",
    minimumFractionDigits: 2,
  }).format(amount);
}

function resolveAutoCounterpartyName(direction: "credit" | "debit", amount: number): string | null {
  if (direction !== "debit") {
    return null;
  }

  if (Math.abs(amount - 120) < 0.01 || Math.abs(amount - 240) < 0.01) {
    return "Provizija";
  }

  if (Math.abs(amount - 490) < 0.01) {
    return "Naknada za korišcenje paketa";
  }

  return null;
}

// ---- Component ----

export function BankStatementImportPage() {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"upload" | "preview" | "done">("upload");
  const [bankAccountId, setBankAccountId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse["data"] | null>(null);

  // Per-row admin overrides: direction/counterparty/owner/unit and skip flag
  const [overrides, setOverrides] = useState<
    Record<number, {
      direction: "credit" | "debit";
      counterparty_name: string;
      owner_id: string;
      unit_id: string;
      skip: boolean;
    }>
  >({});

  // Options query (reuses bank-transactions options endpoint)
  const optionsQuery = useQuery({
    queryKey: ["bank-transaction-options"],
    queryFn: () => apiGet<BankTransactionOptions>("/admin/bank-transactions/options"),
  });

  const importedStatementsQuery = useQuery({
    queryKey: ["imported-statements", "latest"],
    queryFn: () => apiGet<ImportedStatementsResponse>("/admin/reports/imported-statements?page=1&per_page=10"),
  });

  const previewMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("bank_account_id", bankAccountId);
      fd.append("file", file!);
      return apiPostForm<PreviewResponse>("/admin/bank-statements/preview", fd);
    },
    onSuccess: (res) => {
      const unitOwnerMap = new Map((optionsQuery.data?.data.units ?? []).map((unit) => [unit.id, unit.owner_id ? String(unit.owner_id) : ""]));

      setPreview(res.data);
      const initial: typeof overrides = {};
      res.data.transactions.forEach((txn, i) => {
        const defaultOwnerId = txn.matched_unit_id ? (unitOwnerMap.get(txn.matched_unit_id) ?? "") : "";
        const autoCounterparty = resolveAutoCounterpartyName(txn.direction, txn.amount);
        const defaultCounterparty = (txn.counterparty_name ?? "").trim() === "" && autoCounterparty
          ? autoCounterparty
          : (txn.counterparty_name ?? "");

        initial[i] = {
          direction: txn.direction,
          counterparty_name: defaultCounterparty,
          owner_id: defaultOwnerId,
          unit_id: txn.matched_unit_id ? String(txn.matched_unit_id) : "",
          skip: txn.is_duplicate,
        };
      });
      setOverrides(initial);
      setStep("preview");
    },
  });

  const importMutation = useMutation({
    mutationFn: () => {
      const transactions = (preview?.transactions ?? []).map((txn, i) => ({
        direction: overrides[i]?.direction ?? txn.direction,
        amount: txn.amount,
        transaction_date: txn.transaction_date,
        reference_number: txn.reference_number,
        purpose_code: txn.purpose_code,
        counterparty_name: ((overrides[i]?.counterparty_name ?? txn.counterparty_name ?? "").trim() ||
          resolveAutoCounterpartyName(overrides[i]?.direction ?? txn.direction, txn.amount) || "") || null,
        counterparty_account: txn.counterparty_account,
        purpose: txn.purpose,
        owner_id: overrides[i]?.owner_id ? Number(overrides[i].owner_id) : null,
        unit_id: overrides[i]?.unit_id ? Number(overrides[i].unit_id) : null,
        skip: overrides[i]?.skip ?? false,
      }));
      return apiPost<ImportResponse>("/admin/bank-statements/import", {
        bank_account_id: preview?.bank_account_id,
        statement_number: preview?.statement_number ?? null,
        statement_date: preview?.statement_date ?? null,
        previous_balance: preview?.previous_balance ?? null,
        new_balance: preview?.new_balance ?? null,
        transactions,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      setStep("done");
    },
  });

  const onUploadSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!file || !bankAccountId) return;
    previewMutation.mutate();
  };

  const setOverride = (
    idx: number,
    key: "direction" | "counterparty_name" | "owner_id" | "unit_id" | "skip",
    value: string | boolean,
  ) => {
    setOverrides((prev) => ({
      ...prev,
      [idx]: { ...prev[idx], [key]: value },
    }));
  };

  const owners = optionsQuery.data?.data.owners ?? [];
  const units = optionsQuery.data?.data.units ?? [];
  const bankAccounts = optionsQuery.data?.data.bank_accounts ?? [];
  const unitOwnerMap = new Map(units.map((unit) => [unit.id, unit.owner_id ? String(unit.owner_id) : ""]));
  const ownerUnitMap = new Map<string, string>();
  units.forEach((unit) => {
    if (unit.owner_id && !ownerUnitMap.has(String(unit.owner_id))) {
      ownerUnitMap.set(String(unit.owner_id), String(unit.id));
    }
  });

  // ---- Render: Upload step ----
  if (step === "upload") {
    return (
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Uvoz bankovnog izvoda</h2>
          <p className="text-sm text-slate-600">
            Otpremite PDF izvod iz banke. Sistem će automatski prepoznati uplate i
            povezati ih sa stanovima po pozivu na broj.
          </p>
          <Link to="/admin/rucni-unos-izvoda" className="mt-3 inline-block rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Ručni unos papirnog izvoda
          </Link>
        </div>

        {optionsQuery.isLoading && (
          <p className="text-sm text-slate-500">Učitavanje opcija...</p>
        )}

        {optionsQuery.data && (
          <form onSubmit={onUploadSubmit} className="space-y-4 max-w-md">
            <label className="block space-y-1 text-sm text-slate-700">
              <span>Bankovni račun *</span>
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
                required
              >
                <option value="">Izaberite račun...</option>
                {bankAccounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-sm text-slate-700">
              <span>PDF izvod *</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setFile(e.target.files?.[0] ?? null)
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </label>

            {previewMutation.isError && (
              <p className="text-sm text-red-600">
                {previewMutation.error instanceof Error
                  ? previewMutation.error.message
                  : "Greška pri čitanju PDF-a."}
              </p>
            )}

            <button
              type="submit"
              disabled={previewMutation.isPending || !file || !bankAccountId}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {previewMutation.isPending ? "Učitavanje..." : "Pregled transakcija"}
            </button>
          </form>
        )}

        <div className="pt-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">Poslednji importovani izvodi</h3>
            <Link to="/admin/reporting" className="text-sm font-medium text-blue-700 hover:underline">Otvori kompletan pregled</Link>
          </div>

          {importedStatementsQuery.isLoading ? <p className="text-sm text-slate-500">Učitavanje istorije...</p> : null}
          {importedStatementsQuery.isError ? <p className="text-sm text-red-600">Greška pri ucitavanju istorije izvoda.</p> : null}

          {importedStatementsQuery.data ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600">
                    <th className="px-2 py-2 font-medium">Izvod br.</th>
                    <th className="px-2 py-2 font-medium">Datum izvoda</th>
                    <th className="px-2 py-2 font-medium">Racun</th>
                    <th className="px-2 py-2 font-medium">Način unosa</th>
                    <th className="px-2 py-2 text-right font-medium">Stavki</th>
                    <th className="px-2 py-2 text-right font-medium">Uplate</th>
                    <th className="px-2 py-2 text-right font-medium">Isplate</th>
                    <th className="px-2 py-2">Uvezeno</th>
                    <th className="px-2 py-2">Akcija</th>
                  </tr>
                </thead>
                <tbody>
                  {importedStatementsQuery.data.data.map((item, index) => (
                    <tr key={item.import_batch_key ?? `${item.imported_at}-${index}`} className="border-t border-slate-100">
                      <td className="px-2 py-2 text-slate-900">{item.statement_number ?? "-"}</td>
                      <td className="px-2 py-2 text-slate-700">{item.statement_date ?? "-"}</td>
                      <td className="px-2 py-2 text-slate-700">{item.bank_account_name ?? "-"}</td>
                      <td className="px-2 py-2 text-slate-700">{item.source === "manual_entry" ? "Ručno" : "PDF"}</td>
                      <td className="px-2 py-2 text-right text-slate-900">{item.transactions_count}</td>
                      <td className="px-2 py-2 text-right text-green-700">{formatAmount(item.total_credits)}</td>
                      <td className="px-2 py-2 text-right text-red-700">{formatAmount(item.total_debits)}</td>
                      <td className="px-2 py-2 text-slate-700">{item.imported_at ? new Date(item.imported_at).toLocaleString("sr-RS") : "-"}</td>
                      <td className="px-2 py-2">
                        {item.source === "manual_entry" && item.import_batch_key ? (
                          <Link to={`/admin/rucni-unos-izvoda?batch_key=${encodeURIComponent(item.import_batch_key)}`} className="text-sm font-medium text-brand-700 hover:underline">
                            Dodaj stavku
                          </Link>
                        ) : "-"}
                      </td>
                    </tr>
                  ))}
                  {importedStatementsQuery.data.data.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-2 py-4 text-center text-slate-500">Nema importovanih izvoda.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  // ---- Render: Done step ----
  if (step === "done") {
    const result = importMutation.data?.data;
    return (
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-slate-900">Uvoz završen</h2>
        <div className="grid grid-cols-3 gap-4 max-w-sm">
          <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-center">
            <div className="text-3xl font-bold text-green-700">{result?.imported ?? 0}</div>
            <div className="text-sm text-green-600">Uvezeno</div>
          </div>
          <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-center">
            <div className="text-3xl font-bold text-yellow-700">{result?.skipped ?? 0}</div>
            <div className="text-sm text-yellow-600">Preskočeno</div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-center">
            <div className="text-3xl font-bold text-slate-700">{result?.duplicates ?? 0}</div>
            <div className="text-sm text-slate-600">Duplikati</div>
          </div>
        </div>
        <button
          onClick={() => {
            setStep("upload");
            setFile(null);
            setPreview(null);
            setOverrides({});
            previewMutation.reset();
            importMutation.reset();
            void importedStatementsQuery.refetch();
          }}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
        >
          Uvezi drugi izvod
        </button>
      </section>
    );
  }

  // ---- Render: Preview step ----
  if (!preview) return null;

  const txns = preview.transactions;
  const selectedCount = txns.filter((_, i) => !overrides[i]?.skip).length;

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Pregled transakcija</h2>
          <p className="text-sm text-slate-600">
            {preview.bank_name} — {preview.bank_account_name} &mdash; Izvod br.{" "}
            {preview.statement_number} od {preview.statement_date}
          </p>
        </div>
        <button
          onClick={() => {
            setStep("upload");
            void importedStatementsQuery.refetch();
          }}
          className="text-sm text-slate-500 hover:text-slate-700 whitespace-nowrap"
        >
          ← Nazad
        </button>
      </div>

      {/* Summary */}
      <div className="flex gap-6 text-sm text-slate-600 bg-slate-50 rounded-lg px-4 py-3 border border-slate-200">
        <span>
          Prethodno stanje:{" "}
          <strong className="text-slate-900">
            {preview.previous_balance !== null ? formatAmount(preview.previous_balance) : "—"}
          </strong>
        </span>
        <span>
          Novo stanje:{" "}
          <strong className="text-slate-900">
            {preview.new_balance !== null ? formatAmount(preview.new_balance) : "—"}
          </strong>
        </span>
        <span>
          Transakcija: <strong className="text-slate-900">{txns.length}</strong>
        </span>
        <span>
          Selektovano za uvoz: <strong className="text-blue-700">{selectedCount}</strong>
        </span>
      </div>

      {/* Transaction table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 border-b border-slate-200">Uvoz</th>
              <th className="px-3 py-2 border-b border-slate-200">Smer</th>
              <th className="px-3 py-2 border-b border-slate-200 text-right">Iznos</th>
              <th className="px-3 py-2 border-b border-slate-200">Druga strana</th>
              <th className="px-3 py-2 border-b border-slate-200">Poziv na broj</th>
              <th className="px-3 py-2 border-b border-slate-200">Svrha</th>
              <th className="px-3 py-2 border-b border-slate-200">Vlasnik</th>
              <th className="px-3 py-2 border-b border-slate-200">Stan</th>
              <th className="px-3 py-2 border-b border-slate-200">Period</th>
            </tr>
          </thead>
          <tbody>
            {txns.map((txn, idx) => {
              const override = overrides[idx] ?? {
                direction: txn.direction,
                counterparty_name: txn.counterparty_name ?? "",
                owner_id: "",
                unit_id: "",
                skip: false,
              };
              const isSkipped = override.skip;

              return (
                <tr
                  key={idx}
                  className={`border-b border-slate-100 ${isSkipped ? "opacity-40" : ""}`}
                >
                  {/* Skip toggle */}
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={!isSkipped}
                      onChange={(e) => setOverride(idx, "skip", !e.target.checked)}
                      title="Uključi u uvoz"
                    />
                  </td>

                  {/* Direction */}
                  <td className="px-3 py-2">
                    <select
                      value={override.direction}
                      onChange={(e) => setOverride(idx, "direction", e.target.value)}
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="credit">Uplata</option>
                      <option value="debit">Isplata</option>
                    </select>
                    {txn.is_duplicate && (
                      <span className="ml-1 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                        duplikat
                      </span>
                    )}
                  </td>

                  {/* Amount */}
                  <td className="px-3 py-2 text-right font-medium tabular-nums">
                    {formatAmount(txn.amount)}
                  </td>

                  {/* Counterparty */}
                  <td className="px-3 py-2 text-slate-700">
                    <input
                      value={override.counterparty_name}
                      onChange={(e) => setOverride(idx, "counterparty_name", e.target.value)}
                      className="w-56 rounded border border-slate-300 px-2 py-1 text-xs"
                      placeholder="Unesite drugu stranu"
                    />
                    {txn.counterparty_account && (
                      <div className="text-xs text-slate-400">{txn.counterparty_account}</div>
                    )}
                  </td>

                  {/* Reference */}
                  <td className="px-3 py-2 font-mono text-xs text-slate-600">
                    {txn.reference_number ?? "—"}
                  </td>

                  {/* Purpose */}
                  <td className="px-3 py-2 text-slate-500 max-w-xs truncate" title={txn.purpose ?? ""}>
                    {txn.purpose ?? "—"}
                  </td>

                  {/* Owner assignment */}
                  <td className="px-3 py-2">
                    <select
                      value={override.owner_id}
                      onChange={(e) => {
                        const selectedOwnerId = e.target.value;
                        const suggestedUnitId = selectedOwnerId ? (ownerUnitMap.get(selectedOwnerId) ?? "") : "";

                        setOverrides((prev) => {
                          const current = prev[idx] ?? {
                            direction: txn.direction,
                            counterparty_name: txn.counterparty_name ?? "",
                            owner_id: "",
                            unit_id: "",
                            skip: false,
                          };

                          return {
                            ...prev,
                            [idx]: {
                              ...current,
                              owner_id: selectedOwnerId,
                              unit_id: current.unit_id || suggestedUnitId,
                            },
                          };
                        });
                      }}
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="">Bez vlasnika</option>
                      {owners.map((owner) => (
                        <option key={owner.id} value={owner.id}>
                          {owner.name}
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Unit assignment */}
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      {txn.reference_valid && (
                        <span className="text-green-500 text-xs" title="Automatski prepoznato">
                          ✓
                        </span>
                      )}
                      <select
                        value={override.unit_id}
                        onChange={(e) => {
                          const selectedUnitId = e.target.value;
                          const defaultOwnerId = selectedUnitId ? (unitOwnerMap.get(Number(selectedUnitId)) ?? "") : "";

                          setOverrides((prev) => {
                            const current = prev[idx] ?? {
                              direction: txn.direction,
                              counterparty_name: txn.counterparty_name ?? "",
                              owner_id: "",
                              unit_id: "",
                              skip: false,
                            };

                            return {
                              ...prev,
                              [idx]: {
                                ...current,
                                unit_id: selectedUnitId,
                                owner_id: current.owner_id || defaultOwnerId,
                              },
                            };
                          });
                        }}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="">Nije dodeljeno</option>
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>

                  {/* Period */}
                  <td className="px-3 py-2 text-xs text-slate-500">
                    {txn.matched_period ?? "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Import actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={() => importMutation.mutate()}
          disabled={importMutation.isPending || selectedCount === 0}
          className="rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {importMutation.isPending
            ? "Uvoz u toku..."
            : `Uveži ${selectedCount} transakcija`}
        </button>

        <button
          onClick={() => {
            const allSkipped: typeof overrides = {};
            txns.forEach((_, i) => {
              allSkipped[i] = { ...overrides[i], skip: true };
            });
            setOverrides(allSkipped);
          }}
          className="text-sm text-slate-500 hover:text-slate-700"
        >
          Poništi sve
        </button>
        <button
          onClick={() => {
            const allSelected: typeof overrides = {};
            txns.forEach((_, i) => {
              allSelected[i] = { ...overrides[i], skip: false };
            });
            setOverrides(allSelected);
          }}
          className="text-sm text-slate-500 hover:text-slate-700"
        >
          Selektuj sve
        </button>

        {importMutation.isError && (
          <p className="text-sm text-red-600">
            {importMutation.error instanceof Error
              ? importMutation.error.message
              : "Greška pri uvozu."}
          </p>
        )}
      </div>
    </section>
  );
}
