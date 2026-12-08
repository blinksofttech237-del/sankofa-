import { initDb, query, transaction } from './db.js';
import { hashPassword } from './auth.js';
import { BOTS, DEMO } from './seedData.js';
import { avatarPathsFor, generateAvatars } from './avatars.js';

const NOW = Date.now();
const iso = (minutesAgo = 0) => new Date(NOW - minutesAgo * 60000).toISOString();
const daysAgo = (d) => iso(d * 24 * 60);
const DEMO_EMAIL = 'demo@sankofa.app';
const DEMO_PASSWORD = 'Sankofa2026!';

function slugName(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');
}

function birthdateFor(age, index) {
  const now = new Date();
  const year = now.getFullYear() - age;
  const month = String((index % 3) + 1).padStart(2, '0');
  const day = String((index % 26) + 1).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function clearAll() {
  await query(
    `TRUNCATE TABLE billing, notifications, meets, messages, conversations, matches, likes, passes, reports, blocks, profiles, users
     RESTART IDENTITY CASCADE`,
  );
}

export async function seedIfEmpty({ force = false } = {}) {
  await initDb();
  const count = (await query('SELECT COUNT(*) AS n FROM users')).rows[0].n;
  if (count > 0 && !force) return false;
  if (force) await clearAll();

  const passwordHash = hashPassword(DEMO_PASSWORD);
  const people = [];

  await transaction(async (tx) => {
    const insertUser = (email, createdAt, lastSeen) =>
      tx
        .run(
          `INSERT INTO users (email, password_hash, plan, plan_months, plan_expires, auto_renew, incognito, notif_prefs, created_at, last_seen)
           VALUES (?, ?, 'free', NULL, NULL, 0, 0, ?, ?, ?) RETURNING id`,
          email,
          passwordHash,
          JSON.stringify({ matches: true, messages: true, likes: true, newsletter: false }),
          createdAt,
          lastSeen,
        )
        .then((result) => result.lastInsertRowid);

    const insertProfile = (
      userId,
      p,
      index,
      birthdate,
      photos,
      prefs,
      createdAt,
      lastSeen,
    ) =>
      tx.run(
        `INSERT INTO profiles (
          user_id, first_name, gender, seeking, birthdate, country, city, origin_country,
          headline, bio, profession, education, height_cm, languages, interests, religion,
          children, smoking, drinking, relationship_goal, avatar, photos, verified, online,
          last_active, pref_age_min, pref_age_max, pref_countries, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        userId,
        p.firstName,
        p.gender,
        p.seeking,
        birthdate,
        p.country,
        p.city,
        p.originCountry,
        p.headline,
        p.bio,
        p.profession,
        p.education,
        p.heightCm,
        JSON.stringify(p.languages),
        JSON.stringify(p.interests),
        p.religion,
        p.children,
        p.smoking,
        p.drinking,
        p.relationshipGoal,
        photos[0],
        JSON.stringify(photos),
        p.verified ? 1 : 0,
        p.online ? 1 : 0,
        lastSeen,
        prefs.min,
        prefs.max,
        '[]',
        createdAt,
        createdAt,
      );

    const seedList = [{ ...DEMO, isDemo: true }, ...BOTS];
    for (let index = 0; index < seedList.length; index += 1) {
      const p = seedList[index];
      const email = p.isDemo ? DEMO_EMAIL : `${slugName(p.firstName)}.${index + 1}@sankofa.demo`;
      const createdAt = p.isDemo ? daysAgo(60) : daysAgo(90 - (index % 60));
      const lastSeen = p.online ? iso(0) : iso(p.lastActiveMinutes ?? 60 * 24);
      const photos = p.photos ?? avatarPathsFor(index + 1);
      const prefs = p.isDemo
        ? { min: 24, max: 42 }
        : { min: p.gender === 'Homme' ? 24 : 26, max: p.gender === 'Homme' ? 42 : 48 };
      const userId = await insertUser(email, createdAt, lastSeen);
      await insertProfile(userId, p, index, birthdateFor(p.age, index), photos, prefs, createdAt, lastSeen);
      people.push({ id: userId, firstName: p.firstName, gender: p.gender, avatarSeed: p.avatarSeed ?? userId + 300, email, hasPhotos: !!p.photos });
    }

    const demoId = people[0].id;
    const byName = (name) => people.find((p) => p.firstName === name)?.id;
    const idAicha = byName('Aïcha');
    const idFatou = byName('Fatou');
    const idThandiwe = byName('Thandiwe');
    const idSelam = byName('Selam');
    const idMaya = byName('Maya');
    const idInes = byName('Inès');
    const idGrace = byName('Grace');
    const idNoemie = byName('Noémie');
    const idSira = byName('Sira');
    const idPenda = byName('Penda');
    const idAmara = byName('Amara');
    const idRokia = byName('Rokia');
    const idLindiwe = byName('Lindiwe');
    const idTamara = byName('Tamara');
    const idTessa = byName('Tessa');

    const insertLike = (fromUser, toUser, kind, createdAt) =>
      tx.run(
        'INSERT INTO likes (from_user, to_user, kind, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (from_user, to_user) DO NOTHING',
        fromUser,
        toUser,
        kind,
        createdAt,
      );
    const insertPass = (fromUser, toUser, createdAt) =>
      tx.run(
        'INSERT INTO passes (from_user, to_user, created_at) VALUES (?, ?, ?) ON CONFLICT (from_user, to_user) DO UPDATE SET created_at = EXCLUDED.created_at',
        fromUser,
        toUser,
        createdAt,
      );

    const matched = [
      { id: idAicha, matchAt: daysAgo(3), likeAt: daysAgo(4) },
      { id: idGrace, matchAt: daysAgo(2), likeAt: daysAgo(3) },
      { id: idNoemie, matchAt: daysAgo(6), likeAt: daysAgo(7) },
    ];
    for (const m of matched) {
      await insertLike(demoId, m.id, 'like', m.likeAt);
      await insertLike(m.id, demoId, 'like', m.likeAt);
    }

    const incoming = [
      { id: idFatou, days: 1, kind: 'like' },
      { id: idThandiwe, days: 2, kind: 'like' },
      { id: idSelam, days: 1, kind: 'super' },
      { id: idMaya, days: 4, kind: 'like' },
      { id: idInes, days: 3, kind: 'like' },
      { id: idSira, days: 5, kind: 'like' },
      { id: idPenda, days: 6, kind: 'like' },
    ];
    for (const l of incoming) await insertLike(l.id, demoId, l.kind, daysAgo(l.days));

    await insertLike(demoId, idAmara, 'like', daysAgo(2));
    await insertLike(demoId, idRokia, 'like', daysAgo(3));

    for (const id of [idLindiwe, idTamara, idTessa]) {
      await insertPass(demoId, id, daysAgo(2));
    }

    for (const m of matched) {
      const [a, b] = demoId < m.id ? [demoId, m.id] : [m.id, demoId];
      await tx.run('INSERT INTO matches (user_a, user_b, created_at) VALUES (?, ?, ?)', a, b, m.matchAt);
    }

    const insertConversation = async (otherId, createdAt, lastMessageAt) =>
      (
        await tx.run(
          'INSERT INTO conversations (user_a, user_b, created_at, last_message_at) VALUES (?, ?, ?, ?) RETURNING id',
          demoId,
          otherId,
          createdAt,
          lastMessageAt,
        )
      ).lastInsertRowid;

    const convAicha = await insertConversation(idAicha, daysAgo(3), iso(110));
    const convGrace = await insertConversation(idGrace, daysAgo(2), iso(50));
    const convNoemie = await insertConversation(idNoemie, daysAgo(6), iso(1440));

    const messages = [
      [convAicha, idAicha, "Bonjour Kofi, j'ai vu que tu avais vécu à Accra. J'adore cette ville.", iso(4320), iso(4300)],
      [convAicha, demoId, "Bonjour Aïcha ! Oui, deux belles années. Ton projet d'agence me parle beaucoup.", iso(4260), iso(4200)],
      [convAicha, idAicha, "Merci ! C'est encore un bébé projet, mais j'y crois.", iso(4200), iso(4100)],
      [convAicha, demoId, 'Il faut y croire. Tu dessines depuis longtemps ?', iso(3000), iso(2900)],
      [convAicha, idAicha, "Depuis l'enfance, je griffonnais des plans sur mes cahiers.", iso(120), null],
      [convAicha, idAicha, 'Et toi, Paris te manque quand tu es loin ?', iso(110), null],
      [convGrace, idGrace, "Salut Kofi, ton profil m'a fait sourire. Le Ghana et le Kenya ne sont pas si loin finalement.", iso(2880), iso(2870)],
      [convGrace, demoId, "Salut Grace ! C'est vrai, on est voisins à l'échelle du monde.", iso(2800), iso(2790)],
      [convGrace, idGrace, 'Exactement. Tu es plutôt montagne ou océan ?', iso(50), null],
      [convNoemie, demoId, 'Bonjour Noémie, ton travail sur les villes m’intéresse beaucoup.', iso(8640), iso(8600)],
      [convNoemie, idNoemie, 'Merci ! Je travaille sur les quartiers informels en ce moment.', iso(8500), iso(8400)],
      [convNoemie, demoId, "C'est passionnant. Tu es à Bruxelles depuis longtemps ?", iso(1600), iso(1500)],
      [convNoemie, idNoemie, "Depuis cinq ans. J'aime la ville, mais il me manque le soleil de Kinshasa.", iso(1440), iso(1400)],
    ];
    for (const m of messages) {
      await tx.run(
        'INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES (?, ?, ?, ?, ?)',
        ...m,
      );
    }

    const notify = (type, title, body, link, minutes, read = false) =>
      tx.run(
        'INSERT INTO notifications (user_id, type, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        demoId,
        type,
        title,
        body,
        link,
        read ? iso(minutes - 5) : null,
        iso(minutes),
      );

    await notify('system', 'Bienvenue sur Sankofa', 'Votre profil est prêt. Complétez vos préférences pour affiner vos suggestions.', '/parametres', 60 * 24 * 60, true);
    await notify('match', 'Nouveau match avec Aïcha', 'Vous vous êtes plu mutuellement. Lancez la conversation.', '/matchs', 60 * 24 * 3, true);
    await notify('match', 'Nouveau match avec Grace', 'Vous vous êtes plu mutuellement. Lancez la conversation.', '/matchs', 60 * 24 * 2, true);
    await notify('match', 'Nouveau match avec Noémie', 'Vous vous êtes plu mutuellement. Lancez la conversation.', '/matchs', 60 * 24 * 6, true);
    await notify('like', "Fatou s'intéresse à votre profil", 'Un nouveau profil vous a liké. Découvrez qui pourrait vous plaire.', '/matchs?tab=recus', 60 * 30);
    await notify('superlike', 'Selam vous a envoyé un coup de cœur', 'Votre profil l’a particulièrement touchée.', '/matchs?tab=recus', 60 * 20);
    await notify('like', "Inès s'intéresse à votre profil", 'Un nouveau profil vous a liké. Découvrez qui pourrait vous plaire.', '/matchs?tab=recus', 60 * 60 * 4, true);
    await notify('like', 'Maya vous a liké', 'Un nouveau profil vous a liké.', '/matchs?tab=recus', 60 * 24 * 3, true);
    await notify('like', 'Thandiwe vous a liké', 'Un nouveau profil vous a liké.', '/matchs?tab=recus', 60 * 24 * 2, true);
    await notify('message', 'Nouveau message de Aïcha', '« Et toi, Paris te manque quand tu es loin ? »', `/messages/${convAicha}`, 108);
    await notify('message', 'Nouveau message de Grace', '« Exactement. Tu es plutôt montagne ou océan ? »', `/messages/${convGrace}`, 48);

    const meetAt = daysAgo(2);
    await tx.run(
      `INSERT INTO meets (conversation_id, user_a, user_b, proposed_by, status, created_at, decided_at, funded_at,
                          admin_status, admin_note, admin_updated_at)
       VALUES (?, ?, ?, ?, 'funded', ?, ?, ?, 'contacted', ?, ?)`,
      convAicha,
      demoId,
      idAicha,
      demoId,
      daysAgo(3),
      meetAt,
      meetAt,
      'Hôtel et dîner aux chandelles réservés. L’équipe Sankofa contacte le couple.',
      daysAgo(1),
    );

    await tx.run(
      `INSERT INTO meets (conversation_id, user_a, user_b, proposed_by, status, created_at, decided_at)
       VALUES (?, ?, ?, ?, 'accepted', ?, ?)`,
      convGrace,
      demoId,
      idGrace,
      demoId,
      daysAgo(2),
      daysAgo(1),
    );

    for (const [userId, plan, amount, days] of [
      [idFatou, 'platinum', 3, 12],
      [idThandiwe, 'gold', 2, 5],
    ]) {
      const expires = new Date();
      expires.setMonth(expires.getMonth() + 1);
      await tx.run(
        `UPDATE users SET plan = ?, plan_months = 1, plan_expires = ?, auto_renew = 0 WHERE id = ?`,
        plan,
        expires.toISOString(),
        userId,
      );
      await tx.run(
        `INSERT INTO billing (user_id, plan, months, amount, currency, status, created_at)
         VALUES (?, ?, 1, ?, 'USD', 'paid', ?)`,
        userId,
        plan,
        amount,
        daysAgo(days),
      );
    }

    await notify(
      'meet',
      'Votre rencontre avec Aïcha est financée',
      'Sankofa prend en charge votre voyage, votre hôtel, votre dîner aux chandelles et votre sécurité. L’équipe vous contacte pour organiser le moment.',
      `/messages/${convAicha}`,
      60 * 24 * 2,
    );
    await notify(
      'meet',
      'Votre rencontre avec Grace entre dans le tirage',
      'Vous êtes tous les deux d’accord. Sankofa sélectionne au hasard plusieurs couples pour une rencontre entièrement financée.',
      `/messages/${convGrace}`,
      60 * 24,
    );
  });

  if (!process.env.VERCEL) {
    generateAvatars(
      people.filter((p) => !p.hasPhotos).map((p) => ({ id: p.id, gender: p.gender, avatarSeed: p.avatarSeed })),
      { force: false },
    );
  }

  console.log(`[seed] ${people.length} profils créés — démo : ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedIfEmpty({ force: process.argv.includes('--force') })
    .then(() => {
      console.log('[seed] terminé.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed] échec', err);
      process.exit(1);
    });
}
