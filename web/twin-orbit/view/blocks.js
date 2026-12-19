const colors = ['', '#66e4fa', '#fba664', '#ffe270', '#8c9bfa', '#ff81ae', '#50deb7', '#8c96ba', '#f65b65']
export const skins = {
  arcade: { colors, grid: '#121b37', border: '#090f27' },
  ice: {
    colors: ['', '#53e7ff', '#ffae66', '#ffdf66', '#a79cfc', '#ff7eb7', '#40e6b0', '#92abbc', '#ff6a72'],
    grid: '#0e303c',
    border: '#061d2c',
  },
  neon: {
    colors: ['', '#51e7ff', '#ff905a', '#ffe345', '#b989ff', '#ff5e9a', '#68ffb3', '#a2a3bd', '#ff4b56'],
    grid: '#2c172b',
    border: '#190e21',
  },
}
export function paintBlock(c, x, y, n, k, skin) {
  const colors = skin.colors
  if (skin === skins.ice) {
    c.fillStyle = colors[k]
    c.fillRect(x + 1, y + 1, n - 2, n - 2)
    c.beginPath()
    c.moveTo(x + 1, y + 1)
    c.lineTo(x + n - 1, y + 1)
    c.lineTo(x + 1, y + n - 1)
    c.fillStyle = '#ffffff57'
    c.fill()
    c.fillStyle = '#10194d55'
    c.fillRect(x + 3, y + n - 5, n - 5, 4)
    c.fillRect(x + n - 5, y + 3, 4, n - 6)
    c.save()
    c.translate(x + n / 2, y + n / 2)
    c.rotate(Math.PI / 4)
    c.fillStyle = colors[k]
    c.fillRect(-n / 4, -n / 4, n / 2, n / 2)
    c.strokeStyle = '#ffffffaa'
    c.lineWidth = 1
    c.strokeRect(-n / 4, -n / 4, n / 2, n / 2)
    c.restore()
    return
  }
  if (skin === skins.neon) {
    c.fillStyle = colors[k]
    c.fillRect(x + 1, y + 1, n - 2, n - 2)
    c.fillStyle = '#110922b0'
    c.fillRect(x + 4, y + 4, n - 8, n - 8)
    c.fillStyle = colors[k]
    c.fillRect(x + n * 0.34, y + n * 0.34, n * 0.32, n * 0.32)
    c.fillStyle = '#ffffff99'
    c.fillRect(x + 2, y + 2, n - 4, 1)
    return
  }
  c.fillStyle = colors[k]
  c.fillRect(x + 1, y + 1, n - 2, n - 2)
  c.fillStyle = '#ffffff7a'
  c.fillRect(x + 2, y + 2, n - 4, n * 0.11)
  c.fillRect(x + 2, y + 3, n * 0.08, n - 6)
  c.fillStyle = '#07072860'
  c.fillRect(x + 2, y + n - 5, n - 4, 4)
  c.fillRect(x + n - 5, y + 3, 4, n - 8)
  c.fillStyle = '#1115391c'
  c.fillRect(x + n * 0.22, y + n * 0.22, n * 0.56, n * 0.56)
}
