import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { Calendar } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatDate, parseDateInput } from "../../src/utils/date"

const inputClass =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  if (type === "date") return <DateInput className={className} {...props} />
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(inputClass, className)}
      {...props}
    />
  )
}

// Native date fields display in the browser's language (often MM/DD/YYYY), which a page cannot
// change. This shows DD/MM/YYYY text and keeps a hidden native field for the calendar, so
// callers still get a normal change event with a YYYY-MM-DD value.
function DateInput({ className, value, onChange, disabled, placeholder, title, ...props }: React.ComponentProps<"input">) {
  const iso = String(value ?? "")
  const [text, setText] = React.useState(() => formatDate(iso, ""))
  const textRef = React.useRef<HTMLInputElement>(null)
  const nativeRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    setText(t => (parseDateInput(t) === iso ? t : formatDate(iso, "")))
  }, [iso])

  React.useEffect(() => {
    textRef.current?.setCustomValidity(text && !parseDateInput(text) ? "Enter a valid date as DD/MM/YYYY" : "")
  }, [text])

  const type = (next: string) => {
    setText(next)
    const native = nativeRef.current
    const parsed = parseDateInput(next)
    if (!native || native.value === parsed) return
    // Go through the native setter so React fires the caller's onChange.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(native, parsed)
    native.dispatchEvent(new Event("input", { bubbles: true }))
  }

  return (
    <div
      data-slot="input"
      className={cn(inputClass, "relative flex items-center gap-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50", disabled && "opacity-50", className)}
    >
      <input
        {...props}
        title={title ?? placeholder}
        ref={textRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder="DD/MM/YYYY"
        disabled={disabled}
        value={text}
        onChange={e => type(e.target.value)}
        onBlur={() => { if (parseDateInput(text)) setText(formatDate(parseDateInput(text))) }}
        className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
      />
      <button
        type="button"
        aria-label="Open calendar"
        disabled={disabled}
        onClick={() => nativeRef.current?.showPicker()}
        className="shrink-0 text-muted-foreground hover:text-foreground"
      >
        <Calendar className="size-3.5" />
      </button>
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={iso}
        onChange={onChange}
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-0"
      />
    </div>
  )
}

export { Input }
