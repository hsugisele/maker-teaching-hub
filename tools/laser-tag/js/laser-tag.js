(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const stage = document.getElementById('svg-stage');
  const textInput = document.getElementById('tag-text-input');
  const widthInput = document.getElementById('tag-width-input');
  const heightInput = document.getElementById('tag-height-input');
  const holeInput = document.getElementById('hole-dia-input');
  const widthVal = document.getElementById('width-val');
  const heightVal = document.getElementById('height-val');
  const holeVal = document.getElementById('hole-val');
  const readout = document.getElementById('dimension-readout');
  const downloadBtn = document.getElementById('download-svg-btn');

  let currentSvg = null;

  function renderTag() {
    const w = Number(widthInput.value);
    const h = Number(heightInput.value);
    const holeDia = Number(holeInput.value);
    const label = textInput.value.trim() || 'MAKER';

    widthVal.textContent = String(w);
    heightVal.textContent = String(h);
    holeVal.textContent = String(holeDia);
    readout.textContent = `外框尺寸：${w} × ${h} mm · 吊孔直徑：${holeDia} mm`;

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('xmlns', SVG_NS);
    svg.setAttribute('width', `${w}mm`);
    svg.setAttribute('height', `${h}mm`);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.style.width = '100%';
    svg.style.maxWidth = '420px';
    svg.style.height = 'auto';

    const plate = document.createElementNS(SVG_NS, 'rect');
    plate.setAttribute('x', '0.5');
    plate.setAttribute('y', '0.5');
    plate.setAttribute('width', String(w - 1));
    plate.setAttribute('height', String(h - 1));
    plate.setAttribute('rx', '4');
    plate.setAttribute('fill', '#e8d5b7');
    plate.setAttribute('stroke', '#dc2626');
    plate.setAttribute('stroke-width', '0.6');

    const hole = document.createElementNS(SVG_NS, 'circle');
    hole.setAttribute('cx', '9');
    hole.setAttribute('cy', String(h / 2));
    hole.setAttribute('r', String(holeDia / 2));
    hole.setAttribute('fill', '#f5f7fa');
    hole.setAttribute('stroke', '#dc2626');
    hole.setAttribute('stroke-width', '0.6');

    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('x', String(w / 2 + 4));
    text.setAttribute('y', String(h / 2 + 2.5));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('font-family', 'sans-serif');
    text.setAttribute('font-weight', '700');
    text.setAttribute('font-size', String(Math.max(5, Math.min(9, h * 0.22))));
    text.setAttribute('fill', '#1f2937');
    text.textContent = label;

    svg.appendChild(plate);
    svg.appendChild(hole);
    svg.appendChild(text);

    currentSvg = svg;
    stage.replaceChildren(svg);
  }

  downloadBtn.addEventListener('click', () => {
    if (!currentSvg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(currentSvg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'laser-tag.svg';
    link.click();
    URL.revokeObjectURL(url);
  });

  [textInput, widthInput, heightInput, holeInput].forEach((input) => {
    input.addEventListener('input', renderTag);
  });

  renderTag();
})();
