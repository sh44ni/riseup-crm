import { useState } from 'react';
import { API_ORIGIN } from '@/lib/api';
import type { AnnotationPoint, PhotoAnnotation, ReferencePhoto } from './referenceTypes';

const colors = { blue: '#00b4ff', red: '#ff0000', yellow: '#fff000' };
const control = 'border rounded p-2 bg-transparent text-xs';

export function PhotoAnnotations({
  photo,
  onChange,
}: {
  photo: ReferencePhoto;
  onChange: (annotations: PhotoAnnotation[], dimensions: { width: number; height: number }) => void;
}) {
  const [kind, setKind] = useState<PhotoAnnotation['kind']>('polygon');
  const [color, setColor] = useState<PhotoAnnotation['color']>('blue');
  const [text, setText] = useState('');
  const [points, setPoints] = useState<AnnotationPoint[]>([]);
  const [dimensions, setDimensions] = useState({
    width: photo.width ?? 1000,
    height: photo.height ?? 1000,
  });
  const annotations = photo.annotations ?? [];
  const source = photo.url.startsWith('/') ? `${API_ORIGIN}${photo.url}` : photo.url;
  const minimum = kind === 'polygon' ? 3 : kind === 'polyline' ? 2 : 1;
  const finish = () => {
    if (points.length < minimum || (kind === 'label' && !text.trim()) || annotations.length >= 50)
      return;
    onChange(
      [...annotations, { id: crypto.randomUUID(), kind, color, points, stroke: 6, text }],
      dimensions,
    );
    setPoints([]);
  };
  const plotted = [
    ...annotations,
    ...(points.length ? [{ id: 'drawing', kind, color, points, stroke: 6, text }] : []),
  ];
  return (
    <details className="border rounded-lg p-3 space-y-3">
      <summary className="cursor-pointer text-sm font-semibold">Roof outlines & labels</summary>
      <p className="text-xs text-slate-500 mt-3">
        Click the original image to place points, then save the outline. Crop and zoom apply to the
        image and outlines together.
      </p>
      <div className="flex flex-wrap gap-2 my-3">
        <label className="text-xs">
          Shape{' '}
          <select
            className={control}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as PhotoAnnotation['kind']);
              setPoints([]);
            }}
          >
            <option value="polygon">Closed outline</option>
            <option value="polyline">Open line</option>
            <option value="label">Text label</option>
          </select>
        </label>
        <label className="text-xs">
          Color{' '}
          <select
            className={control}
            value={color}
            onChange={(event) => {
              setColor(event.target.value as PhotoAnnotation['color']);
            }}
          >
            <option value="blue">Blue</option>
            <option value="red">Red</option>
            <option value="yellow">Yellow</option>
          </select>
        </label>
        {kind === 'label' && (
          <input
            className={control}
            aria-label="Photo label text"
            maxLength={160}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            placeholder="Address or callout"
          />
        )}
      </div>
      <div className="relative bg-slate-100">
        <img
          src={source}
          alt="Original photograph for annotation"
          className="block w-full"
          onLoad={(event) => {
            const image = event.currentTarget;
            setDimensions({ width: image.naturalWidth, height: image.naturalHeight });
          }}
        />
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {plotted.map((annotation) => {
            const coordinates = annotation.points
              .map((point) => `${point.x * dimensions.width},${point.y * dimensions.height}`)
              .join(' ');
            const common = {
              fill: 'none',
              stroke: colors[annotation.color],
              strokeWidth: (annotation.stroke * dimensions.width) / 1000,
            };
            return annotation.kind === 'label' ? (
              <text
                key={annotation.id}
                x={annotation.points[0].x * dimensions.width}
                y={annotation.points[0].y * dimensions.height}
                fill={colors[annotation.color]}
                stroke="white"
                strokeWidth={dimensions.width * 0.002}
                paintOrder="stroke"
                fontSize={dimensions.width * 0.035}
                fontFamily="Arial"
                fontWeight="700"
              >
                {annotation.text}
              </text>
            ) : annotation.kind === 'polygon' ? (
              <polygon key={annotation.id} points={coordinates} {...common} />
            ) : (
              <polyline key={annotation.id} points={coordinates} {...common} />
            );
          })}
          {points.map((point, index) => (
            <circle
              key={index}
              cx={point.x * dimensions.width}
              cy={point.y * dimensions.height}
              r={dimensions.width * 0.006}
              fill={colors[color]}
              stroke="white"
              strokeWidth={dimensions.width * 0.002}
            />
          ))}
        </svg>
        <button
          type="button"
          className="absolute inset-0 w-full h-full cursor-crosshair"
          aria-label="Place annotation point on photograph"
          onClick={(event) => {
            if (points.length >= 100) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const point =
              event.detail === 0
                ? { x: 0.5, y: 0.5 }
                : {
                    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
                    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
                  };
            setPoints((previous) => (kind === 'label' ? [point] : [...previous, point]));
          }}
        />
      </div>
      <div className="flex gap-2 my-3">
        <button
          type="button"
          className={control}
          disabled={
            points.length < minimum ||
            (kind === 'label' && !text.trim()) ||
            annotations.length >= 50
          }
          onClick={finish}
        >
          Save {kind === 'label' ? 'label' : 'outline'}
        </button>
        <button
          type="button"
          className={control}
          disabled={!points.length}
          onClick={() => {
            setPoints((previous) => previous.slice(0, -1));
          }}
        >
          Undo point
        </button>
        <button
          type="button"
          className={control}
          disabled={!points.length}
          onClick={() => {
            setPoints([]);
          }}
        >
          Cancel drawing
        </button>
      </div>
      <ul className="space-y-2 text-xs">
        {annotations.map((annotation, index) => (
          <li className="flex gap-2 items-center" key={annotation.id}>
            <span className="flex-1">
              {index + 1}. {annotation.color} {annotation.kind}
              {annotation.text ? `: ${annotation.text}` : ''}
            </span>
            <button
              type="button"
              className={control}
              aria-label={`Remove annotation ${index + 1}`}
              onClick={() => {
                onChange(
                  annotations.filter((item) => item.id !== annotation.id),
                  dimensions,
                );
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
