import { RenderBotMessage } from "@/lib/chatbot/render-message";

export type ChatMessageData = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
};

export function ChatMessage({ message }: { message: ChatMessageData }) {
  return (
    <div className="sf-chat-message" data-role={message.role}>
      <span className="sr-only">{message.role === "user" ? "You: " : "StackForge Assistant: "}</span>
      {message.role === "user" ? <p>{message.content}</p> : <RenderBotMessage content={message.content} />}
    </div>
  );
}
