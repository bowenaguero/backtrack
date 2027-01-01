'use client';

import { Button } from '@/components/ui/button';
import { CloseButton } from '@/components/ui/close-button';
import { closeDialog, closeOnBackdrop, useDialogMotion } from '@/lib/dialog-motion';
import { useEffect, useRef } from 'react';

interface ReplaceDialogProps {
  /** What was dropped. Null keeps the dialog closed. */
  name: string | null;
  /** What is open now, in words. */
  contents: string;
  onReplace: () => void;
  /** Present when the drop can join what is open instead. */
  onAdd?: () => void;
  onCancel: () => void;
}

// A drop on an open history asks first, so a stray drag cannot swap the evidence out.
export default function ReplaceDialog({ name, contents, onReplace, onAdd, onCancel }: ReplaceDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogMotion(dialogRef);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (name && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    }
    if (!name && dialog.open) closeDialog(dialog);
  }, [name]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="replace-title"
      aria-describedby="replace-description"
      onClose={onCancel}
      onClick={closeOnBackdrop}
      className="relative m-auto w-[min(24rem,calc(100%-2rem))] rounded-lg border border-gray-700 bg-gray-900 p-5 text-left text-gray-200"
    >
      <CloseButton label="Keep what is open" onClick={onCancel} className="absolute right-3 top-3" />
      <h2 id="replace-title" className="pr-12 text-base font-medium text-balance">
        Replace what’s open?
      </h2>
      <p id="replace-description" className="mt-2 text-sm break-words text-gray-400">
        <span className="text-gray-200" translate="no">{name}</span> will replace the {contents} open now. The open history is cleared first, so if the new file can’t
        be read you will need to load this one again. Pins, tags, notes and saved sessions stay.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button ref={cancelRef} variant="outline" className="h-11 border-white/20 text-gray-100 md:h-9" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="outline" className="h-11 border-white/20 text-gray-100 md:h-9" onClick={onReplace}>
          Replace
        </Button>
        {onAdd && (
          <Button className="h-11 md:h-9" onClick={onAdd}>
            Add to this history
          </Button>
        )}
      </div>
    </dialog>
  );
}
