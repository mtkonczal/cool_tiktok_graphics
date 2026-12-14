// katex 0.16.11 ships no types; these are the options EquationsCard and
// nk/NKSpeedrun use (`trust` enables \htmlClass, which the NK markers need).
declare module "katex" {
  const katex: {
    renderToString(
      tex: string,
      options?: { throwOnError?: boolean; displayMode?: boolean; trust?: boolean; strict?: boolean }
    ): string;
  };
  export default katex;
}
