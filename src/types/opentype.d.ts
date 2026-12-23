// opentype.js 2.x não traz tipos; o motor só usa `parse` (o formato da fonte lida está em src/core/text3d.ts).
declare module "opentype.js" {
  export const parse: (data: ArrayBuffer) => unknown;
}
