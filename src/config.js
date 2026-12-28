// Game constants — values are identical to the original single-file version (Phase 0A).
// Tuning changes belong in later phases, not in the refactor.

export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 14;
export const TRACK_SAMPLES = 400;      // centerline samples for mesh + lookup
export const NUM_CHECKPOINTS = 8;      // must be passed in order for a valid lap
export const CP_WINDOW = 14;           // sample-index tolerance for checkpoint hits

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
