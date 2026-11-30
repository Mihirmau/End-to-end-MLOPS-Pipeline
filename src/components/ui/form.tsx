import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { AlertCircle, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SelectOption } from '@/config/predictionSchema'

interface FormFieldProps {
  id: string
  label: string
  required?: boolean
  hint?: ReactNode
  error?: string
  children: ReactNode
  className?: string
  suffix?: ReactNode
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
  className,
  suffix,
}: FormFieldProps) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12px] font-semibold text-ink-700">
          {label}
          {required ? (
            <span className="ml-0.5 text-[#be123c]" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {suffix}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1 text-[11px] font-medium text-[#be123c]">
          <AlertCircle size={11} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-4 text-ink-400">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean
  suffix?: string
}

export function TextInput({ invalid, className, suffix, id, ...props }: TextInputProps) {
  return (
    <div className="relative">
      <input
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className={cn(
          'num h-10 w-full rounded-xl border bg-white px-3 text-[13px] text-ink-900 shadow-[0_1px_1px_rgba(8,17,31,0.03)] transition-colors placeholder:text-ink-300',
          invalid
            ? 'border-[#e7a4b4] focus:border-[#be123c]'
            : 'border-line-strong hover:border-ink-200 focus:border-brand-500',
          suffix ? 'pr-16' : '',
          className,
        )}
        {...props}
      />
      {suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-medium text-ink-400">
          {suffix}
        </span>
      ) : null}
    </div>
  )
}

interface SelectInputProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean
  options: SelectOption[]
  placeholder?: string
}

export function SelectInput({
  invalid,
  options,
  placeholder = 'Select an option',
  className,
  id,
  ...props
}: SelectInputProps) {
  return (
    <div className="relative">
      <select
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className={cn(
          'h-10 w-full appearance-none rounded-xl border bg-white pl-3 pr-9 text-[13px] text-ink-900 shadow-[0_1px_1px_rgba(8,17,31,0.03)] transition-colors',
          invalid
            ? 'border-[#e7a4b4] focus:border-[#be123c]'
            : 'border-line-strong hover:border-ink-200 focus:border-brand-500',
          className,
        )}
        {...props}
      >
        <option value="" disabled={props.required}>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"
        aria-hidden="true"
      />
    </div>
  )
}
