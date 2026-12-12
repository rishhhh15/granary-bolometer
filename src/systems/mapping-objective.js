export function validateMappingObjective(objective, heatSources) {
  if (!objective || typeof objective !== 'object') {
    throw new TypeError('Mapping objective configuration is required.');
  }
  if (typeof objective.id !== 'string' || !objective.id) {
    throw new TypeError('Mapping objective requires a non-empty id.');
  }
  if (typeof objective.title !== 'string' || !objective.title) {
    throw new TypeError(`Mapping objective ${objective.id} requires a title.`);
  }
  if (typeof objective.description !== 'string' || !objective.description) {
    throw new TypeError(`Mapping objective ${objective.id} requires a description.`);
  }
  if (!Array.isArray(heatSources)) {
    throw new TypeError('Heat sources are required to validate a mapping objective.');
  }

  const sourceIds = new Set(heatSources.map((source) => source.id));
  const type = objective.type ?? 'map-all';
  let targetSourceIds = [];

  if (type === 'map-all') {
    targetSourceIds = Array.isArray(objective.targetSourceIds)
      ? [...objective.targetSourceIds]
      : heatSources.map((source) => source.id);
  } else if (type === 'map-count') {
    targetSourceIds = Array.isArray(objective.targetSourceIds)
      ? [...objective.targetSourceIds]
      : heatSources.map((source) => source.id);
  } else {
    throw new RangeError(`Unknown mapping objective type: ${type}`);
  }

  if (!targetSourceIds.length || new Set(targetSourceIds).size !== targetSourceIds.length) {
    throw new RangeError(`Mapping objective ${objective.id} requires unique target source ids.`);
  }
  for (const sourceId of targetSourceIds) {
    if (!sourceIds.has(sourceId)) {
      throw new RangeError(`Mapping objective ${objective.id} references unknown heat source ${sourceId}.`);
    }
  }

  let requiredCount = targetSourceIds.length;
  if (type === 'map-count') {
    requiredCount = objective.requiredCount ?? targetSourceIds.length;
    if (!Number.isInteger(requiredCount) || requiredCount < 1
      || requiredCount > targetSourceIds.length) {
      throw new RangeError(`Mapping objective ${objective.id} has an invalid required count.`);
    }
  }

  return Object.freeze({
    id: objective.id,
    type,
    title: objective.title,
    description: objective.description,
    completionLabel: objective.completionLabel ?? 'Mapping objective complete',
    targetSourceIds: Object.freeze(targetSourceIds),
    requiredCount,
  });
}

export function evaluateMappingObjective(objective, detectedSourceIds) {
  if (!objective) return { detectedCount: 0, requiredCount: 0, progress: 0, complete: false };
  const detected = new Set(detectedSourceIds);
  const objectiveMatches = objective.targetSourceIds.filter((sourceId) => detected.has(sourceId));

  if (objective.type === 'map-all') {
    const requiredCount = objective.targetSourceIds.length;
    const count = objectiveMatches.length;
    return {
      detectedCount: count,
      requiredCount,
      progress: requiredCount ? count / requiredCount : 0,
      complete: count === requiredCount,
    };
  }

  const count = objectiveMatches.length;
  return {
    detectedCount: count,
    requiredCount: objective.requiredCount,
    progress: Math.min(1, count / objective.requiredCount),
    complete: count >= objective.requiredCount,
  };
}
