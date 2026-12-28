// Game constants.
// Phase 0B: larger circuit (≈4× the v1 lap length) with scaled samples,
// checkpoints and tolerances. Handling constants are unchanged from v1.

export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 16;
export const TRACK_SAMPLES = 1200;     // centerline samples for mesh + lookup (~1.9 u spacing)
export const NUM_CHECKPOINTS = 16;     // must be passed in order for a valid lap
export const CP_WINDOW = 28;           // sample-index tolerance (~53 u) for checkpoint hits

export const MAX_SPEED = 55;           // units/sec
export const MAX_REVERSE = 12;
export const ACCELERATION = 30;
export const BRAKE_FORCE = 50;
export const DRAG = 0.7;               // proportional drag (per second)
export const ROLLING_RESIST = 3.0;     // constant rolling resistance
export const TURN_RATE = 3.4;          // rad/sec at full speed before damping
export const OFFTRACK_MAX_FACTOR = 0.4;
export const WALL_MARGIN = 8;          // how far past the road edge the car may go
export const STEER_ATTACK = 4.5;       // ease-in rate for steering input
export const STEER_RELEASE = 7.0;      // ease-out rate for steering input
