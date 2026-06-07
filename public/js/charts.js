// Simple Canvas-based line chart, no dependencies.
window.PawlogChart = (function () {
  function draw(canvas, points, options) {
    options = options || {};
    const ctx = canvas.getContext('2d');
    // Use display size and account for devicePixelRatio
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const padding = { top: 16, right: 16, bottom: 28, left: 44 };
    const W = cssW - padding.left - padding.right;
    const H = cssH - padding.top - padding.bottom;

    if (!points || !points.length) {
      ctx.fillStyle = '#9ca3af';
      ctx.font = '13px -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No data yet', cssW / 2, cssH / 2);
      return;
    }

    const xs = points.map((p) => +new Date(p.x));
    const ys = points.map((p) => p.y);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    let yMin = Math.min(...ys);
    let yMax = Math.max(...ys);
    if (yMin === yMax) { yMin -= 1; yMax += 1; }
    const yPad = (yMax - yMin) * 0.1;
    yMin -= yPad;
    yMax += yPad;
    const xSpan = xMax - xMin || 1;
    const ySpan = yMax - yMin || 1;

    // axes
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top);
    ctx.lineTo(padding.left, padding.top + H);
    ctx.lineTo(padding.left + W, padding.top + H);
    ctx.stroke();

    // y-axis ticks
    ctx.fillStyle = '#6b7280';
    ctx.font = '11px -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const v = yMin + (ySpan * i) / yTicks;
      const y = padding.top + H - (H * i) / yTicks;
      ctx.fillText(v.toFixed(1), padding.left - 6, y);
      ctx.strokeStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + W, y);
      ctx.stroke();
    }

    // x-axis labels (first, mid, last)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labels = points.length <= 4
      ? points.map((_, i) => i)
      : [0, Math.floor(points.length / 2), points.length - 1];
    for (const i of labels) {
      const x = padding.left + ((xs[i] - xMin) / xSpan) * W;
      const d = new Date(xs[i]);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
      ctx.fillStyle = '#6b7280';
      ctx.fillText(label, x, padding.top + H + 4);
    }

    // line
    ctx.strokeStyle = options.color || '#2563eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = padding.left + ((+new Date(p.x) - xMin) / xSpan) * W;
      const y = padding.top + H - ((p.y - yMin) / ySpan) * H;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // points
    ctx.fillStyle = options.color || '#2563eb';
    points.forEach((p) => {
      const x = padding.left + ((+new Date(p.x) - xMin) / xSpan) * W;
      const y = padding.top + H - ((p.y - yMin) / ySpan) * H;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return { draw };
})();
