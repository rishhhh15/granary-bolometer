function validateObjectiveDetails(objective, type) {
  if (!objective || typeof objective.id !== 'string' || !objective.id
    || typeof objective.title !== 'string' || !objective.title
    || typeof objective.description !== 'string' || !objective.description) {
    throw new TypeError(`A ${type} objective requires an id, title, and description.`);
  }
}

function validateBalancingObjective(objective, chuteDefinitions) {
  validateObjectiveDetails(objective, 'balancing');
  if (!Array.isArray(objective.targetChuteIds) || !objective.targetChuteIds.length
    || new Set(objective.targetChuteIds).size !== objective.targetChuteIds.length) {
    throw new RangeError(`Balancing objective ${objective.id} requires unique target chute ids.`);
  }
  if (!chuteDefinitions.length) {
    throw new TypeError(`Balancing objective ${objective.id} requires configured output chutes.`);
  }

  const chuteIds = new Set(chuteDefinitions.map((chute) => chute.id));
  for (const chuteId of objective.targetChuteIds) {
    if (!chuteIds.has(chuteId)) {
      throw new RangeError(`Balancing objective ${objective.id} references unknown chute ${chuteId}.`);
    }
  }

  return Object.freeze({
    id: objective.id,
    type: 'balancing',
    title: objective.title,
    description: objective.description,
    targetChuteIds: Object.freeze([...objective.targetChuteIds]),
  });
}

const FLOW_MATCH_TOLERANCE = 1e-9;

/** Evaluates configured level objectives without depending on the DOM or renderer. */
export class LevelObjectiveEvaluator {
  #mappingObjective;
  #balancingObjective;
  #chuteDefinitions;
  #completionLabel;

  constructor(level) {
    if (!level || typeof level !== 'object') {
      throw new TypeError('Level configuration is required for objective evaluation.');
    }

    this.#mappingObjective = level.mappingObjective ?? null;
    if (this.#mappingObjective) validateObjectiveDetails(this.#mappingObjective, 'mapping');

    this.#chuteDefinitions = Array.isArray(level.chuteAllocation?.chutes)
      ? level.chuteAllocation.chutes
      : [];
    this.#balancingObjective = level.balancingObjective
      ? validateBalancingObjective(level.balancingObjective, this.#chuteDefinitions)
      : null;
    this.#completionLabel = level.completionLabel
      ?? this.#mappingObjective?.completionLabel
      ?? 'Level objectives complete';
  }

  evaluate({ mapping = null, chutes = [] } = {}) {
    const objectives = [];

    if (this.#mappingObjective) {
      objectives.push({
        id: this.#mappingObjective.id,
        type: 'mapping',
        title: this.#mappingObjective.title,
        description: this.#mappingObjective.description,
        configured: true,
        complete: mapping?.complete === true,
        progress: Number.isFinite(mapping?.progress)
          ? Math.max(0, Math.min(1, mapping.progress))
          : 0,
      });
    }

    if (this.#balancingObjective) {
      const currentChutes = new Map(
        Array.isArray(chutes) ? chutes.map((chute) => [chute.id, chute]) : [],
      );
      const targetResults = this.#balancingObjective.targetChuteIds.map((chuteId) => {
        const definition = this.#chuteDefinitions.find((chute) => chute.id === chuteId);
        const current = currentChutes.get(chuteId);
        const target = definition?.targetFlowTonnesPerMinute;
        const configured = Number.isFinite(target) && target >= 0;
        const matched = configured
          && Number.isFinite(current?.currentFlowTonnesPerMinute)
          && Math.abs(current.currentFlowTonnesPerMinute - target) <= FLOW_MATCH_TOLERANCE;
        return { chuteId, configured, matched };
      });
      const matchedCount = targetResults.filter((result) => result.matched).length;
      const configured = targetResults.every((result) => result.configured);

      objectives.push({
        id: this.#balancingObjective.id,
        type: 'balancing',
        title: this.#balancingObjective.title,
        description: this.#balancingObjective.description,
        configured,
        complete: configured && matchedCount === targetResults.length,
        progress: matchedCount / targetResults.length,
        matchedCount,
        requiredCount: targetResults.length,
        unconfiguredChuteIds: targetResults
          .filter((result) => !result.configured)
          .map((result) => result.chuteId),
      });
    }

    return {
      objectives,
      complete: objectives.length > 0
        && objectives.every((objective) => objective.configured && objective.complete),
      completionLabel: this.#completionLabel,
    };
  }
}
