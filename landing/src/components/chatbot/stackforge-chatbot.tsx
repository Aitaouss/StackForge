"use client";

import { MessageSquare, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { CHATBOT_GREETING, SUGGESTED_QUESTIONS } from "@/data/stackforge-chatbot";
import { findChatbotAnswer } from "@/lib/chatbot/find-chatbot-answer";
import { ChatInput } from "./chat-input";
import { ChatMessage, type ChatMessageData } from "./chat-message";
import { SuggestedQuestions } from "./suggested-questions";
import { TypingIndicator } from "./typing-indicator";

export function StackForgeChatbot() {
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [extraSuggestions, setExtraSuggestions] = useState<readonly string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const responseTimer = useRef<ReturnType<typeof setTimeout>>();
  const messageId = useRef(0);
  const titleId = useId();
  const panelId = useId();

  useEffect(() => () => clearTimeout(responseTimer.current), []);
  useEffect(() => {
    if (scrollArea.current) scrollArea.current.scrollTop = scrollArea.current.scrollHeight;
  }, [messages, typing, extraSuggestions]);

  function showChat() {
    if (!messages.length) {
      setMessages([{ id: "greeting", role: "assistant", content: CHATBOT_GREETING }]);
    }
    dialog.current?.showModal();
  }

  function submitQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed || typing) return;

    const id = ++messageId.current;
    setExtraSuggestions([]);
    setMessages((current) => [...current, { id: `question-${id}`, role: "user", content: trimmed }]);
    setInput("");
    setTyping(true);

    responseTimer.current = setTimeout(() => {
      const result = findChatbotAnswer(trimmed);
      setMessages((current) => [...current, { id: `answer-${id}`, role: "assistant", content: result.answer }]);
      if (result.isFallback) setExtraSuggestions(result.suggestions);
      setTyping(false);
    }, 350);
  }

  return (
    <>
      <button
        type="button"
        ref={launcher}
        aria-label="Open StackForge assistant"
        title="Open StackForge assistant"
        aria-haspopup="dialog"
        aria-controls={panelId}
        onClick={showChat}
        className="sf-chat-launcher"
      >
        <MessageSquare size={19} aria-hidden />
      </button>
      <dialog id={panelId} ref={dialog} className="sf-chat-panel" aria-labelledby={titleId} onClose={() => launcher.current?.focus()}>
        <div className="sf-chat-layout">
          <header className="sf-chat-header">
            <Image className="sf-brand-mark" src="/icon.svg" width={32} height={32} alt="" unoptimized />
            <h2 id={titleId}>StackForge Assistant</h2>
            <button type="button" className="sf-copy" onClick={() => dialog.current?.close()} aria-label="Close chat">
              <X size={17} aria-hidden />
            </button>
          </header>
          <div ref={scrollArea} className="sf-chat-log myscroll" role="log" aria-live="polite" aria-relevant="additions">
            {messages.map((message) => <ChatMessage key={message.id} message={message} />)}
            {typing && <TypingIndicator />}
            {messages.length === 1 && !typing && <SuggestedQuestions questions={SUGGESTED_QUESTIONS} onSelect={submitQuestion} />}
            {extraSuggestions.length > 0 && !typing && <SuggestedQuestions questions={extraSuggestions} onSelect={submitQuestion} />}
          </div>
          <ChatInput value={input} onChange={setInput} onSend={() => submitQuestion(input)} disabled={typing} />
        </div>
      </dialog>
    </>
  );
}
