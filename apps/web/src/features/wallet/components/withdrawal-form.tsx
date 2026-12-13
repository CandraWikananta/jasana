"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  describedBy,
  FieldError,
  FieldHint,
} from "@/features/auth/components/field-error";
import { FormAlert } from "@/features/auth/components/form-alert";
import { TextField } from "@/features/auth/components/text-field";
import { keepFieldFocus } from "@/features/auth/keep-field-focus";
import { applyFormError } from "@/features/account/form-error";
import { ApiError } from "@/lib/api-error";
import { BANK_LABEL } from "@/lib/enum-labels";
import { formatRupiah } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import type { Withdrawal } from "@/types/api/wallet";
import { Skeleton } from "@/components/ui/skeleton";
import { useRequestWithdrawal, useWithdrawals } from "../queries";
import {
  amountOf,
  BANK_CODES,
  breakdown,
  digitsOnly,
  lastAccount,
  mapWithdrawalError,
  maskedAccount,
  minimumAmount,
  toRequest,
  withdrawalFormSchema,
  type AccountPrefill,
  type WithdrawalFormValues,
  type WithdrawalLimits,
} from "../withdrawal";
import { Breakdown } from "./breakdown";

const FIELD_ORDER = ["amount", "bank_code", "bank_account_number", "bank_account_name"] as const

interface WithdrawalFormProps {
  limits: WithdrawalLimits;
  onDone: (w: Withdrawal) => void;
  onCancel: () => void;
}

/**
 * Usulan D397 (H198): rekening diisi dari pencairan terakhir yang tidak bermasalah. Halaman pertama riwayat
 * memakai kunci yang sama dengan tabel Pencairan, jadi biasanya sudah ada di cache. Formulir baru dipasang
 * setelah riwayat datang, supaya nilai awalnya tidak berganti di tengah pengisian. Riwayat gagal dimuat:
 * formulir kosong seperti sebelumnya.
 */
export function WithdrawalForm(props: WithdrawalFormProps) {
  const history = useWithdrawals(1);
  if (history.isPending) {
    return (
      <div aria-busy="true" aria-label="Memuat formulir" className="flex flex-col gap-5 lg:w-3/5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    );
  }
  return <WithdrawalFormFields {...props} previous={lastAccount(history.data?.data ?? [])} />;
}

/**
 * Formulir Tarik saldo, dibuka di tempat (D263: lebih dari satu isian). "Tinjau pencairan" memeriksa isian lalu
 * membuka AlertDialog berisi rincian; baru Ajukan pencairan yang mengirim. Galat isian dari server menutup
 * dialog dan kembali ke isiannya, galat lain tampil di dialog.
 */
function WithdrawalFormFields({
  limits,
  onDone,
  onCancel,
  previous,
}: WithdrawalFormProps & { previous: AccountPrefill | null }) {
  const client = useQueryClient();
  const submit = useRequestWithdrawal();
  const schema = useMemo(() => withdrawalFormSchema(limits), [limits]);
  const [confirming, setConfirming] = useState<WithdrawalFormValues | null>(
    null,
  );
  const [failure, setFailure] = useState<string | null>(null);
  const failureRef = useRef<HTMLDivElement>(null);
  const amountId = useId();
  const bankId = useId();

  const {
    control,
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<WithdrawalFormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    // Fokus diatur sendiri: isian Controller terdaftar belakangan, jadi urutan bawaan RHF bukan urutan tampilan.
    shouldFocusError: false,
    defaultValues: {
      amount: "",
      bank_code: previous?.bank_code,
      bank_account_number: previous?.bank_account_number ?? "",
      bank_account_name: previous?.bank_account_name ?? "",
    },
  });
  const amount = amountOf(useWatch({ control, name: "amount" }) ?? "");
  const fee = limits.withdrawal_admin_fee;

  useEffect(() => setFocus("amount"), [setFocus]);
  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  async function send(values: WithdrawalFormValues) {
    setFailure(null);
    try {
      onDone(await submit.mutateAsync(toRequest(values)));
    } catch (error) {
      // Saldo bisa sudah berubah di tab atau perangkat lain.
      if (error instanceof ApiError && error.code === "INSUFFICIENT_BALANCE")
        void client.invalidateQueries({ queryKey: qk.wallet });
      const message = applyFormError(error, mapWithdrawalError, setError);
      if (message) setFailure(message);
      else setConfirming(null);
    }
  }

  const min = minimumAmount(limits);
  const hint = `Minimal ${formatRupiah(min)}, paling banyak ${formatRupiah(limits.balance_available)}.`;

  return (
    <>
      <form
        onSubmit={handleSubmit(setConfirming, (invalid) => {
          const first = FIELD_ORDER.find((name) => invalid[name])
          if (first) setFocus(first)
        })}
        onMouseDown={keepFieldFocus}
        noValidate
        aria-label="Tarik saldo"
        className="grid gap-6 lg:grid-cols-5"
      >
        <div className="flex flex-col gap-5 lg:col-span-3">
          <Controller
            control={control}
            name="amount"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={amountId} className="text-sm font-medium">
                  Nominal
                </label>
                <Input
                  id={amountId}
                  ref={field.ref}
                  name={field.name}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={`${formatRupiah(min)}…`}
                  className="tabular-nums"
                  value={field.value ? formatRupiah(amountOf(field.value)) : ""}
                  onChange={(event) =>
                    field.onChange(digitsOnly(event.target.value))
                  }
                  onBlur={field.onBlur}
                  aria-invalid={errors.amount ? true : undefined}
                  aria-describedby={describedBy(
                    `${amountId}-hint`,
                    errors.amount && `${amountId}-error`,
                  )}
                />
                <FieldHint id={`${amountId}-hint`}>{hint}</FieldHint>
                <FieldError
                  id={`${amountId}-error`}
                  message={errors.amount?.message}
                />
              </div>
            )}
          />
          <Controller
            control={control}
            name="bank_code"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={bankId} className="text-sm font-medium">
                  Bank tujuan
                </label>
                <Select
                  name={field.name}
                  value={field.value ?? ""}
                  onValueChange={field.onChange}
                >
                  <SelectTrigger
                    id={bankId}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    className="w-full"
                    aria-invalid={errors.bank_code ? true : undefined}
                    aria-describedby={describedBy(
                      errors.bank_code && `${bankId}-error`,
                    )}
                  >
                    <SelectValue placeholder="Pilih bank…" />
                  </SelectTrigger>
                  <SelectContent>
                    {BANK_CODES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {BANK_LABEL[code]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError
                  id={`${bankId}-error`}
                  message={errors.bank_code?.message}
                />
              </div>
            )}
          />
          <TextField
            label="Nomor rekening"
            hint={previous ? "Diisi dari pencairan terakhir. Ubah kalau perlu." : undefined}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            error={errors.bank_account_number?.message}
            field={register("bank_account_number")}
          />
          <TextField
            label="Nama pemilik rekening"
            hint="Sesuai buku tabungan, supaya transfer tidak ditolak bank."
            autoComplete="name"
            error={errors.bank_account_name?.message}
            field={register("bank_account_name")}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <section
            aria-labelledby="judul-rincian"
            className="flex flex-col gap-3 rounded-lg bg-muted p-4"
          >
            <h3 id="judul-rincian" className="text-sm font-semibold">
              Rincian
            </h3>
            <Breakdown {...breakdown(amount, fee)} />
          </section>
          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
            <Button type="submit">Tinjau pencairan</Button>
            <Button type="button" variant="ghost" onClick={onCancel}>
              Batal
            </Button>
          </div>
        </div>
      </form>

      {/* Di luar form: event React menembus portal, jadi tombol dialog tidak boleh berada di pohon form. */}
      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (submit.isPending) return;
          if (!open) {
            setConfirming(null);
            setFailure(null);
          }
        }}
      >
        {confirming && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ajukan pencairan?</AlertDialogTitle>
              <AlertDialogDescription>
                Saldo tersedia langsung berkurang{" "}
                {formatRupiah(amountOf(confirming.amount))}. Kalau pengajuan
                ditolak atau transfernya gagal, saldo dikembalikan penuh.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-3 rounded-lg bg-muted p-4">
              <Breakdown {...breakdown(amountOf(confirming.amount), fee)} />
              <p className="border-t border-border pt-3 text-sm">
                Ke{" "}
                <span className="font-semibold">
                  {maskedAccount(
                    confirming.bank_code,
                    confirming.bank_account_number,
                  )}
                </span>{" "}
                a.n.{" "}
                <span className="font-semibold break-words">
                  {confirming.bank_account_name.trim()}
                </span>
              </p>
            </div>
            {failure && (
              <FormAlert tone="destructive" ref={failureRef}>
                {failure}
              </FormAlert>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={submit.isPending}>
                Kembali
              </AlertDialogCancel>
              <Button icon={ACTION_ICON.tarikSaldo}
                loading={submit.isPending}
                onClick={() => void send(confirming)}
              >
                {submit.isPending ? "Mengajukan…" : "Ajukan pencairan"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
}import { ACTION_ICON } from "@/lib/action-icons"

