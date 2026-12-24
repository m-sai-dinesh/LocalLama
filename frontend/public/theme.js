// Sets the theme before first paint, so dark mode never flashes white. It is a file
// of its own because the server doesn't allow scripts inside the page.
;(() => {
  let theme
  try {
    theme = localStorage.getItem('localbot-theme')
  } catch {
    // Storage is blocked, so the system decides.
  }
  theme ||= matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = theme
})()
