import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ContentFields } from './ContentFields';

it('keeps zero and blank prices distinct with the styled numeric control', () => {
  const change = vi.fn();
  render(<ContentFields value={{ price: 0 }} path="services.0" onChange={change} />);
  const price = screen.getByRole('textbox', { name: 'Price' });
  expect(price).toHaveValue('0');
  fireEvent.change(price, { target: { value: '' } });
  expect(change).toHaveBeenLastCalledWith({ price: null });
  fireEvent.change(price, { target: { value: '2500.75' } });
  expect(change).toHaveBeenLastCalledWith({ price: '2500.75' });
});
