import { useId, useState } from 'react';
import { parseMoney } from './editorValues';

export function PercentField({
  label,
  basisPoints,
  onChange,
}: {
  label: string;
  basisPoints: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [error, setError] = useState('');
  return (
    <div className="ps-field">
      <label htmlFor={id}>{label}</label>
      <input
        key={basisPoints}
        id={id}
        inputMode="decimal"
        defaultValue={String(basisPoints / 100)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onBlur={(event) => {
          const text = event.target.value.trim();
          const value = /^\d{1,3}(\.\d{0,2})?$/.test(text) ? parseMoney(text) : null;
          if (value === null || value > 10000) {
            event.target.value = String(basisPoints / 100);
            setError('Rate unchanged. Enter 0–100 with up to two decimal places.');
            return;
          }
          onChange(value);
          setError('');
        }}
      />
      {error && (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
