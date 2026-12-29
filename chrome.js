// Only selects chrome colors. Transport permissions stay with the host.
export function tier(caps) {
  if (!caps || caps.plain || caps.encoding === 'cp437') return 0
  if (caps.color === 256) return 1
  if (caps.color !== 'truecolor') return 0
  return caps.encoding === 'utf8' && !caps.cells && !caps.graphicsDisabled &&
    (caps.graphicsMode === 'kitty' || caps.graphicsMode === 'sixel') ? 3 : 2
}

// Preserve the application's cell layout, attributes and live content.
const palettes = [
  [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],
  [233,52,22,23,24,53,30,252,245,210,120,213,111,218,213,231],
  [0x10c1421,0x175293a,0x114593e,0x1195361,0x1213656,0x161355f,0x1237277,
   0x1c3d2e4,0x18a9cb5,0x1ff837c,0x18de6a2,0x1ed88dc,0x18bbaff,0x1fa9bd6,0x1ed88dc,0x1f5faff]
]
palettes.push(palettes[2].map(c => c === 0x1ed88dc ? 0x1ffb4ed : c))

export function styleBars(ui, rows) {
  const {screen:s, capabilities:c} = ui
  if (!s.fg || !s.bg || c?.plain) return
  const mode = tier(c)
  const palette = palettes[mode]
  for (const y of rows) {
    if (y < 0 || y >= s.rows) continue
    for (let i=y*s.cols; i<(y+1)*s.cols; i++) {
      const fg=s.fg[i], bg=s.bg[i]
      if (!mode && bg >= 8 && bg < 16) {
        s.bg[i]=bg-8
        s.fg[i]=s.bg[i] === 7 || s.bg[i] === 3 ? 0 : 15
      } else {
        s.fg[i]=palette[fg] ?? fg
        s.bg[i]=palette[bg] ?? bg
        if (fg !== bg && s.fg[i] === s.bg[i]) s.fg[i]=palette[0]
      }
    }
  }
}
