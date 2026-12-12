export function getChuteFlowStatus(currentFlowTonnesPerMinute, transportBlocked) {
  if (currentFlowTonnesPerMinute > 0) return 'FLOWING';
  return transportBlocked ? 'BLOCKED' : 'IDLE';
}
