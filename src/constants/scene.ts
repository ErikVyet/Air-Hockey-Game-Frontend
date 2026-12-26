import {
    BLUE_STRIKER_START,
    PUCK_CENTER_START,
    PUCK_Y,
    RED_STRIKER_START,
    STRIKER_Y,
} from "../physics/constants";

export const RED_STRIKER_INITIAL_POSITION: [number, number, number] = [RED_STRIKER_START.x, STRIKER_Y, RED_STRIKER_START.z];
export const BLUE_STRIKER_INITIAL_POSITION: [number, number, number] = [BLUE_STRIKER_START.x, STRIKER_Y, BLUE_STRIKER_START.z];
export const PUCK_INITIAL_POSITION: [number, number, number] = [PUCK_CENTER_START.x, PUCK_Y, PUCK_CENTER_START.z];

export const CAMERA_TRANSITION_DURATION = 0.3;
export const HOSTING_CAMERA_POSITION: [number, number, number] = [0, 3, 0];
export const JOINING_CAMERA_POSITION: [number, number, number] = [-1, 1.5, 0];
export const DEFAULT_CAMERA_POSITION: [number, number, number] = [-2, 1.5, 1.5];
export const RED_STRIKER_CAMERA_POSITION: [number, number, number] = [0.15, 1.75, 1.5];
export const BLUE_STRIKER_CAMERA_POSITION: [number, number, number] = [0.15, 1.75, -1.5];
export const SPECTATOR_CAMERA_POSITION: [number, number, number] = [0, 2.8, 0];

export const RED_STRIKER_NAME = "red-striker";
export const BLUE_STRIKER_NAME = "blue-striker";
export const RED_GOAL = "red-goal";
export const BLUE_GOAL = "blue-goal";
