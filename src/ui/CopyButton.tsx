import { useState } from "react";

interface CopyButtonProps {
  value: string;
  label: string;
  className?: string;
  disabled?: boolean;
  disabledTitle?: string;
}

async function copyWithFallback(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Fall through to the keyboard-accessible textarea copy path.
    }
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("Copy was not available in this browser.");
}

export function CopyButton({ value, label, className = "", disabled = false, disabledTitle }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const copy = async () => {
    if (disabled) return;
    try {
      await copyWithFallback(value);
      setCopied(true);
      setError("");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy is unavailable. Select and copy the text manually.");
    }
  };

  return (
    <span className="copy-wrap">
      <button
        type="button"
        className={`button button-secondary ${className}`}
        onClick={copy}
        disabled={disabled}
        title={disabled ? disabledTitle : undefined}
      >
        {copied ? "Copied" : label}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? "Copied to clipboard" : error}</span>
      {error && <span className="copy-error" role="status">{error}</span>}
    </span>
  );
}
