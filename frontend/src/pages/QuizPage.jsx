import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { products as productsApi } from '../api/client';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { Loading } from '../components/Common';
import { number, rs, notes } from '../utils/format';

const QUESTIONS = [
  {
    id: 'who',
    text: 'Who is it for?',
    options: [
      { id: 'him', label: 'For him' },
      { id: 'her', label: 'For her' },
      { id: 'any', label: 'Anyone, I like unisex scents' },
    ],
  },
  {
    id: 'when',
    text: 'When will it be worn most?',
    options: [
      { id: 'day', label: 'Every day, university or work' },
      { id: 'night', label: 'Evenings and dinners' },
      { id: 'event', label: 'Weddings and special occasions' },
    ],
  },
  {
    id: 'love',
    text: 'Which of these do you like most?',
    options: [
      { id: 'fresh', label: 'Fresh citrus and lavender', words: ['Citrus', 'Fresh', 'Lemon', 'Grapefruit', 'Bergamot', 'Lavender'] },
      { id: 'floral', label: 'Fruits and flowers', words: ['Fruity', 'Floral', 'Rose', 'Jasmine', 'Peony', 'Strawberry'] },
      { id: 'warm', label: 'Warm spice, amber and vanilla', words: ['Spicy', 'Amber', 'Vanilla', 'Sweet', 'Pepper', 'Leather'] },
      { id: 'oud', label: 'Deep oud and woods', words: ['Oud', 'Saffron', 'Sandalwood', 'Woody', 'Patchouli'] },
    ],
  },
];

// Scores each perfume against the answers using its gender, mood and notes from the database
function score(p, answers) {
  let s = 0;
  const why = [];
  if (answers.who === 'him') s += p.gender === 'Men' ? 3 : p.gender === 'Unisex' ? 1.5 : -5;
  if (answers.who === 'her') s += p.gender === 'Women' ? 3 : p.gender === 'Unisex' ? 1.5 : -5;
  if (answers.who === 'any') s += p.gender === 'Unisex' ? 3 : 0;
  if (answers.when === 'day' && ['Daytime', 'Everyday'].includes(p.mood)) { s += 2; why.push('light enough for every day'); }
  if (answers.when !== 'day' && p.mood === 'Evening') { s += 2; why.push('made for evenings'); }
  if (answers.when === 'event') s += p.longevity >= 5 ? 1.5 : 0;
  const love = QUESTIONS[2].options.find((o) => o.id === answers.love);
  const all = [p.profile, p.notesTop, p.notesHeart, p.notesBase].join(',').toLowerCase();
  const hits = love.words.filter((w) => all.includes(w.toLowerCase()));
  s += hits.length;
  if (hits.length) why.unshift(`has ${hits.slice(0, 3).join(', ').toLowerCase()}`);
  return { p, s, why };
}

export default function QuizPage() {
  const [products, setProducts] = useState(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const { add } = useCart();
  const toast = useToast();

  useEffect(() => {
    productsApi.all().then(setProducts).catch(() => setProducts([]));
  }, []);

  if (!products) return <Loading />;

  const done = step >= QUESTIONS.length;
  const ranked = done ? products.map((p) => score(p, answers)).sort((a, b) => b.s - a.s) : [];
  const q = QUESTIONS[step];

  const choose = (opt) => {
    setAnswers((a) => ({ ...a, [q.id]: opt.id }));
    setStep((s) => s + 1);
  };

  return (
    <section className="quiz">
      <div className="quiz-inner">
        {!done ? (
          <>
            <p className="quiz-step">Question {step + 1} of {QUESTIONS.length}</p>
            <h1 className="quiz-q" key={q.id}>{q.text}</h1>
            <div className="quiz-options">
              {q.options.map((o) => (
                <button key={o.id} className="quiz-option" onClick={() => choose(o)}>{o.label}</button>
              ))}
            </div>
            {step > 0 && <button className="link-btn" onClick={() => setStep((s) => s - 1)}>Back to the previous question</button>}
          </>
        ) : (
          <QuizResult ranked={ranked} onRestart={() => { setStep(0); setAnswers({}); }} add={add} toast={toast} />
        )}
      </div>
    </section>
  );
}

function QuizResult({ ranked, onRestart, add, toast }) {
  const [{ p, why }, second] = ranked;
  const v = p.variants[0];
  return (
    <div className="quiz-result" style={{ '--glow': p.accent }}>
      <img src={p.image} alt={`${p.name} bottle`} />
      <div>
        <p className="quiz-step">Your match is {number(p)}</p>
        <h1 className="quiz-match">{p.name}</h1>
        <p className="quiz-why">We picked it because it {why.length ? why.join(' and ') : 'fits what you told us'}.</p>
        <div className="stage-profile light">
          {notes(p.profile).map((n) => <span key={n}>{n}</span>)}
        </div>
        <p className="quiz-price">{rs(v.price)} <span>{v.ml} ml</span></p>
        <div className="stage-actions">
          <button className="btn btn-primary" onClick={() => add(p, v).catch((e) => toast(e.message, 'error'))}>Add {p.name} to bag</button>
          <Link to={`/perfume/${p.slug}`} className="btn btn-ghost">See full details</Link>
        </div>
        {second && (
          <p className="quiz-also">
            Also worth trying: <Link to={`/perfume/${second.p.slug}`}>{second.p.name}</Link>.{' '}
            <button className="link-btn" onClick={onRestart}>Take the quiz again</button>
          </p>
        )}
      </div>
    </div>
  );
}
