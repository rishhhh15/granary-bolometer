/** Gives nearby clogged hoppers priority while preserving sensor-station interaction. */
export function getNearestOperatorInteraction(operatorPosition, { hoppers, bolometer }) {
  const hopper = hoppers.getNearestCloggedHopper(operatorPosition);
  if (hopper) return { type: 'hopper', target: hopper };

  const station = bolometer.getNearestStation(operatorPosition);
  return station ? { type: 'station', target: station } : null;
}
