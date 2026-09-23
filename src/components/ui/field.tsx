"use client";

import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "@/lib/utils";

/** Campos de formulário padronizados (input, select, textarea) com label e erro. */

const FIELD_BASE =
  "w-full rounded-lg border border-white/10 bg-ink-900/80 px-3 text-sm text-zinc-100 " +
  "placeholder:text-zinc-600 transition-colors duration-150 " +
  "hover:border-white/20 focus:border-army-500 focus:outline-none focus:ring-2 focus:ring-army-500/25";

interface FieldWrapperProps {
  label: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FieldWrapper({ label, error, children, className }: FieldWrapperProps): ReactNode {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">{label}</span>
      {children}
      {error ? <span className="text-xs text-red-400">{error}</span> : null}
    </label>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  wrapperClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, className, wrapperClassName, ...props },
  ref,
) {
  return (
    <FieldWrapper label={label} error={error} className={wrapperClassName}>
      <input ref={ref} className={cn(FIELD_BASE, "h-10", className)} {...props} />
    </FieldWrapper>
  );
});

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  wrapperClassName?: string;
  children: ReactNode;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, error, className, wrapperClassName, children, ...props },
  ref,
) {
  return (
    <FieldWrapper label={label} error={error} className={wrapperClassName}>
      <select ref={ref} className={cn(FIELD_BASE, "h-10 appearance-none", className)} {...props}>
        {children}
      </select>
    </FieldWrapper>
  );
});

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  wrapperClassName?: string;
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField({ label, error, className, wrapperClassName, ...props }, ref) {
    return (
      <FieldWrapper label={label} error={error} className={wrapperClassName}>
        <textarea
          ref={ref}
          className={cn(FIELD_BASE, "min-h-20 py-2 resize-y", className)}
          {...props}
        />
      </FieldWrapper>
    );
  },
);
