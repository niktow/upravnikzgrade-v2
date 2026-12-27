import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { apiGet, apiPost } from "../lib/api";

interface OptionItem {
  id: number;
  name: string;
}

interface UnitOption extends OptionItem {
  owner_id?: number | null;
}

interface BankTransactionOptionsResponse {
  data: {
    bank_accounts: OptionItem[];
    owners: OptionItem[];
    units: UnitOption[];
  };
}

interface ManualTransaction {
  direction: "credit" | "debit";
  amount: string;
  transaction_date: string;
  value_date: string;
  reference_number: string;
  purpose_code: string;
  counterparty_name: string;
  owner_id: string;
  unit_id: string;
}

interface ManualStatementForm {
  bank_account_id: string;
  statement_number: string;
  statement_date: string;
  previous_balance: string;
  new_balance: string;
}

interface ManualStatementResponse {
  message: string;
  data: { imported: number };
}

interface ManualStatementDetailsResponse {
  data: {
    bank_account_id: number;
    bank_account_name: string | null;
    statement_number: number | null;
    statement_date: string | null;
    previous_balance: number | null;
    new_balance: number | null;
  };
}

interface MissingStatementsResponse {
  data: {
    first_statement_number: number;
    last_statement_number: number | null;
    missing_numbers: number[];
  };
}

const emptyStatement: ManualStatementForm = {
  bank_account_id: "",
  statement_number: "",
  statement_date: "",
  previous_balance: "",
  new_balance: "",
};

function createTransaction(statementDate = ""): ManualTransaction {
  return {
    direction: "credit",
    amount: "",
    transaction_date: statementDate,
    value_date: statementDate,
    reference_number: "",
    purpose_code: "",
    counterparty_name: "",
    owner_id: "",
    unit_id: "",
  };
}

export function ManualBankStatementPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const batchKey = searchParams.get("batch_key");
  const [statement, setStatement] = useState(emptyStatement);
  const [transactions, setTransactions] = useState<ManualTransaction[]>([createTransaction()]);

  const optionsQuery = useQuery({
    queryKey: ["bank-transaction-options"],
    queryFn: () => apiGet<BankTransactionOptionsResponse>("/admin/bank-transactions/options"),
  });

  const missingStatementsQuery = useQuery({
    queryKey: ["missing-bank-statements", statement.bank_account_id],
    queryFn: () => apiGet<MissingStatementsResponse>(`/admin/reports/missing-bank-statements?bank_account_id=${statement.bank_account_id}`),
    enabled: statement.bank_account_id !== "",
  });

  const existingStatementQuery = useQuery({
    queryKey: ["manual-bank-statement", batchKey],
    queryFn: () => apiGet<ManualStatementDetailsResponse>(`/admin/bank-statements/manual/${encodeURIComponent(batchKey ?? "")}`),
    enabled: Boolean(batchKey),
  });

  useEffect(() => {
    const data = existingStatementQuery.data?.data;
    if (data) {
      setStatement({
        bank_account_id: String(data.bank_account_id),
        statement_number: data.statement_number === null ? "" : String(data.statement_number),
        statement_date: data.statement_date ?? "",
        previous_balance: data.previous_balance === null ? "" : String(data.previous_balance),
        new_balance: data.new_balance === null ? "" : String(data.new_balance),
      });
      setTransactions([createTransaction(data.statement_date ?? "")]);
    }
  }, [existingStatementQuery.data]);

  const mutation = useMutation({
    mutationFn: () => batchKey
      ? apiPost<{ message: string; data: { id: number } }>(
        `/admin/bank-statements/manual/${encodeURIComponent(batchKey)}/transactions`,
        {
          ...transactions[0],
          amount: Number(transactions[0].amount),
          value_date: transactions[0].value_date || null,
          reference_number: transactions[0].reference_number || null,
          purpose_code: transactions[0].purpose_code || null,
          counterparty_name: transactions[0].counterparty_name || null,
          owner_id: transactions[0].owner_id ? Number(transactions[0].owner_id) : null,
          unit_id: transactions[0].unit_id ? Number(transactions[0].unit_id) : null,
        },
      ).then((response) => ({
        message: response.message,
        data: { imported: 1 },
      }))
      : apiPost<ManualStatementResponse>("/admin/bank-statements/manual", {
      bank_account_id: Number(statement.bank_account_id),
      statement_number: statement.statement_number ? Number(statement.statement_number) : null,
      statement_date: statement.statement_date,
      previous_balance: statement.previous_balance === "" ? null : Number(statement.previous_balance),
      new_balance: statement.new_balance === "" ? null : Number(statement.new_balance),
      transactions: transactions.map((transaction) => ({
        ...transaction,
        amount: Number(transaction.amount),
        value_date: transaction.value_date || null,
        reference_number: transaction.reference_number || null,
        purpose_code: transaction.purpose_code || null,
        counterparty_name: transaction.counterparty_name || null,
        owner_id: transaction.owner_id ? Number(transaction.owner_id) : null,
        unit_id: transaction.unit_id ? Number(transaction.unit_id) : null,
      })),
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });

  const options = optionsQuery.data?.data;
  const updateTransaction = (
    index: number,
    field: keyof ManualTransaction,
    value: string,
  ) => {
    setTransactions((current) => current.map((transaction, rowIndex) => {
      if (rowIndex !== index) {
        return transaction;
      }

      const updated = { ...transaction, [field]: value };
      if (field === "unit_id") {
        const unit = options?.units.find((item) => String(item.id) === value);
        updated.owner_id = unit?.owner_id ? String(unit.owner_id) : "";
      }

      return updated;
    }));
  };

  const handleStatementChange = (field: keyof ManualStatementForm) => (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const value = event.target.value;
    setStatement((current) => ({ ...current, [field]: value }));

    if (field === "statement_date") {
      const previousDate = statement.statement_date;
      setTransactions((current) => current.map((transaction) => ({
        ...transaction,
        transaction_date: !transaction.transaction_date || transaction.transaction_date === previousDate
          ? value
          : transaction.transaction_date,
        value_date: !transaction.value_date || transaction.value_date === previousDate
          ? value
          : transaction.value_date,
      })));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    mutation.mutate();
  };

  if (optionsQuery.isLoading) {
    return <p className="text-sm text-slate-500">Učitavanje podataka...</p>;
  }

  if (batchKey && existingStatementQuery.isLoading) {
    return <p className="text-sm text-slate-500">Učitavanje izvoda...</p>;
  }

  if (batchKey && existingStatementQuery.isError) {
    return <p className="text-sm text-red-600">Izvod nije pronađen ili nije moguće učitati njegove podatke.</p>;
  }

  if (optionsQuery.isError || !options) {
    return <p className="text-sm text-red-600">Greška pri učitavanju računa i ostalih opcija.</p>;
  }

  if (mutation.isSuccess) {
    return (
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-semibold text-slate-900">{batchKey ? "Stavka je dodata u izvod" : "Izvod je sačuvan"}</h2>
        <p className="text-sm text-slate-600">{batchKey ? "Nova stavka je povezana sa postojećim izvodom." : `Ručno je evidentirano ${mutation.data.data.imported} transakcija.`}</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              if (batchKey) {
                mutation.reset();
                setTransactions([createTransaction(statement.statement_date)]);
                return;
              }
              setStatement(emptyStatement);
              setTransactions([createTransaction()]);
              mutation.reset();
            }}
            className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            {batchKey ? "Dodaj još jednu stavku" : "Unesi još jedan izvod"}
          </button>
          <Link to="/admin/transakcije" className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Otvori transakcije
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">{batchKey ? "Dodaj stavku u postojeći izvod" : "Ručni unos papirnog izvoda"}</h2>
          <p className="mt-1 text-sm text-slate-600">{batchKey ? "Unesite izostavljenu transakciju. Ona će biti povezana sa izabranim izvodom." : "Unesite podatke sa papirnog izvoda i sve njegove transakcije."}</p>
        </div>
        <Link to="/admin/uvoz-izvoda" className="text-sm font-medium text-slate-700 hover:underline">Nazad na PDF uvoz</Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {batchKey ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p><span className="font-medium">Račun:</span> {existingStatementQuery.data?.data.bank_account_name ?? "-"}</p>
            <p><span className="font-medium">Broj izvoda:</span> {statement.statement_number || "-"}</p>
            <p><span className="font-medium">Datum izvoda:</span> {statement.statement_date || "-"}</p>
          </div>
        ) : (
        <div className="grid gap-4 rounded-lg border border-slate-200 p-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm text-slate-700">
            <span>Bankovni račun *</span>
            <select value={statement.bank_account_id} onChange={handleStatementChange("bank_account_id")} className="w-full rounded-md border border-slate-300 px-3 py-2" required>
              <option value="">Izaberite račun...</option>
              {options.bank_accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Broj izvoda</span>
            <input type="number" min="0" step="1" value={statement.statement_number} onChange={handleStatementChange("statement_number")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Datum izvoda *</span>
            <input type="date" value={statement.statement_date} onChange={handleStatementChange("statement_date")} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Prethodno stanje</span>
            <input type="number" step="0.01" value={statement.previous_balance} onChange={handleStatementChange("previous_balance")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
          </label>
          <label className="space-y-1 text-sm text-slate-700">
            <span>Novo stanje</span>
            <input type="number" step="0.01" value={statement.new_balance} onChange={handleStatementChange("new_balance")} className="w-full rounded-md border border-slate-300 px-3 py-2" />
          </label>
        </div>
        )}

        {!batchKey && statement.bank_account_id ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-800">Provera numeracije izvoda od broja 14</h3>
            {missingStatementsQuery.isLoading ? <p className="mt-1 text-sm text-slate-600">Provera izvoda...</p> : null}
            {missingStatementsQuery.isError ? <p className="mt-1 text-sm text-red-600">Greška pri proveri nedostajućih izvoda.</p> : null}
            {missingStatementsQuery.data ? (
              missingStatementsQuery.data.data.last_statement_number === null ? (
                <p className="mt-1 text-sm text-slate-600">U sistemu nema evidentiranih izvoda sa brojem 14 ili većim za ovaj račun.</p>
              ) : (
                <>
                  <p className="mt-1 text-sm text-slate-600">
                    Provereni su brojevi 14–{missingStatementsQuery.data.data.last_statement_number}.
                  </p>
                  {missingStatementsQuery.data.data.missing_numbers.length > 0 ? (
                    <p className="mt-2 text-sm font-medium text-amber-800">
                      Nedostaju izvodi: {missingStatementsQuery.data.data.missing_numbers.join(", ")}.
                    </p>
                  ) : (
                    <p className="mt-2 text-sm font-medium text-green-800">Nema nedostajućih izvoda u ovom opsegu.</p>
                  )}
                </>
              )
            ) : null}
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-slate-900">Transakcije ({transactions.length})</h3>
            {!batchKey ? (
              <button type="button" onClick={() => setTransactions((current) => [...current, createTransaction(statement.statement_date)])} className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                Dodaj transakciju
              </button>
            ) : null}
          </div>

          {transactions.map((transaction, index) => (
            <fieldset key={index} className="grid gap-4 rounded-lg border border-slate-200 p-4 md:grid-cols-2 lg:grid-cols-3">
              <legend className="px-2 text-sm font-medium text-slate-700">Transakcija {index + 1}</legend>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Vrsta *</span>
                <select value={transaction.direction} onChange={(event) => updateTransaction(index, "direction", event.target.value as ManualTransaction["direction"])} className="w-full rounded-md border border-slate-300 px-3 py-2">
                  <option value="credit">Uplata</option>
                  <option value="debit">Isplata</option>
                </select>
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Iznos *</span>
                <input type="number" min="0.01" step="0.01" value={transaction.amount} onChange={(event) => updateTransaction(index, "amount", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Datum transakcije *</span>
                <input type="date" value={transaction.transaction_date} onChange={(event) => updateTransaction(index, "transaction_date", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" required />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Datum valute</span>
                <input type="date" value={transaction.value_date} onChange={(event) => updateTransaction(index, "value_date", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Druga strana</span>
                <input value={transaction.counterparty_name} onChange={(event) => updateTransaction(index, "counterparty_name", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Poziv na broj / referenca</span>
                <input value={transaction.reference_number} onChange={(event) => updateTransaction(index, "reference_number", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Šifra plaćanja</span>
                <input value={transaction.purpose_code} onChange={(event) => updateTransaction(index, "purpose_code", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2" />
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Jedinica</span>
                <select value={transaction.unit_id} onChange={(event) => updateTransaction(index, "unit_id", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2">
                  <option value="">Bez jedinice</option>
                  {options.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-sm text-slate-700">
                <span>Vlasnik</span>
                <select value={transaction.owner_id} onChange={(event) => updateTransaction(index, "owner_id", event.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2">
                  <option value="">Bez vlasnika</option>
                  {options.owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                </select>
              </label>
              {!batchKey && transactions.length > 1 ? (
                <div className="flex items-end">
                  <button type="button" onClick={() => setTransactions((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="text-sm font-medium text-red-700 hover:underline">
                    Ukloni transakciju
                  </button>
                </div>
              ) : null}
            </fieldset>
          ))}
        </div>

        {mutation.isError ? (
          <p className="text-sm text-red-600">{mutation.error instanceof Error ? mutation.error.message : "Greška pri čuvanju izvoda."}</p>
        ) : null}
        <button type="submit" disabled={mutation.isPending} className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
          {mutation.isPending ? "Čuvanje..." : batchKey ? "Dodaj stavku u izvod" : "Sačuvaj izvod"}
        </button>
      </form>
    </section>
  );
}
