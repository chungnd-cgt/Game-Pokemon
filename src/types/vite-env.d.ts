// Module ảo do vite.config.js tạo lúc build (monSvgPack): hình Pokémon SVG gộp một file
declare module 'virtual:mon-svg-keys' {
  /** Tên mọi hình có SVG: 'mon-<loài>[-back|-side]' */
  const keys: string[];
  export default keys;
}

declare module 'virtual:mon-svgs' {
  /** { 'mon-<loài>[-back|-side]': chữ SVG } */
  const pack: Record<string, string>;
  export default pack;
}
