import type { ToolGuide } from "../data/toolGuides";
import { AppIcon } from "./AppIcon";

/* Server component with no client JavaScript: the FAQ accordion uses native
   details/summary, so it works before hydration and in a static export. */
export function ToolGuideSection({ guide, toolTitle }: { guide: ToolGuide; toolTitle: string }) {
  return (
    <section className="tool-guide" aria-labelledby="tool-guide-title">
      <div className="tool-guide-intro">
        <h2 id="tool-guide-title">About the {toolTitle}</h2>
        <p>{guide.intro}</p>
      </div>

      <div className="tool-guide-columns">
        <div className="tool-guide-steps">
          <h3>How to use it</h3>
          <ol>
            {guide.steps.map((step, index) => (
              <li key={step.title}>
                <span className="tool-guide-step-number">{index + 1}</span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="tool-guide-lists">
          <div className="tool-guide-card">
            <h3><AppIcon name="check" size={17} /> When to use it</h3>
            <ul>
              {guide.useCases.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
          <div className="tool-guide-card limits">
            <h3><AppIcon name="warning" size={17} /> Good to know</h3>
            <ul>
              {guide.limits.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </div>
      </div>

      <div className="tool-guide-faq">
        <h3>Common questions</h3>
        {guide.faqs.map((faq, index) => (
          <details key={faq.question} open={index === 0}>
            <summary>{faq.question}<AppIcon name="add" size={18} /></summary>
            <p>{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
