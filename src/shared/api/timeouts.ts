/**
 * Render Free web services can take about a minute to wake after inactivity.
 * Keep the first request alive long enough for that cold start to complete.
 */
export const API_REQUEST_TIMEOUT_MS = 90_000;
