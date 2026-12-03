// Suwak wyglądający jak pasek ładowania z klocków. Pod spodem prawdziwy <input type=range> (klawiatura, dostępność).
export function blockSlider(host, { min, max, step = 1, value, blocks = 20, label, onInput }) {
  host.classList.add('blocks');
  host.innerHTML = '';
  const track = document.createElement('div'); track.className = 'track';
  const cells = [];
  for (let i = 0; i < blocks; i++) { const c = document.createElement('i'); track.appendChild(c); cells.push(c); }
  const input = document.createElement('input');
  input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
  if (label) input.setAttribute('aria-label', label);
  host.append(track, input);
  const paint = () => {
    const f = (input.value - min) / (max - min);
    const on = Math.round(f * blocks);
    cells.forEach((c, i) => c.classList.toggle('on', i < on));
  };
  input.addEventListener('input', () => { paint(); onInput?.(+input.value); });
  paint();
  return {
    get value() { return +input.value; },
    set(v) { input.value = v; paint(); },
    setDisabled(d) { input.disabled = d; host.classList.toggle('off', d); },
    input,
  };
}
