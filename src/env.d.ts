/// <reference types="astro/client" />

// The focusgroup attributes are not yet part of Astro's HTML types.
declare namespace astroHTML.JSX {
  interface HTMLAttributes {
    focusgroup?: string;
    focusgroupstart?: boolean;
  }
}
