import { CheckIcon } from './Icons';

// Bag → Delivery and payment → Confirmation
export default function CheckoutSteps({ current }) {
  const steps = ['Bag', 'Delivery and payment', 'Confirmation'];
  return (
    <ol className="steps" aria-label="Checkout progress">
      {steps.map((s, i) => (
        <li key={s} className={i < current ? 'is-done' : i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
          <span className="step-dot">{i < current ? <CheckIcon width={12} height={12} /> : i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}
