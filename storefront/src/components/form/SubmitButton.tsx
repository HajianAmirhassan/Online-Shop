'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/Button';

/** Submit button that shows a pending state (spinner, aria-busy, ignores clicks) while its form's action runs. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = 'primary',
  size,
  block,
  iconOnly,
  disabled,
  'aria-disabled': ariaDisabled,
  'aria-label': ariaLabel,
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel?: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  iconOnly?: boolean;
  disabled?: boolean;
  /** Off but still focusable: for a button that turns itself off when pressed. */
  'aria-disabled'?: boolean;
  'aria-label'?: string;
  /** Sent with the form when this button submits it (several decisions on one form). */
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} block={block} iconOnly={iconOnly} loading={pending} disabled={disabled} aria-disabled={ariaDisabled || undefined} aria-label={ariaLabel} name={name} value={value}>
      {pending && iconOnly ? null : pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
