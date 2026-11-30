"use client"

import * as React from "react"
import { OTPInput, OTPInputContext } from "input-otp"
import { cn } from "@/lib/utils"

// Dari shadcn CLI (input-otp, usulan D329), dirapikan ke token DS v2.1 seperti Input: tinggi 48 px dan huruf
// 16 px ke atas (Safari iOS tidak memperbesar), fokus garis --foreground plus cincin --ring berjarak. Tanpa
// varian gelap (di luar cakupan) dan tanpa pemisah. Kursor palsu diam, bukan berkedip: globals.css tidak punya
// animasinya, dan kedipan terus-menerus melanggar prefers-reduced-motion.
function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      containerClassName={cn("flex items-center gap-2 has-disabled:opacity-50", containerClassName)}
      className={cn("disabled:cursor-not-allowed", className)}
      {...props}
    />
  )
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="input-otp-group" className={cn("flex items-center gap-2", className)} {...props} />
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  index: number
}) {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {}

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        "relative flex h-12 w-11 items-center justify-center rounded-md border border-input bg-card text-h3 font-semibold text-foreground tabular-nums transition-colors",
        "aria-invalid:border-destructive",
        "data-[active=true]:z-10 data-[active=true]:border-foreground data-[active=true]:ring-2 data-[active=true]:ring-ring data-[active=true]:ring-offset-2 data-[active=true]:ring-offset-card",
        "data-[active=true]:aria-invalid:border-destructive",
        className,
      )}
      {...props}
    >
      {char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <div className="h-5 w-px bg-foreground" />
        </div>
      )}
    </div>
  )
}

export { InputOTP, InputOTPGroup, InputOTPSlot }
