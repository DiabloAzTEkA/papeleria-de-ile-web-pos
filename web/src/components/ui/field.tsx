import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
  // Elemento a la derecha dentro del input (p
  trailing?: ReactNode;
}

// Input accesible: <label for>, aria-invalid y aria-describedby enlazados al error
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, hint, trailing, className, id, ...props },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={inputId} className="block text-sm font-semibold text-ink-700">
        {label}
      </label>
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? descId : undefined}
          className={cn(
            "h-11 w-full rounded-xl bg-surface px-3.5 text-sm text-ink-900 ring-1 ring-ink-100",
            "transition-[box-shadow,border-color,background-color] duration-150 ease-out-strong",
            "placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500",
            error && "ring-2 ring-red-500 focus:ring-red-500",
            trailing && "pr-11",
          )}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {(error || hint) && (
        <p id={descId} role={error ? "alert" : undefined} className={cn("text-xs", error ? "font-medium text-red-600" : "text-ink-500")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});
