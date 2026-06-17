/// <reference types="vite/client" />

// Asset imports with ?asset suffix
declare module '*?asset' {
  const src: string
  export default src
}

declare module '@fontsource/*'
