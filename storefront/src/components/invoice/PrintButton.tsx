'use client';

/** Opens the browser's print dialog for the sheet (the controls are hidden by the print stylesheet). The label is a prop so
 *  this client component carries no text bundle into a public page. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()}>
      {label}
    </button>
  );
}
