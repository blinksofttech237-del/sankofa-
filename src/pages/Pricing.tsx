import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CreditCard,
  Crown,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { BillingResponse, Plan, PlanId } from '../lib/types';
import { formatCardNumber, formatDate, formatExpiry, formatMoney, planLabel } from '../lib/utils';

const planCurrency = (plan?: Plan) => plan?.currency ?? 'USD';

interface CheckoutState {
  plan: 'gold' | 'platinum';
  months: number;
}

export function PricingPage({ embedded = false }: { embedded?: boolean }) {
  return embedded ? <PricingContent embedded /> : (
    <PublicLayout>
      <PricingContent />
    </PublicLayout>
  );
}

function PricingContent({ embedded = false }: { embedded?: boolean }) {
  const { me, applyMe } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [billing, setBilling] = useState<BillingResponse | null>(null);
  const [publicPlans, setPublicPlans] = useState<Record<PlanId, Plan> | null>(null);
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    if (me) {
      api
        .billing()
        .then(setBilling)
        .catch(() => undefined)
        .finally(() => setLoading(false));
    } else {
      api
        .config()
        .then((config) => setPublicPlans(config.plans))
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }
  };

  useEffect(load, [me?.user.id, me?.user.plan, me?.user.planExpires]);

  const plans = billing?.plans ?? publicPlans;
  const currentPlan = me?.user.plan ?? 'free';
  const currentExpiry = me?.user.planExpires ?? null;

  const gold = plans?.gold;
  const platinum = plans?.platinum;
  const standard = plans?.free;

  const perks = useMemo(
    () => [
      { icon: ShieldCheck, label: 'Paiement simulé', text: 'Aucune coordonnée bancaire réelle n’est demandée ni conservée.' },
      { icon: LockKeyhole, label: 'Sans engagement', text: 'Vous gardez la main : renouvellement désactivable à tout moment.' },
      { icon: Sparkles, label: 'Accès immédiat', text: 'Les fonctionnalités premium s’activent dès la validation.' },
    ],
    [],
  );

  const handleSelect = (plan: 'gold' | 'platinum') => {
    if (!me) {
      push('info', 'Créez votre compte gratuit pour choisir un abonnement.');
      navigate('/inscription');
      return;
    }
    setCheckout({ plan, months: 1 });
  };

  return (
    <div className={embedded ? 'pricing-page embedded' : 'pricing-page'}>
      {!embedded && (
        <section className="pricing-hero">
          <div className="container">
            <span className="eyebrow"><Crown size={14} /> Abonnements Sankofa</span>
            <h1>Plus d’attention, plus de rencontres, <em>sans compromis.</em></h1>
            <p>
              Commencez gratuitement. Quand vous serez prêt à aller plus loin, Gold et Platinum ouvrent les portes
              des likes reçus, de la messagerie illimitée et de la discrétion totale. Débit automatique mensuel, sans
              engagement.
            </p>
          </div>
        </section>
      )}

      <section className={embedded ? 'pricing-section embedded' : 'section pricing-section'}>
        <div className="container">
          {embedded && (
            <div className="page-head pricing-embedded-head">
              <div>
                <span className="eyebrow"><Crown size={14} /> Abonnement</span>
                <h1>Choisissez votre formule</h1>
                <p>Vous êtes actuellement en <strong>{planLabel(currentPlan)}</strong>. Changez ou prolongez à tout moment.</p>
              </div>
            </div>
          )}

          {loading && <div className="pricing-loading">Chargement des offres…</div>}

          {plans && (
            <div className="plan-grid">
              <article className="plan-card">
                <header>
                  <span className="plan-icon standard"><Star size={18} /></span>
                  <h3>{standard?.name || 'Standard'}</h3>
                  <p>{standard?.tagline}</p>
                </header>
                <div className="plan-price">
                  <strong>Gratuit</strong>
                  <span>pour toujours</span>
                </div>
                <ul className="plan-features">
                  {(standard?.features || []).map((feature) => (
                    <li key={feature}><Check size={15} /> {feature}</li>
                  ))}
                </ul>
                {currentPlan === 'free' ? (
                  <span className="plan-current"><Check size={14} /> Votre formule actuelle</span>
                ) : (
                  <span className="plan-included">Inclus dans votre abonnement</span>
                )}
              </article>

              {gold && (
                <article className="plan-card featured">
                  <span className="plan-ribbon">Le plus choisi</span>
                  <header>
                    <span className="plan-icon gold"><Star size={18} /></span>
                    <h3>{gold.name}</h3>
                    <p>{gold.tagline}</p>
                  </header>
                  <div className="plan-price">
                    <strong>{formatMoney(gold.prices?.[1]?.perMonth ?? 0, planCurrency(gold))}</strong>
                    <span>par mois · débit automatique mensuel</span>
                  </div>
                  <ul className="plan-features">
                    {gold.features.map((feature) => (
                      <li key={feature}><Check size={15} /> {feature}</li>
                    ))}
                  </ul>
                  <button type="button" className="btn btn-gold btn-block" onClick={() => handleSelect('gold')}>
                    {currentPlan === 'gold' ? 'Prolonger Gold' : currentPlan === 'platinum' ? 'Revenir à Gold' : 'Choisir Gold'}
                    <ArrowRight size={16} />
                  </button>
                  {currentPlan === 'gold' && currentExpiry && (
                    <span className="plan-until">Actif jusqu’au {formatDate(currentExpiry)}</span>
                  )}
                </article>
              )}

              {platinum && (
                <article className="plan-card">
                  <header>
                    <span className="plan-icon platinum"><Crown size={18} /></span>
                    <h3>{platinum.name}</h3>
                    <p>{platinum.tagline}</p>
                  </header>
                  <div className="plan-price">
                    <strong>{formatMoney(platinum.prices?.[1]?.perMonth ?? 0, planCurrency(platinum))}</strong>
                    <span>par mois · débit automatique mensuel</span>
                  </div>
                  <ul className="plan-features">
                    {platinum.features.map((feature) => (
                      <li key={feature}><Check size={15} /> {feature}</li>
                    ))}
                  </ul>
                  <button type="button" className="btn btn-dark btn-block" onClick={() => handleSelect('platinum')}>
                    {currentPlan === 'platinum' ? 'Prolonger Platinum' : 'Choisir Platinum'}
                    <ArrowRight size={16} />
                  </button>
                  {currentPlan === 'platinum' && currentExpiry && (
                    <span className="plan-until">Actif jusqu’au {formatDate(currentExpiry)}</span>
                  )}
                </article>
              )}
            </div>
          )}

          <div className="pricing-perks">
            {perks.map((perk) => {
              const Icon = perk.icon;
              return (
                <div key={perk.label} className="pricing-perk">
                  <Icon size={18} />
                  <div>
                    <strong>{perk.label}</strong>
                    <span>{perk.text}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {!me && (
            <div className="pricing-guest">
              <div>
                <h3>Pas encore membre ?</h3>
                <p>Créez un profil gratuit, explorez la communauté et décidez ensuite.</p>
              </div>
              <Link to="/inscription" className="btn btn-primary">
                Créer mon profil <ArrowRight size={16} />
              </Link>
            </div>
          )}

          {me && billing && (
            <div className="billing-history">
              <div className="billing-history-head">
                <div>
                  <h3>Historique de facturation</h3>
                  <p>Paiements simulés associés à votre compte.</p>
                </div>
                <span className="billing-current">
                  Formule : <strong>{planLabel(currentPlan)}</strong>
                  {currentExpiry && <> · jusqu’au {formatDate(currentExpiry)}</>}
                </span>
              </div>
              {billing.history.length === 0 ? (
                <p className="billing-empty">Aucun paiement pour le moment. Votre profil est en formule gratuite.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Date</th><th>Formule</th><th>Durée</th><th>Montant</th><th>Statut</th></tr>
                    </thead>
                    <tbody>
                      {billing.history.map((record) => (
                        <tr key={record.id}>
                          <td>{formatDate(record.createdAt)}</td>
                          <td>{planLabel(record.plan)}</td>
                          <td>{record.months} mois</td>
                          <td>{formatMoney(record.amount, record.currency)}</td>
                          <td><span className="status-paid">{record.status === 'paid' ? 'Payé' : record.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <p className="pricing-note">
            <ShieldCheck size={15} /> Démonstration : les prix et paiements sont fictifs. Aucun prélèvement réel n’est
            effectué et aucune donnée bancaire n’est envoyée au serveur.
          </p>
        </div>
      </section>

      {checkout && (
        <CheckoutModal
          plan={checkout.plan}
          months={checkout.months}
          price={plans?.[checkout.plan]?.prices?.[checkout.months]?.total ?? 0}
          currency={planCurrency(plans?.[checkout.plan])}
          onClose={() => setCheckout(null)}
          onSuccess={(response) => {
            applyMe(response);
            setCheckout(null);
            push('success', `Abonnement ${planLabel(checkout.plan)} activé. Profitez de toutes les fonctionnalités !`);
            load();
          }}
        />
      )}
    </div>
  );
}

interface CheckoutModalProps {
  plan: 'gold' | 'platinum';
  months: number;
  price: number;
  currency: string;
  onClose: () => void;
  onSuccess: (response: Awaited<ReturnType<typeof api.checkout>>) => void;
}

function CheckoutModal({ plan, months, price, currency, onClose, onSuccess }: CheckoutModalProps) {
  const [card, setCard] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const digits = card.replace(/\D/g, '');
    if (digits.length !== 16) return setError('Le numéro de carte doit contenir 16 chiffres.');
    if (!/^\d{2}\/\d{2}$/.test(expiry)) return setError('Date d’expiration invalide (MM/AA).');
    const month = Number(expiry.slice(0, 2));
    if (month < 1 || month > 12) return setError('Mois d’expiration invalide.');
    if (!/^\d{3,4}$/.test(cvc)) return setError('Le cryptogramme doit contenir 3 ou 4 chiffres.');
    if (name.trim().length < 2) return setError('Indiquez le nom inscrit sur la carte.');
    setError('');
    setPending(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 850));
      const response = await api.checkout(plan, months);
      onSuccess(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Paiement simulé impossible. Réessayez.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open onClose={pending ? () => undefined : onClose} size="sm" className="checkout-modal">
      <div className="checkout-head">
        <span className={`plan-icon ${plan}`}>{plan === 'gold' ? <Star size={18} /> : <Crown size={18} />}</span>
        <div>
          <h2>Abonnement {planLabel(plan)}</h2>
          <p>{months} mois · débit automatique mensuel, sans engagement</p>
        </div>
        <button type="button" className="checkout-close" onClick={onClose} aria-label="Fermer" disabled={pending}>
          <X size={18} />
        </button>
      </div>

      <div className="checkout-summary">
        <span>Total à régler</span>
        <strong>{formatMoney(price, currency)}</strong>
      </div>

      <div className="checkout-demo-note">
        <ShieldCheck size={16} />
        <span>
          Paiement simulé. N’utilisez pas de vraies coordonnées bancaires — rien n’est transmis à un prestataire de
          paiement.
        </span>
      </div>

      {error && <div className="form-alert" role="alert">{error}</div>}

      <form onSubmit={submit} className="form-stack" noValidate>
        <label className="field">
          <span>Numéro de carte</span>
          <span className="field-input">
            <CreditCard size={16} />
            <input
              inputMode="numeric"
              value={card}
              onChange={(event) => setCard(formatCardNumber(event.target.value))}
              placeholder="4242 4242 4242 4242"
              autoComplete="off"
            />
          </span>
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Expiration</span>
            <input
              inputMode="numeric"
              value={expiry}
              onChange={(event) => setExpiry(formatExpiry(event.target.value))}
              placeholder="MM/AA"
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span>Cryptogramme</span>
            <input
              inputMode="numeric"
              value={cvc}
              onChange={(event) => setCvc(event.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="123"
              autoComplete="off"
            />
          </label>
        </div>
        <label className="field">
          <span>Nom sur la carte</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="KOFI MENSAH" autoComplete="off" />
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
          {pending ? 'Validation du paiement simulé…' : `Payer ${formatMoney(price, currency)}`}
          {!pending && <LockKeyhole size={16} />}
        </button>
      </form>
    </Modal>
  );
}
