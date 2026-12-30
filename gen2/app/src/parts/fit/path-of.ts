/** An outline is an SVG path in a box of 100; before that was settled it was only its corners. */
export const pathOf = (shape: string) => /^M/i.test(shape) ? shape : `M${shape.trim().split(/\s+/).join('L')}`;
