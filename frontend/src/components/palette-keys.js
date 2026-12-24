const isApple = /Mac|iPhone|iPad/.test(navigator.platform)

/** The shortcut that opens the command palette, as printed on the keyboard. */
export const PALETTE_KEYS = isApple ? '⌘K' : 'Ctrl K'
