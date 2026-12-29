import type { NodeIdentifier } from '../node/NodeIdentifier.ts';
import FrozenSet from '../structure/FrozenSet.ts';
import callListener from './callListener.ts';

type ObservationCallback = (affectedNodeIds: ReadonlySet<NodeIdentifier>) => void;

type Observation = {
  active: boolean;
  readonly callback: ObservationCallback;
  /** Order of registration, observations are called in this order. */
  readonly sequence: number;
};

type Call = readonly [Observation, ReadonlySet<NodeIdentifier>];

const EMPTY_OBSERVATIONS: ReadonlySet<Observation> = Object.freeze(new Set<Observation>());

function bySequence([x]: Call, [y]: Call): number {
  return x.sequence - y.sequence;
}

/**
 * Indexes observations by the identifiers they are interested in.
 *
 * The graph could have 100,000 nodes and many observations, each interested in a few nodes. Notifying is
 * O(min(number of affected IDs, number of observed IDs)) map lookups, regardless of the number of observations. Changes
 * to nodes which no one is interested in do not call any observations.
 */
class ObservationIndex {
  #nextSequence: number = 0;
  /** Observations without identifier list, they are interested in all changes. */
  readonly #observationsForAll: Set<Observation> = new Set();
  /** Key is the identifier being observed, value is observations interested in it. */
  readonly #observationsById: Map<NodeIdentifier, Set<Observation>> = new Map();

  /**
   * Adds an observation. If `identifierList` is `undefined`, the observation is interested in all changes. The
   * `identifierList` is copied into the index.
   *
   * @returns A function to remove the observation.
   */
  add(identifierList: Iterable<NodeIdentifier> | undefined, callback: ObservationCallback): () => void {
    const observation: Observation = { active: true, callback, sequence: this.#nextSequence++ };
    const ids = identifierList && Object.freeze(Array.from(new Set(identifierList)));

    if (ids) {
      for (const id of ids) {
        let observations = this.#observationsById.get(id);

        observations || this.#observationsById.set(id, (observations = new Set()));
        observations.add(observation);
      }
    } else {
      this.#observationsForAll.add(observation);
    }

    return () => {
      if (!observation.active) {
        return;
      }

      observation.active = false;

      if (ids) {
        for (const id of ids) {
          const observations = this.#observationsById.get(id);

          observations?.delete(observation);
          observations?.size || this.#observationsById.delete(id);
        }
      } else {
        this.#observationsForAll.delete(observation);
      }
    };
  }

  /**
   * Calls observations interested in any of the affected IDs, in order of registration, with affected IDs they are
   * interested in.
   *
   * Like `MutationObserver`, observations added or removed while notifying are not called.
   */
  notify(affectedNodeIds: ReadonlySet<NodeIdentifier>): void {
    const observationsById = this.#observationsById;

    if (!observationsById.size && !this.#observationsForAll.size) {
      return;
    }

    // Key is the observation, value is affected IDs it is interested in.
    const matches = new Map<Observation, NodeIdentifier[]>();

    const match = (id: NodeIdentifier): void => {
      for (const observation of observationsById.get(id) ?? EMPTY_OBSERVATIONS) {
        const ids = matches.get(observation);

        ids ? ids.push(id) : matches.set(observation, [id]);
      }
    };

    // Iterates the smaller side, e.g. a transaction affecting all 100,000 nodes with a few observed IDs.
    if (affectedNodeIds.size <= observationsById.size) {
      for (const id of affectedNodeIds) {
        match(id);
      }
    } else {
      for (const id of observationsById.keys()) {
        affectedNodeIds.has(id) && match(id);
      }
    }

    // Collects calls before calling, so observations added while notifying are not called.
    const calls: Call[] = [
      ...Array.from(this.#observationsForAll, observation => [observation, affectedNodeIds] as const),
      ...Array.from(matches, ([observation, ids]) => [observation, new FrozenSet(ids)] as const)
    ];

    calls.length > 1 && calls.sort(bySequence);

    for (const [{ active, callback }, ids] of calls) {
      active && callListener(callback, ids);
    }
  }
}

export default ObservationIndex;
export type { ObservationCallback };
