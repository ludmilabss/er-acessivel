import { useEffect, useId, useRef, type KeyboardEvent, type SyntheticEvent } from 'react';

interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  /** Diz o que acontece (ex.: "Apagar código"), em vez de um "OK" genérico. */
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Confirmação antes de uma ação que não dá para desfazer, num diálogo nativo (<dialog>) com o
 * papel alertdialog. O foco começa no próprio diálogo, e não num botão: assim o leitor de tela
 * lê o título e a mensagem (com o foco direto em Cancelar, o VoiceOver só dizia "Cancelar,
 * botão"), e um Enter sem querer não apaga nada. O Tab leva a Cancelar e fica preso no diálogo.
 * Esc cancela, e o foco volta para o botão que abriu o diálogo.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) {
      return;
    }
    openerRef.current = document.activeElement as HTMLElement | null;
    if (dialog.showModal) {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    dialog.focus();
  }, [open]);

  /** Fecha, devolve o foco a quem abriu e só então executa a escolha (que pode mover o foco). */
  function finish(choice: () => void) {
    const dialog = dialogRef.current;
    if (dialog?.close) {
      dialog.close();
    } else {
      dialog?.removeAttribute('open');
    }
    openerRef.current?.focus();
    choice();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(onCancel);
    }
  }

  /** O navegador também fecha o diálogo sozinho (ex.: gesto de voltar no Android). */
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    finish(onCancel);
  }

  const button = 'focus-ring rounded-sm border-2 px-4 py-1.5 font-semibold';

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      className="focus-ring m-auto w-[min(32rem,calc(100%-2rem))] rounded-sm border-2 border-line bg-raised p-6 text-fg backdrop:bg-black/60"
      onKeyDown={handleKeyDown}
      onCancel={handleCancel}
    >
      <h2 id={titleId} className="text-xl font-bold">
        {title}
      </h2>
      <p id={messageId} className="mt-3">
        {message}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className={`${button} border-muted bg-raised text-fg`}
          onClick={() => finish(onCancel)}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={`${button} border-danger bg-danger-bg text-danger`}
          onClick={() => finish(onConfirm)}
        >
          {/* Só visual: no Alto Contraste os dois botões têm a mesma cor, e o ícone os distingue. */}
          <span aria-hidden="true">⚠ </span>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
