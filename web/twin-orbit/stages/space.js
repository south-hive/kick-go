import { panorama } from './racing.js'
// Original low-resolution orbital panorama. Draw once per viewport.
export function sky(theme = 'sunset') {
  if (theme === 'coast' || theme === 'night') {
    const canvas = document.querySelector('#space')
    return panorama(canvas, theme === 'night', canvas.clientWidth / Math.max(1, canvas.clientHeight))
  }
  const snow = theme === 'snow', aurora = theme === 'aurora' || snow,
    ember = theme === 'ember'
  const canvas = document.querySelector('#space'),
    c = canvas.getContext('2d')
  const s = Math.max(1.5, Math.min(3, innerWidth / 550)),
    w = (canvas.width = Math.ceil(innerWidth / s)),
    h = (canvas.height = Math.ceil(innerHeight / s))
  let seed = aurora ? 811 : ember ? 147 : 503
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function rect(x, y, a, b, color) {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b))
  }
  function glow(x, y, r, color) {
    let g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    rect(x - r, y - r, r * 2, r * 2, g)
  }
  let g = c.createLinearGradient(0, 0, 0, h)
  const bands = aurora
    ? ['#031631', '#063349', '#096768', '#35b78e', '#c9f8e0']
    : ember
      ? ['#210e28', '#4d1934', '#a33247', '#f26d45', '#ffce87']
      : ['#080c22', '#13143b', '#31215d', '#824676', '#f29583']
  bands.forEach((color, i) => g.addColorStop([0, 0.27, 0.56, 0.81, 1][i], color))
  rect(0, 0, w, h, g)
  glow(0, h * 0.62, w * 0.48, '#3047a6')
  glow(w, h * 0.6, w * 0.5, aurora ? '#1b7977' : ember ? '#b03328' : '#702a81')
  if (aurora) {
    for (let x = 0; x < w; x += 2) {
      const y = h * (0.3 + 0.105 * Math.sin((9 * x) / w) + 0.023 * Math.sin(x / 12))
      const curtain = c.createLinearGradient(0, 0, 0, y)
      curtain.addColorStop(0, 'transparent')
      curtain.addColorStop(0.9, x < w / 2 ? '#52ffbd66' : '#9f7dfa88')
      curtain.addColorStop(1, '#cbfff0a0')
      rect(x, 0, 2, y, curtain)
    }
  }
  for (let i = 0; i < Math.floor((w * h) / 250); i++) {
    let x = rng() * w,
      y = rng() * h,
      col = ['#58709c', '#bfbdea', '#727bb6', '#e3f3ff', '#ffdda5'][i % 5]
    rect(x, y, 1, 1, col)
    if (i % 32 === 0) {
      glow(x, y, 7, '#adc1ff66')
      rect(x - 1, y, 3, 1, col)
      rect(x, y - 2, 1, 5, col)
      rect(x, y, 1, 1, '#fff')
    }
  }
  for (let i = 0; i < 13; i++) {
    let x = rng() * w,
      y = rng() * h * 0.77
    for (let j = 0; j < 18; j++) {
      c.globalAlpha = 1 - j / 18
      rect(x + j, y - j * 0.45, 1, 1, i % 2 ? '#7cc6ff' : '#c990ed')
    }
    c.globalAlpha = 1
  }
  function planet(x, y, r, colors, ring) {
    glow(x, y, r * 2, colors[1] + '70')
    function rings(front) {
      c.save()
      c.translate(x, y)
      c.rotate(-0.33)
      for (let i = 0; i < 12; i++) {
        c.beginPath()
        c.ellipse(
          0,
          0,
          r * (1.48 + i * 0.052),
          r * (0.34 + i * 0.015),
          0,
          front ? 0 : Math.PI,
          front ? Math.PI : Math.PI * 2,
        )
        c.lineWidth = r * 0.034
        c.strokeStyle = ['#fac0c8aa', '#bda8fbaa', '#fdd4bb55', '#fedfa7aa', '#eeeeff20'][i % 5]
        c.stroke()
      }
      c.restore()
    }
    if (ring) rings(false)
    for (let v = -r; v <= r; v++) {
      let spread = Math.floor(Math.sqrt(r * r - v * v))
      for (let u = -spread; u <= spread; u++) {
        let band = 0.09 * Math.sin((v + 0.22 * u + Math.sqrt(r * r - v * v - u * u) * 0.25) * 0.6)
        let f = (v * 0.74 + u * 0.53) / r + band + rng() * 0.05
        rect(x + u, y + v, 1, 1, colors[Math.max(0, Math.min(6, Math.floor(3 + f * 3.9)))])
      }
    }
    if (ring) rings(true)
  }
  planet(
    (aurora ? 0.16 : 0.825) * w,
    0.255 * h,
    Math.round(Math.min(w * 0.076, h * 0.125) * (ember ? 1.4 : 1)),
    aurora
      ? ['#f0fff9', '#a5f8fa', '#64dbdc', '#4a96c9', '#395a87', '#25446a', '#1e3049']
      : ember
        ? ['#fff8d5', '#ffdd93', '#ffb662', '#fc8246', '#c05040', '#892840', '#591a35']
        : ['#ffe3ad', '#ffa09a', '#e374a2', '#bc5eac', '#764398', '#432e7e', '#292156'],
    !ember,
  )
  planet(
    (aurora ? 0.85 : 0.135) * w,
    0.315 * h,
    Math.round(Math.min(w * 0.039, h * 0.068)),
    ['#aefffa', '#6edff0', '#4a9cda', '#4667ba', '#354193', '#242960', '#1c1a4b'],
    false,
  )
  // Limb of the lower planet and the lit cloud decks.
  for (let x = 0; x < w; x++) {
    let y = h * 0.78 + h * 0.36 * ((x - w / 2) / w) ** 2
    if (ember) y -= Math.abs(Math.sin(x * 0.035)) * h * 0.08
    rect(x, y - 3, 1, 3, aurora ? '#a1fffb' : ember ? '#ffce88' : '#f8a7bd')
    rect(x, y - 1, 1, 1, '#fff9cf')
    rect(x, y, 1, h - y, aurora ? '#128281' : ember ? '#a73538' : '#513b89')
    for (let i = 0; i < 5; i++) rect(x, y + Math.floor(rng() * 15), Math.floor(rng() * 6) + 1, 1, '#be83c488')
  }
  for (let i = 0; i < 3; i++) {
    let n = 0
    for (let x = 0; x < w; x++) {
      n = n * 0.93 + rng() * 4 - 2
      let y = h * (0.845 + i * 0.045) + n + 4 * Math.sin(x * 0.11)
      rect(
        x,
        y,
        1,
        h - y,
        (aurora
          ? ['#155267', '#113c51', '#0c283f']
          : ember
            ? ['#812742', '#451b36', '#270f27']
            : ['#443674', '#282656', '#101637'])[i],
      )
    }
  }
  function station(x, y, flip, light, dark, bright) {
    c.save()
    c.translate(Math.round(x), Math.round(y))
    c.scale(flip, 1)
    const ink = '#080e28',
      metal = '#34375b',
      side = '#181c41'
    function tower(x, y, a, h) {
      rect(x - 1, y - 1, a + 2, h, ink)
      rect(x, y, a, h, side)
      rect(x, y, a, 2, metal)
      rect(x + a - 3, y, 3, h, ink)
      rect(x + a - 2, y, 2, 12, light)
      for (let k = 5; k < h; k += 7) {
        rect(x, y + k, a - 4, 2, ink)
        for (let j = 2; j < a - 5; j += 3)
          if (rng() < 0.42) rect(x + j, y + k, 2, 1, rng() < 0.7 ? light : '#ffce87')
      }
    }
    for (let j = -74; j < 76; j += 11) tower(j, rng() * 30 + 15, 10 + Math.floor(rng() * 6), 90)
    tower(-9, -22, 19, 92)
    tower(-6, -35, 11, 26)
    tower(-3, -41, 5, 7)
    rect(-1, -67, 2, 30, metal)
    rect(0, -67, 1, 18, light)
    rect(-1, -68, 3, 2, '#fff2ce')
    glow(0, -68, 9, light)
    rect(-12, -49, 1, 42, light)
    rect(13, -34, 1, 45, light)
    for (let j = 0; j < 2; j++) {
      const d = j ? 1 : -1
      rect(d * 16, 0, d * 31, 3, ink)
      for (let k = 0; k < 3; k++) {
        let p = d * (24 + k * 9)
        rect(p, -9, d * 9, 20, ink)
        rect(p + d, -8, d * 7, 18, dark)
        for (let m = -8; m < 10; m += 4) rect(p + d, m, d * 7, 1, metal)
        rect(p + d, -9, d * 8, 1, light)
      }
    }
    for (let k = 0; k < 2; k++) {
      let z = k ? 16 : -17,
        a = k ? 34 : 23
      for (let t = -6; t <= 6; t++) {
        let b = Math.round(a * Math.sqrt(1 - (t * t) / 49))
        rect(
          -b,
          z + t,
          2 * b + 1,
          1,
          t === -6 ? bright : t < -1 ? metal : t === -1 ? light : t === 0 ? bright : t < 4 ? side : ink,
        )
        if (t === 2) for (let j = -b; j < b; j += 4) rect(j, z + t, 2, 1, light)
      }
      glow(0, z, a, light + '36')
    }
    tower(-18, 26, 37, 98)
    tower(-8, 32, 19, 94)
    rect(-95, 54, 176, 9, ink)
    rect(-95, 54, 176, 1, light)
    for (let j = -90; j < 82; j += 9) {
      rect(j, 56, 5, 1, metal)
      rect(j, 58, 1, 5, light)
    }
    c.restore()
  }
  if (snow) return square()
  station(w * 0.138, h * 0.74, 1, '#52f7e6', '#243e68', '#baffff')
  station(w * 0.862, h * 0.74, -1, '#ff82b3', '#613263', '#ffd6c4')
  for (let i = 0; i < 50; i++) {
    let x = rng() * w,
      y = h - rng() * h * 0.06
    rect(x, y, 8 + rng() * 23, h - y, '#090e26')
    rect(x, y, 4, 1, i % 2 ? '#40518b' : '#685185')
  }
  function square() {
    const floor = Math.floor(.83*h)
    rect(0,floor,w,h-floor,'#263c65')
    function dome(x,y,r,paint) {
      rect(x-r,y,2*r,floor-y,'#23254a')
      for(let i=-r+2; i<r; i+=5) {
        rect(x+i,y+4,2,7,'#ffcb88')
        rect(x+i,y+14,2,floor-y-14,'#563856')
      }
      rect(x-r-2,y-2,2*r+4,3,'#c1e9ff')
      for(let j=0;j<2*r;j++){
        const t=j/(2*r), b=Math.round(r*Math.sin(Math.PI*(.22+.78*t))*(1.17-.48*t))
        rect(x-b,y-j-3,2*b,1,paint)
        rect(x-b,y-j-3,b*.5,1,'#fff2ce77')
        rect(x+b*.45,y-j-3,b*.55,1,'#191e5377')
      }
      rect(x-1,y-2*r-10,2,9,'#ffe7aa')
      glow(x,y-2*r-10,7,'#ffca73')
    }
    for(const side of [-1,1]) {
      const x=w*(side===1?.94:.06), r=Math.min(18,w*.035)
      dome(x-1.85*r,floor-2.45*r,r*.75,'#28a494')
      dome(x+1.85*r,floor-2.6*r,r*.76,'#cc4b64')
      dome(x,floor-3.5*r,r,'#ef964c')
    }
    for(let i=0;i<450;i++) rect(rng()*w,rng()*h,1,1,'#e0faff99')
    for(let i=0;i<130;i++) rect(rng()*w,floor+rng()*(h-floor),rng()*16,1,'#8fd5fb55')
  }
}
