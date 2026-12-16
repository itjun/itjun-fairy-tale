import { useEffect, useRef } from 'react';
import { drawPortrait, portraitSource } from './family-art.js';

export function FamilyPortrait({ id, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const image = new Image();
    const canvas = ref.current;
    image.onload = () => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 627, 627);
      drawPortrait(ctx, id, image);
    };
    image.src = `./assets/${portraitSource(id)}.webp`;
    return () => { image.onload = null; };
  }, [id]);
  return <canvas className={className} width={627} height={627} ref={ref} aria-hidden="true" />;
}
