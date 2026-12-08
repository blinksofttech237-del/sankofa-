import { cx, passwordIssue, passwordScore } from '../lib/utils';

const LABELS = ['', 'Trop faible', 'Correct', 'Solide', 'Excellent'];

/** Jauge de robustesse affichée sous un champ « nouveau mot de passe ». */
export function PasswordStrength({ password, id }: { password: string; id?: string }) {
  if (!password) {
    return (
      <p className="pw-hint" id={id}>
        8 caractères minimum, avec au moins une lettre et un chiffre.
      </p>
    );
  }
  const score = passwordScore(password);
  const issue = passwordIssue(password);
  return (
    <div className="pw-strength" id={id} aria-live="polite">
      <div className={cx('pw-bars', `pw-score-${score}`)} aria-hidden="true">
        {[1, 2, 3, 4].map((level) => (
          <span key={level} className={cx(level <= score && 'on')} />
        ))}
      </div>
      <span className={cx('pw-label', `pw-score-${score}`)}>
        {issue ? issue : `Robustesse : ${LABELS[score]}`}
      </span>
    </div>
  );
}
