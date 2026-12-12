import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoAnnotations } from './PhotoAnnotations';

afterEach(cleanup);
describe('Photo outlines and labels', () => {
  it('requires enough points and saves normalized original-image coordinates', () => {
    const change = vi.fn();
    render(
      <PhotoAnnotations
        photo={{ url: '/roof.jpg', filename: 'roof.jpg', width: 1000, height: 500 }}
        onChange={change}
      />,
    );
    fireEvent.click(screen.getByText('Roof outlines & labels'));
    const image = screen.getByRole('button', { name: 'Place annotation point on photograph' });
    vi.spyOn(image, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: 400,
      height: 200,
      right: 410,
      bottom: 220,
      x: 10,
      y: 20,
      toJSON: () => ({}),
    });
    expect(screen.getByRole('button', { name: 'Save outline' })).toBeDisabled();
    for (const [clientX, clientY] of [
      [110, 70],
      [310, 70],
      [210, 170],
    ])
      fireEvent.click(image, { clientX, clientY, detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Save outline' }));
    expect(change.mock.calls[0][0][0]).toMatchObject({
      kind: 'polygon',
      color: 'blue',
      points: [
        { x: 0.25, y: 0.25 },
        { x: 0.75, y: 0.25 },
        { x: 0.5, y: 0.75 },
      ],
    });
    expect(change.mock.calls[0][1]).toEqual({ width: 1000, height: 500 });
  });
});
