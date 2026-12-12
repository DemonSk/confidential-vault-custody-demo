import { useState, type ReactNode } from "react";

export interface Step {
  id: string;
  title: string;
  done: boolean;
  /** Absent when the step cannot be used yet. */
  body?: ReactNode;
}

/** Opens the step the user is on. Any other available step can be opened too. */
export function Steps({ steps, currentId }: { steps: Step[]; currentId: string | undefined }) {
  // A manual choice applies until the current step changes.
  const [choice, setChoice] = useState<{ during: string | undefined; openId: string | null }>();
  const openId = choice && choice.during === currentId ? choice.openId : currentId;

  return (
    <ol className="steps">
      {steps.map((step, index) => {
        const isOpen = step.body !== undefined && step.id === openId;
        return (
          <li
            key={step.id}
            className={step.done ? "done" : step.id === currentId ? "current" : undefined}
          >
            <h2>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`step-${step.id}`}
                disabled={step.body === undefined}
                onClick={() =>
                  setChoice({ during: currentId, openId: isOpen ? null : step.id })
                }
              >
                <span className="marker" aria-hidden="true">
                  {step.done ? "✓" : index + 1}
                </span>
                {step.title}
                {step.done && <span className="visually-hidden"> (done)</span>}
              </button>
            </h2>
            {/* Kept mounted, so a transaction in progress keeps its state when the step closes. */}
            <div id={`step-${step.id}`} className="step-body" hidden={!isOpen}>
              {step.body}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
