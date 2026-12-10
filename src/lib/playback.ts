export const PLAYBACK_SPEEDS = [
  { value: 0.05, label: '0,05×' },
  { value: 0.1, label: '0,1×' },
  { value: 0.2, label: '0,2×' },
  { value: 0.5, label: '0,5×' },
  { value: 1, label: '1×' },
  { value: 3, label: '3×' },
  { value: -1, label: 'Макс.' }
];

export function playbackDelay(speed: number) {
  if (speed === -1) return 10;
  if (speed === 3) return 45;
  return Math.round(150 / speed);
}
