// Soil-water geometry, in its own module so both the water balance (ecology.js)
// and the plants that draw on it (plants.js) can read the same numbers without
// importing each other.
export const AWC = 90;          // plant-available water per metre of soil, mm
export const ROOT_ZONE = 0.6;   // effective rooting depth for the main store, m
export const TOP_CAP = 18;      // topsoil store: what a germinating seed feels, mm
export const SUB_CAP = 420;     // subsoil store below the rooting zone, mm
