"use client";

import { Send } from "lucide-react";

export function ChatInput({ value, onChange, onSend, disabled }: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
}) {
  return (
    <form
      className="sf-chat-input"
      onSubmit={(event) => { event.preventDefault(); onSend(); }}
    >
      <label htmlFor="stackforge-chat-input" className="sr-only">Message StackForge Assistant</label>
      <textarea
        id="stackforge-chat-input"
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onSend();
          }
        }}
        placeholder="Ask about the CLI, stack, Docker…"
        className="sf-input"
      />
      <button type="submit" className="sf-copy" disabled={disabled || !value.trim()} aria-label="Send message">
        <Send size={16} aria-hidden />
      </button>
    </form>
  );
}
