/// <reference types="vite/client" />

declare module 'virtual:course-previews' {
  const previews: Record<string, import('./maps/ThumbnailData').ThumbnailData>;
  export default previews;
}
