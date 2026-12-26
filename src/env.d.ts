declare module 'virtual:character-manifest' {
  const manifest: Record<string, Partial<Record<'idle' | 'happy' | 'shocked' | 'thinking', string>>>;
  export default manifest;
}
