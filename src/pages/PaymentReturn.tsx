import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock3, Loader2, Smartphone, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { PlanId } from '../lib/types';
import { planLabel } from '../lib/utils';

type ViewStatus = 'checking' | 'pending' | 'approved' | 'rejected' | 'expired' | 'error';

const MAX_AUTOMATIC_CHECKS = 10;

export function PaymentReturnPage() {
  const [params] = useSearchParams();
  const { applyMe } = useAuth();
  const { push } = useToast();
  const sessionId =
    params.get('checkout_session_id') || params.get('session_id') || params.get('checkoutSessionId') || '';

  const [view, setView] = useState<ViewStatus>('checking');
  const [message, setMessage] = useState('');
  const [retryUrl, setRetryUrl] = useState('');
  const [activatedPlan, setActivatedPlan] = useState<PlanId | null>(null);
  const [checkNonce, setCheckNonce] = useState(0);

  useEffect(() => {
    document.title = 'Confirmation du paiement · Sankofa';
  }, []);

  useEffect(() => {
    if (!sessionId) {
      setView('error');
      setMessage('La référence de paiement est absente. Si vous avez été débité, contactez le support Sankofa.');
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const check = async () => {
      attempts += 1;
      try {
        const response = await api.confirmSebpayPayment(sessionId);
        if (cancelled) return;

        if (response.status === 'approved') {
          if (response.me) {
            applyMe(response.me);
            setActivatedPlan(response.me.user.plan);
          }
          setView('approved');
          setMessage('Votre abonnement est actif. Merci pour votre confiance.');
          push('success', 'Paiement Mobile Money confirmé, abonnement activé.');
          return;
        }

        if (response.status === 'pending') {
          setView('pending');
          setMessage(
            attempts < MAX_AUTOMATIC_CHECKS
              ? 'Votre opérateur Mobile Money n’a pas encore confirmé le paiement. Cette page se met à jour automatiquement.'
              : 'La confirmation prend plus de temps que prévu. Vous pouvez vérifier à nouveau dans quelques instants.',
          );
          if (attempts < MAX_AUTOMATIC_CHECKS) {
            timer = setTimeout(check, 2500);
          }
          return;
        }

        if (response.status === 'rejected') {
          setView('rejected');
          setRetryUrl(response.checkoutUrl || '');
          setMessage(
            response.retryable
              ? 'Le paiement n’a pas abouti. Vous pouvez réessayer avec le même opérateur ou un autre.'
              : 'Le paiement a été refusé par l’opérateur. Aucun abonnement n’a été activé.',
          );
          return;
        }

        setView('expired');
        setMessage('La session de paiement a expiré. Aucun abonnement n’a été activé. Relancez le paiement depuis les offres.');
      } catch (err) {
        if (cancelled) return;
        if (attempts < 5) {
          timer = setTimeout(check, 2500);
          return;
        }
        setView('error');
        setMessage(
          err instanceof ApiError
            ? err.message
            : 'La vérification du paiement est momentanément indisponible. Réessayez dans un instant.',
        );
      }
    };

    setView('checking');
    setMessage('Vérification du paiement auprès de SebPay…');
    check();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, checkNonce, applyMe, push]);

  return (
    <section className="payment-return">
      <div className="container">
        <div className={`payment-return-card payment-return-${view}`}>
          <span className="eyebrow"><Smartphone size={14} /> Paiement Mobile Money</span>

          <div className="payment-return-icon">
            {view === 'checking' && <Loader2 size={30} className="payment-spin" />}
            {view === 'pending' && <Clock3 size={30} />}
            {view === 'approved' && <CheckCircle2 size={30} />}
            {view === 'rejected' && <XCircle size={30} />}
            {view === 'expired' && <Clock3 size={30} />}
            {view === 'error' && <AlertTriangle size={30} />}
          </div>

          <h1>
            {view === 'checking' && 'Vérification en cours'}
            {view === 'pending' && 'Paiement en attente de confirmation'}
            {view === 'approved' && 'Paiement confirmé'}
            {view === 'rejected' && 'Paiement non abouti'}
            {view === 'expired' && 'Session de paiement expirée'}
            {view === 'error' && 'Vérification impossible'}
          </h1>

          <p>{message}</p>

          {view === 'approved' && activatedPlan && (
            <p className="payment-return-plan">
              Formule <strong>{planLabel(activatedPlan)}</strong> activée.
            </p>
          )}

          <div className="payment-return-actions">
            {view === 'approved' && (
              <>
                <Link to="/parametres?tab=abonnement" className="btn btn-primary">
                  Voir mon abonnement
                </Link>
                <Link to="/decouvrir" className="btn btn-outline">Découvrir des profils</Link>
              </>
            )}

            {view === 'pending' && (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setCheckNonce((value) => value + 1)}>
                  Vérifier à nouveau
                </button>
                <Link to="/tarifs" className="btn btn-outline">Retour aux offres</Link>
              </>
            )}

            {view === 'rejected' && (
              <>
                {retryUrl ? (
                  <a href={retryUrl} className="btn btn-primary">Réessayer le paiement</a>
                ) : (
                  <Link to="/tarifs" className="btn btn-primary">Choisir une offre</Link>
                )}
                <Link to="/parametres?tab=abonnement" className="btn btn-outline">Mon abonnement</Link>
              </>
            )}

            {(view === 'expired' || view === 'error') && (
              <>
                <Link to="/tarifs" className="btn btn-primary">Retour aux offres</Link>
                <Link to="/parametres?tab=abonnement" className="btn btn-outline">Mon abonnement</Link>
              </>
            )}
          </div>

          <p className="payment-return-help">
            Un montant a été débité sans activation ? Contactez le support avec votre référence de paiement.
          </p>
        </div>
      </div>
    </section>
  );
}
