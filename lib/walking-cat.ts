// SoyEva's 16-frame "walking cat", https://codepen.io/SoyEva/pen/LRjWze
export const walkingCatSprite = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/walking-cat.svg`;

// Crop the head from the first frame of the same original sprite for the curtain.
export const walkingCatHead = { x: 372, y: 110, width: 90, height: 96 };
