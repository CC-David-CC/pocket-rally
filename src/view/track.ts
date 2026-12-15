import {circuits, type Track} from '../model/rally.ts';

export const VIEW_WIDTH = 640, VIEW_HEIGHT = 420;

export function trackFrame(track: Track) {
  const {left, right, top, bottom} = circuits[track.id];
  const scale = Math.min(
    (VIEW_WIDTH - 32) / (right - left),
    (VIEW_HEIGHT - 32) / (bottom - top),
  );
  return {
    scale,
    x: VIEW_WIDTH / 2 - (left + right) * scale / 2,
    y: VIEW_HEIGHT / 2 - (top + bottom) * scale / 2,
  };
}
