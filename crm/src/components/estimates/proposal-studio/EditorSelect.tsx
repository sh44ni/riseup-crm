import { useId } from 'react';
import type { SelectHTMLAttributes } from 'react';

export function EditorSelect({
  label,
  children,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & { label: string }) {
  const id = useId();
  return (
    <div className="ps-field">
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id}>
        {children}
      </select>
    </div>
  );
}
