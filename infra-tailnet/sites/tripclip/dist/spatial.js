// Each frame is the same physical scene from a different camera angle.
const atlas = document.getElementById('atlasExample');
const atlasFrame = document.getElementById('atlasFrame');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const frames = new Map();
function prepareFrames() {
  if (still.matches || frames.size) return;
  for (const index of [0, 1, 2, 3, 4]) {
    const frame = new Image();
    frame.src = 'assets/atlas-' + index + '.webp';
    frames.set(index, frame);
  }
}
atlas.addEventListener('pointerenter', prepareFrames);
atlas.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || still.matches) return;
  const rect = atlas.getBoundingClientRect();
  const fraction = (event.clientX - rect.left) / rect.width;
  const index = Math.max(0, Math.min(4, Math.floor(fraction * 5)));
  const next = frames.get(index);
  if (next?.complete && next.naturalWidth) atlasFrame.src = next.src;
});
atlas.addEventListener('pointerleave', () => { atlasFrame.src = 'assets/atlas-2.webp'; });
