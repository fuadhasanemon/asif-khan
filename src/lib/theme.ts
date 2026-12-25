/**
 * Day and night.
 *
 * The choice is `data-theme` on <html>, set before first paint by the boot
 * script: what the visitor picked last time, otherwise what their device asks
 * for. globals.css holds the two palettes. With JavaScript off the site is in
 * its day palette.
 */
export type Theme = "day" | "night"

export const THEME_KEY = "theme"
export const THEME_EVENT = "themechange"
/** Browser chrome colour, equal to the header's background in each theme. */
export const THEME_CHROME: Record<Theme, string> = { day: "#f3f4f0", night: "#06231a" }

export const themeBootScript = `(function(){var t;try{t=localStorage.getItem('${THEME_KEY}')}catch(e){}if(t!=='day'&&t!=='night')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'night':'day';document.documentElement.setAttribute('data-theme',t)})()`
