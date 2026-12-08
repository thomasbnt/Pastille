/// <reference types="astro/client" />

// The focusgroup attributes are not yet part of Astro's HTML types.
declare namespace astroHTML.JSX {
  interface HTMLAttributes {
    focusgroup?: string;
    focusgroupstart?: boolean;
  }
}

interface Window {
  /** Defined by public/theme.js. */
  applyTheme(theme: { mode?: string; accent?: string }): void;
}
