import { useRef, useState, type Ref } from 'react';

interface DiagramEditorProps {
  readonly id: string;
  readonly value: string;
  readonly hasErrors: boolean;
  /** Ids dos textos que descrevem o campo (dica de atalho e lista de erros). */
  readonly describedBy: string;
  readonly textareaRef: Ref<HTMLTextAreaElement>;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}

export function DiagramEditor({
  id,
  value,
  hasErrors,
  describedBy,
  textareaRef,
  onChange,
  onSubmit,
}: DiagramEditorProps) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const [currentLine, setCurrentLine] = useState(1);
  const lineCount = value.split('\n').length;

  /** Linha onde está o cursor, para destacar o número dela, como nas IDEs. */
  function updateCurrentLine(textarea: HTMLTextAreaElement) {
    const line = textarea.value.slice(0, textarea.selectionStart).split('\n').length;
    setCurrentLine(line);
  }

  return (
    <>
      {/* Rótulo próprio, diferente do título do painel, para o leitor não repetir "Código do diagrama". */}
      <label htmlFor={id} className="-mb-1 text-muted">
        Editor (sintaxe erDiagram do Mermaid)
      </label>
      {/* A moldura recebe o contorno de foco, para ele envolver também a numeração. */}
      <div className="editor-frame flex min-h-64 w-full flex-1 overflow-hidden rounded-sm border-2 border-muted bg-raised font-mono leading-relaxed">
        {/*
         * Numeração só visual: o leitor de tela já diz a linha nas mensagens de erro e no
         * Shift + Enter, e ler os números junto com o código atrapalharia.
         */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          data-testid="numeracao-linhas"
          className="shrink-0 overflow-hidden border-r-2 border-line py-2 pr-2 pl-3 text-right text-muted select-none"
        >
          {Array.from({ length: lineCount }, (_, index) => (
            <div
              key={index}
              className={index + 1 === currentLine ? 'font-semibold text-fg' : undefined}
            >
              {index + 1}
            </div>
          ))}
          {/* Sobra para acompanhar o fim do campo quando há barra de rolagem horizontal. */}
          <div className="h-8" />
        </div>
        {/* Sem quebra automática: cada linha do código fica na altura do seu número. */}
        <textarea
          id={id}
          ref={textareaRef}
          value={value}
          rows={16}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={hasErrors}
          aria-describedby={describedBy}
          className="min-w-0 flex-1 resize-y overflow-auto bg-transparent p-2 whitespace-pre text-fg outline-none lg:resize-none"
          onChange={(event) => {
            onChange(event.target.value);
            updateCurrentLine(event.target);
          }}
          onSelect={(event) => updateCurrentLine(event.currentTarget)}
          onScroll={(event) => {
            if (gutterRef.current) {
              gutterRef.current.scrollTop = event.currentTarget.scrollTop;
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              onSubmit();
            }
          }}
        />
      </div>
    </>
  );
}
