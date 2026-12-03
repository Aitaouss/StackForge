export function SuggestedQuestions({ questions, onSelect }: {
  questions: readonly string[];
  onSelect: (question: string) => void;
}) {
  return (
    <div className="sf-chat-suggestions">
      {questions.map((question) => (
        <button key={question} type="button" onClick={() => onSelect(question)}>{question}</button>
      ))}
    </div>
  );
}
