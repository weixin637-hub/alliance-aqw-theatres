/** The site's name lives here only, so it can be changed in one place (see PRD, Risks). */
export const SITE_NAME = 'Alliance AQW Theatres';
/** Words on the neon signs inside the world. */
export const SIGN_NAME = 'Alliance';
export const SIGN_TAGLINE = 'DRIVE-IN THEATRE';

/** World layout in metres. +Y is up, and the screen faces +Z. */
export const SCREEN = { width: 26, height: 14.625, x: 0, y: 14.4, z: -40, curve: 1.5 } as const;
/** The two buildings stand side by side on the right of the lot, gas station on the left. */
export const SNACK_BAR = { x: 34, z: 17, turn: -1.7 } as const;
export const GAS_STATION = { x: 36, z: -12.5, turn: -1.35 } as const;
export const BOOTH = { x: -7, z: 21, lensY: 4.3 } as const;
/** Direction of the last daylight. */
export const SUNSET = [0.62, 0.02, -0.78] as const;
/** How far from the middle of the lot a visitor may walk. */
export const WALK_RADIUS = 56;
export const EYE_HEIGHT = 1.7;
