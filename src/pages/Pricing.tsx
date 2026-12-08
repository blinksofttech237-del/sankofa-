import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Crown,
  Globe2,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { BillingResponse, PaymentOptions, Plan, PlanId } from '../lib/types';
import { formatDate, formatMoney, planLabel } from '../lib/utils';

const planCurrency = (plan?: Plan) => plan?.currency ?? 'USD';

const MOBILE_MONEY_COUNTRY_CODES: Record<string, string> = {
  'Bénin': 'BJ',
  'Burkina Faso': 'BF',
  "Côte d'Ivoire": 'CI',
  'Guinée-Bissau': 'GW',
  Mali: 'ML',
  Niger: 'NE',
  Sénégal: 'SN',
  Togo: 'TG',
  Cameroun: 'CM',
  'République centrafricaine': 'CF',
  'Congo-Brazzaville': 'CG',
  Gabon: 'GA',
  'Guinée équatoriale': 'GQ',
  Tchad: 'TD',
};

const BILLING_STATUS_LABELS: Record<string, string> = {
  paid: 'Payé',
  pending: 'En attente',
  rejected: 'Refusé',
  expired: 'Expiré',
};

function mobileMoneyDefault(countryName: string | undefined, payment: PaymentOptions) {
  const mapped = countryName ? MOBILE_MONEY_COUNTRY_CODES[countryName] : undefined;
  if (mapped && payment.countries.some((country) => country.code === mapped)) return mapped;
  return payment.countries[0]?.code ?? '';
}

function billingStatusClass(status: string) {
  if (status === 'paid') return 'status-paid';
  if (status === 'pending') return 'status-pending';
  return 'status-failed';
}

interface CheckoutState {
  plan: 'gold' | 'platinum';
}

export function PricingPage({ embedded = false }: { embedded?: boolean }) {
  return embedded ? <PricingContent embedded /> : (
    <PublicLayout>
      <PricingContent />
    </PublicLayout>
  );
}

function PricingContent({ embedded = false }: { embedded?: boolean }) {
  const { me } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const cancelNotice = useRef(false);
  const [billing, setBilling] = useState<BillingResponse | null>(null);
  const [publicPlans, setPublicPlans] = useState<Record<PlanId, Plan> | null>(null);
  const [publicPayment, setPublicPayment] = useState<PaymentOptions | null>(null);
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
        .then((config) => {
          setPublicPlans(config.plans);
          setPublicPayment(config.payment);
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }
  };

  useEffect(load, [me?.user.id, me?.user.plan, me?.user.planExpires]);

  useEffect(() => {
    if (searchParams.get('paiement') === 'annule' && !cancelNotice.current) {
      cancelNotice.current = true;
      push('info', 'Paiement annulé. Aucun montant n’a été débité.');
    }
  }, [searchParams, push]);

  const plans = billing?.plans ?? publicPlans;
  const payment = billing?.payment ?? publicPayment;
  const currentPlan = me?.user.plan ?? 'free';
  const currentExpiry = me?.user.planExpires ?? null;

  const gold = plans?.gold;
  const platinum = plans?.platinum;
  const standard = plans?.free;

  const perks = useMemo(
    () => [
      {
        icon: Smartphone,
        label: 'Mobile Money',
        text: 'Paiement sécurisé par SebPay avec votre opérateur (MTN, Moov, Orange…).',
      },
      {
        icon: LockKeyhole,
        label: 'Sans engagement',
        text: 'Un paiement ponctuel pour 1 mois : aucun débit automatique.',
      },
      {
        icon: Sparkles,
        label: 'Accès immédiat',
        text: 'Votre formule s’active dès la confirmation du paiement.',
      },
    ],
    [],
  );

  const handleSelect = (plan: 'gold' | 'platinum') => {
    if (!me) {
      push('info', 'Créez votre compte gratuit pour choisir un abonnement.');
      navigate('/inscription');
      return;
    }
    if (!payment?.enabled) {
      push('error', 'Les abonnements Mobile Money sont momentanément indisponibles.');
      return;
    }
    setCheckout({ plan });
  };

  const localPrice = (plan?: Plan) => {
    const amount = plan?.localPrices?.XOF;
    return amount ? formatMoney(amount, 'XOF') : '';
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
              des likes reçus, de la messagerie illimitée et de la discrétion totale. Paiement Mobile Money sécurisé,
              sans reconduction automatique.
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

          {!loading && payment && !payment.enabled && (
            <div className="pricing-alert" role="status">
              Les abonnements Mobile Money sont momentanément indisponibles. Réessayez plus tard.
            </div>
          )}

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
                    <span>par mois · paiement Mobile Money</span>
                    {localPrice(gold) && <span className="plan-local-price">soit {localPrice(gold)} en FCFA</span>}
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
                    <span>par mois · paiement Mobile Money</span>
                    {localPrice(platinum) && <span className="plan-local-price">soit {localPrice(platinum)} en FCFA</span>}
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
                  <p>Paiements Mobile Money associés à votre compte.</p>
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
                      {billing.history.map((record) => {
                        const displayed =
                          record.providerAmount != null && record.providerCurrency
                            ? formatMoney(record.providerAmount, record.providerCurrency)
                            : formatMoney(record.amount, record.currency);
                        return (
                          <tr key={record.id}>
                            <td>{formatDate(record.createdAt)}</td>
                            <td>{planLabel(record.plan)}</td>
                            <td>{record.months} mois</td>
                            <td>{displayed}</td>
                            <td>
                              <span className={billingStatusClass(record.status)}>
                                {BILLING_STATUS_LABELS[record.status] ?? record.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <p className="pricing-note">
            <ShieldCheck size={15} /> Paiements traités par SebPay via Mobile Money. Les prix en dollars sont
            indicatifs ; le débit est effectué en FCFA. Aucune donnée de carte bancaire n’est collectée.
          </p>
        </div>
      </section>

      {checkout && payment && (
        <CheckoutModal
          plan={checkout.plan}
          payment={payment}
          defaultCountry={mobileMoneyDefault(me?.profile.country, payment)}
          onClose={() => setCheckout(null)}
        />
      )}
    </div>
  );
}

interface CheckoutModalProps {
  plan: 'gold' | 'platinum';
  payment: PaymentOptions;
  defaultCountry: string;
  onClose: () => void;
}

function CheckoutModal({ plan, payment, defaultCountry, onClose }: CheckoutModalProps) {
  const [countryCode, setCountryCode] = useState(defaultCountry);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const country = payment.countries.find((item) => item.code === countryCode) ?? payment.countries[0];
  const amount = country ? payment.prices[plan]?.[country.currency] ?? 0 : 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!payment.enabled) return setError('Le paiement Mobile Money n’est pas configuré.');
    if (!country) return setError('Choisissez votre pays Mobile Money.');
    setError('');
    setPending(true);
    try {
      const response = await api.startSebpayCheckout({ plan, country: country.code });
      const target = new URL(response.checkoutUrl, window.location.href);
      if (target.protocol !== 'https:' && target.hostname !== 'localhost') {
        throw new Error('Adresse de paiement non sécurisée.');
      }
      window.location.assign(target.toString());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de démarrer le paiement Mobile Money.');
      setPending(false);
    }
  };

  return (
    <Modal open onClose={pending ? () => undefined : onClose} size="sm" className="checkout-modal">
      <div className="checkout-head">
        <span className={`plan-icon ${plan}`}>{plan === 'gold' ? <Star size={18} /> : <Crown size={18} />}</span>
        <div>
          <h2>Abonnement {planLabel(plan)}</h2>
          <p>1 mois · paiement Mobile Money unique, sans reconduction</p>
        </div>
        <button type="button" className="checkout-close" onClick={onClose} aria-label="Fermer" disabled={pending}>
          <X size={18} />
        </button>
      </div>

      <div className="checkout-summary">
        <span>Total à régler</span>
        <strong>{formatMoney(amount, country?.currency ?? 'XOF')}</strong>
      </div>

      <div className="checkout-demo-note">
        <Smartphone size={16} />
        <span>
          Vous serez redirigé vers la page sécurisée SebPay pour choisir votre opérateur Mobile Money et confirmer le
          paiement avec votre code. Aucune donnée de carte bancaire n’est demandée.
        </span>
      </div>

      {error && <div className="form-alert" role="alert">{error}</div>}

      <form onSubmit={submit} className="form-stack" noValidate>
        <label className="field">
          <span>Pays Mobile Money</span>
          <span className="field-input">
            <Globe2 size={16} />
            <select
              value={country?.code ?? ''}
              onChange={(event) => setCountryCode(event.target.value)}
              disabled={pending}
            >
              {payment.countries.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name} — {item.currency}
                </option>
              ))}
            </select>
          </span>
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={pending || !payment.enabled}>
          {pending
            ? 'Redirection vers SebPay…'
            : `Payer ${formatMoney(amount, country?.currency ?? 'XOF')}`}
          {!pending && <ArrowRight size={16} />}
        </button>
      </form>
    </Modal>
  );
}
