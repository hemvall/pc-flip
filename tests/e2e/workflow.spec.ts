import { test, expect, type Page } from '@playwright/test';
import { Client } from 'pg';

async function seedPromotion(email: string) {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const at = new Date().toISOString();
    const listings = [
      ['cooler', 'Ventirad Sama X20 Compact', 'Refroidissement', 1090, 'ventirad-sama-x20-compact-2-caloducs-90mm-pwm-vendeur-tiers-3481837', 'WSak0/3481837_1/re/150x150/qt/55/3481837_1.jpg'],
      ['psu', 'Alimentation Asus TUF Gaming 750W', 'Alimentation', 7490, 'asus-tuf-gaming-750w-gold-evo-bloc-dalimentation-pc-3481722', 'Jsab8/3481722_1/re/150x150/qt/55/3481722_1.jpg'],
    ].map(([id, title, category, ask, slug, image]) => ({
      id, title, category, ask, provider: 'dealabs', source: 'promotion', city: '', description: '',
      url: 'https://www.dealabs.com/bons-plans/' + slug, image: 'https://static-pepper.dealabs.com/threads/raw/' + image,
      published: at, seenAt: at, quotes: [], budget: null, messages: [],
    }));
    await db.query('INSERT INTO pc_flip.workspaces (user_id, data) SELECT id, $2::jsonb FROM pc_flip.users WHERE email = $1 ON CONFLICT DO NOTHING', [
      email, JSON.stringify({ listings, parts: [], builds: [], radar: { checked: at } }),
    ]);
  } finally { await db.end(); }
}

async function signup(page: Page, email: string) {
  await page.goto('/connexion?inscription=1');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill('local-test-password');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByRole('heading', { name: 'Vue d’ensemble' })).toBeVisible();
}

test('import, compare, draft, purchase, assemble, sell and isolate workspace', async ({ page, browser }) => {
  const token = Date.now();
  await signup(page, 'builder-' + token + '@example.test');
  await page.goto('/opportunites?import=1');
  await page.getByLabel('URL de l’annonce').fill('https://www.leboncoin.fr/ad/informatique/' + token);
  await page.getByLabel('Titre').fill('GPU de test');
  await page.getByRole('combobox', { name: 'Catégorie', exact: true }).first().selectOption('GPU');
  await page.getByLabel('Prix demandé (€)').fill('100');
  await page.getByRole('button', { name: 'Enregistrer l’annonce' }).click();
  await page.getByRole('link', { name: 'GPU de test' }).click();
  await expect(page.getByRole('heading', { name: 'GPU de test' })).toBeVisible();
  const dealUrl = page.url();

  await page.getByLabel('URL du comparable').fill('https://example.test/comparable');
  await page.getByLabel('Prix (€)', { exact: true }).fill('160');
  await page.getByLabel('Vente constatée').check();
  await page.getByRole('button', { name: 'Ajouter un comparable' }).click();
  await expect(page.getByRole('link', { name: 'Vente déclarée' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('opportunite.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('link', { name: 'Ouvrir la négociation' }).click();
  await page.getByText('Budget, vendeur et relance', { exact: true }).click();
  await page.getByLabel('Budget maximum (€)').fill('80');
  await page.getByRole('button', { name: 'Enregistrer le budget' }).click();
  await expect(page.getByRole('status')).toContainText('Enregistré.');
  await page.getByRole('button', { name: 'Préparer un brouillon' }).click();
  await expect(page.getByLabel('Modifier le brouillon')).toHaveValue(/80,00\s*€/);
  await page.getByLabel('Message', { exact: true }).fill('Bonjour, je peux faire 90 €.');
  await page.getByRole('button', { name: 'Consigner le message' }).click();
  await expect(page.locator('article.message').getByText('Bonjour, je peux faire 90 €.', { exact: true })).toBeVisible();
  await expect(page.getByText('Dernier prix détecté')).toBeVisible();
  await page.getByRole('button', { name: 'Préparer un brouillon' }).click();
  await expect(page.getByLabel('Modifier le brouillon')).toHaveCount(2);
  await expect(page.getByLabel('Modifier le brouillon').first()).toHaveValue(/80,00\s*€/);
  await page.getByLabel('Prix convenu (€)').fill('90');
  await page.getByRole('button', { name: 'Consigner l’accord' }).click();
  await expect(page.getByText('Fixez un plafond et vérifiez que le prix convenu le respecte.')).toBeVisible();
  await page.getByLabel('Prix convenu (€)').fill('80');
  await page.getByRole('button', { name: 'Consigner l’accord' }).click();
  await expect(page.getByText('Prix convenu', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('negociation.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('link', { name: 'Enregistrer l’achat' }).click();
  await expect(page.getByLabel('Prix payé (€)')).toHaveValue('80.00');
  await page.getByRole('button', { name: 'Enregistrer l’achat' }).click();
  await expect(page.getByRole('link', { name: 'Voir l’inventaire' })).toBeVisible();
  await page.goto('/configurations');
  await page.getByText('Créer une configuration', { exact: true }).click();
  await page.getByLabel('Nom du PC').fill('Tour de test');
  await page.getByRole('button', { name: 'Ouvrir l’atelier' }).click();
  await expect(page.getByRole('heading', { name: 'Tour de test' })).toBeVisible();
  await page.getByText('Modifier la configuration', { exact: true }).click();
  await page.getByLabel('Dépenses additionnelles (€)').fill('20');
  await page.getByLabel('Revente estimée (€)').fill('220');
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await page.getByRole('button', { name: 'Ajouter à la configuration' }).click();
  await expect(page.getByRole('button', { name: 'Retirer', exact: true })).toBeVisible();
  await page.getByLabel('Prix de vente (€)').fill('250');
  await page.getByLabel('Frais de vente (€)').fill('5');
  await page.getByRole('button', { name: 'Enregistrer la vente' }).click();
  await expect(page.getByText(/145,00\s*€/)).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Tour de test' })).toBeVisible();

  await page.screenshot({ path: test.info().outputPath('tableau-de-bord.png'), fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('mobile.png'), fullPage: true, animations: 'disabled' });
  const context = await browser.newContext();
  try {
    const other = await context.newPage();
    await signup(other, 'other-' + token + '@example.test');
    await expect(other.getByRole('link', { name: 'Tour de test' })).toHaveCount(0);
    await other.goto(dealUrl);
    await expect(other.getByRole('heading', { name: 'GPU de test' })).toHaveCount(0);
  } finally { await context.close(); }
});

test('save and edit a manual marketplace search with an explicit provider link', async ({ page }) => {
  const email = 'watch-' + Date.now() + '@example.test';
  await signup(page, email);
  await seedPromotion(email);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/bons-plans');
  await expect(page.getByRole('heading', { name: 'Radar d’achat' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pièces à surveiller' })).toBeVisible();
  const report = await page.request.get('/api/exports/opportunites');
  expect(report.ok()).toBe(true);
  expect(report.headers()['content-type']).toContain('text/csv');
  await expect(page.getByRole('link', { name: /Ventirad Sama X20/ })).toBeVisible();
  await expect(page.locator('.market-offer img').first()).toHaveAttribute('src', /static-pepper\.dealabs\.com/);
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLImageElement>('.market-offer img')).every(img => img.complete), { timeout: 5000 }).catch(() => undefined);
  await page.screenshot({ path: test.info().outputPath('radar-clean.png'), fullPage: false, animations: 'disabled' });
  await page.getByRole('link', { name: 'Opportunités', exact: true }).click();
  await expect(page.getByRole('link', { name: /Ventirad Sama X20/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('opportunites-clean.png'), fullPage: false, animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath('opportunites-clean-mobile.png'), fullPage: false, animations: 'disabled' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/bons-plans');
  await page.getByText('Ajouter une recherche', { exact: true }).click();
  await page.getByLabel('Composant recherché').fill('RTX 3060 12 Go');
  await page.getByLabel('Budget livraison comprise (€)').fill('150');
  await page.getByRole('button', { name: 'Suivre cette recherche' }).click();
  await expect(page.getByRole('link', { name: 'Ouvrir chez Leboncoin' })).toHaveAttribute('href', /leboncoin\.fr\/recherche/);
  await page.getByText('Modifier la recherche', { exact: true }).click();
  await page.getByLabel('Budget livraison comprise (€)').last().fill('145');
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.getByText(/145,00\s*€ max/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sources.png'), fullPage: true, animations: 'disabled' });
});

test('start each PC empty and save its workshop independently', async ({ page }) => {
  await signup(page, 'atelier-' + Date.now() + '@example.test');
  async function createPc(name: string) {
    await page.goto('/configurations');
    await page.getByText('Créer une configuration', { exact: true }).click();
    await page.getByLabel('Nom du PC').fill(name);
    await page.getByRole('button', { name: 'Ouvrir l’atelier' }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.getByText('Montage vide', { exact: true })).toBeVisible();
  }
  await createPc('Première tour');
  const firstUrl = page.url();
  await page.getByRole('button', { name: /Boîtier Ajouter/ }).first().click();
  await page.getByLabel('Rechercher un composant').fill('airflow');
  await page.getByLabel('Choisir un composant').selectOption('air');
  await page.getByRole('button', { name: /Carte graphique Ajouter/ }).click();
  await page.getByLabel('Rechercher un composant').fill('MSI 4060 Ventus');
  await page.getByLabel('Choisir un composant').selectOption({ label: 'MSI VENTUS 2X BLACK OC · GeForce RTX 4060' });
  await expect(page.getByText('Valeur connue · partielle')).toBeVisible();
  await page.getByLabel('Coût de la pièce (€)').fill('140');
  await page.getByLabel('Valeur de la pièce (€)').fill('170');
  await expect(page.getByText('Valeur connue · partielle')).toHaveCount(0);
  await expect(page.locator('.builder-canvas canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Dessus', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dessus', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Éclaté', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Éclaté', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Saisir ma carte graphique' }).click();
  await page.getByLabel('Modèle', { exact: true }).fill('GPU atelier sur mesure');
  await page.getByLabel('Longueur (mm)').fill('390');
  await page.getByLabel('Puissance (W)').fill('200');
  await page.getByLabel('Coût (€)').fill('180');
  await page.getByLabel('Valeur (€)').fill('220');
  await page.getByRole('button', { name: 'Monter la carte' }).click();
  await expect(page.getByText('Longueur de la carte graphique', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le montage' }).click();
  await expect(page.getByRole('status')).toContainText('Enregistré.');
  await createPc('Seconde tour');
  await expect(page.getByLabel('Choisir un composant')).toHaveValue('');
  await page.goto(firstUrl);
  await expect(page.getByLabel('Choisir un composant')).toHaveValue('my-gpu');
  await expect(page.locator('.builder-canvas canvas')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('atelier-pc.png'), fullPage: true });
});

test('review an alert, reload and confirm stock separately', async ({ page }, info) => {
  await signup(page, 'lot-' + Date.now() + '@example.test');
  const capture = async (name: string) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ animations: 'disabled', path: info.outputPath(name + '.png') });
  };
  const route = (name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
  await capture('desktop-dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await capture('mobile-dark');
  await page.getByRole('button', { name: 'Changer le thème' }).click();
  await capture('mobile-light');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Plus', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Plus', exact: true })).toBeFocused();
  await route('Opportunités').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Opportunités', exact: true })).toBeVisible();
  await route('Enchères').click();
  await expect(page.getByRole('heading', { name: 'Veille enchères' })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Changer le thème' }).click();
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await field('Lien ou alerte').fill('https://www.interencheres.com/test/lot-123.html?utm=abc');
  await page.getByText('Vérifier ·', { exact: false }).click();
  await field('Nom personnel').fill('Lot synthétique');
  await field('Nom personnel').press('ArrowLeft');
  await expect(field('Nom personnel')).toBeFocused();
  await expect(field('Nom personnel')).toHaveValue('Lot synthétique');
  await field('Article 1').fill('Machine test');
  await field('Revente prudente (€)').fill('100');
  await field('Référence et date').fill('Hypothèse de test');
  await page.getByText('Frais et logistique').click();
  await page.getByText('Judiciaire ·', { exact: false }).click();
  for (const label of ['Transport', 'Remise en état', 'Commission revente', 'Imprévus']) {
    await field(label + ' (€)').fill('0');
  }
  await page.getByRole('combobox', { name: 'Suivi' }).selectOption('won');
  await field('Marteau réel (€)').fill('50');
  await page.evaluate(() => window.scrollTo(0, 0));
  await info.attach('Desktop', { body: await page.screenshot({ fullPage: true, path: info.outputPath('auction-' + page.viewportSize()?.width + '.png') }), contentType: 'image/png' });
  await page.getByText('Enregistrer', { exact: true }).click();
  await expect(page.getByText('Lot synthétique · Gagné')).toBeVisible();
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await field('Changer le thème').click();
  await capture('mobile-lots-light');
  await field('Changer le thème').click();
  await capture('mobile-lots-dark');
  await field('Changer le thème').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByText('Lot synthétique · Gagné').click();
  await expect(page.getByText('Confirmer l’achat')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture('mobile-summary');
  await info.attach('Mobile', { body: await page.screenshot({ fullPage: true, path: info.outputPath('auction-' + page.viewportSize()?.width + '.png') }), contentType: 'image/png' });
  page.once('dialog', dialog => dialog.accept());
  await page.getByText('Confirmer l’achat').click();
  await expect(page.getByText('Lot synthétique · En stock')).toBeVisible();
  await route('Inventaire').click();
  await expect(page.getByText('Machine test').first()).toBeVisible();
  await route('Vue d’ensemble').click();
  await expect(page.getByText('Contrôler les pièces (1)')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await capture('desktop-light');
});

test('rank authenticated alert lots and persist a documented resale without stock', async ({page},info)=>{
  test.setTimeout(90000)
  const email='signal-'+Date.now()+'@example.test'
  await signup(page,email)
  const db=new Client({connectionString:process.env.DATABASE_URL})
  await db.connect()
  const {rows}=await db.query('select id from pc_flip.users where email=$1',[email])
  await db.end()
  const owner={id:rows[0].id,email}
  const {configure}=await import('../../lib/auction-mail')
  const {readWorkspace,updateWorkspace}=await import('../../lib/workspace')
  const {saveLot,defaults}=await import('../../lib/auction')
  const original=globalThis.fetch
  const sender='synthetic@interencheres.com'
  const env={GMAIL_MARKETPLACE_OWNER:email,GMAIL_CLIENT_ID:'test',GMAIL_CLIENT_SECRET:'test',GMAIL_REFRESH_TOKEN:'test',GMAIL_ALERT_LABEL_ID:'Label_1',GMAIL_AUCTION_LABEL_ID:'Label_2'}
  const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]))
  try{
    Object.assign(process.env,env)
    globalThis.fetch=async input=>{
      const url=new URL(String(input))
      if(url.hostname==='oauth2.googleapis.com')return Response.json({access_token:'simulation'})
      if(url.hostname!=='gmail.googleapis.com')throw Error('Unexpected network call')
      if(url.pathname.endsWith('messages'))return Response.json({messages:url.searchParams.get('q')?.includes('rfc822msgid')?[{id:'one'}]:[{id:'one'},{id:'two'}]})
      const ids=url.pathname.endsWith('one')?[301,302]:[302,303]
      const text=ids.map(n=>'GPU https://www.interencheres.com/demo/lot-'+n+'.html').join('\n')
      const headers=[['From',sender],['Subject','Alerte test'],['Message-ID','<test@example.test>'],['Authentication-Results','mx.google.com; dmarc=pass header.from=interencheres.com']].map(([name,value])=>({name,value}))
      return Response.json({internalDate:Date.now(),labelIds:['Label_2'],payload:{headers,mimeType:'text/plain',body:{data:Buffer.from(text).toString('base64url')}}})
    }
    await configure(owner,'test',{...defaults,sender,sample:'test@example.test',keywords:'GPU',radius:30,budget:16000})
    const state=await readWorkspace(owner.id)
    expect(state.auctionFeed?.verified).toBeTruthy()
    await configure(owner,'enable',state.auctionFeed!.verified)
  }finally{
    globalThis.fetch=original
    for(const [key,value] of Object.entries(before))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
  await updateWorkspace(owner.id,w=>{
    expect(w.auctions).toHaveLength(3)
    const lot=w.auctions!.find(l=>l.url.includes('301'))!
    expect(saveLot(w,{...lot,title:'GPU · simulation',house:'Maison de test',valuation:9000,city:'Lille',pickup:'Roubaix',slot:'Le lendemain à 14 h',date:'2099-04-01',saleTime:'10 h',condition:'Testé',distance:12,hammer:10000,houseFee:1428,online:180,transport:500,reserve:300,repair:0,commission:200,items:[{name:'GPU test',category:'GPU',value:null,evidence:'',refs:[20000,22000,24000].map((price,i)=>({price,source:'Vente de test '+i,date:new Date().toISOString().slice(0,10),kind:'sold'}))}]},false)).toBe('')
  })
  await page.setViewportSize({width:1280,height:860})
  await page.goto('/opportunites')
  await page.reload()
  const ranked=page.locator('.signal')
  await expect(ranked).toHaveCount(3)
  await expect(ranked.first()).toContainText('GPU · simulation')
  await expect(ranked.first()).toContainText('Marge 37,0 %')
  await expect(ranked.nth(1)).toContainText('À vérifier')
  await expect(ranked.first()).toContainText('Alerte du')
  await page.screenshot({path:info.outputPath('pcflip-radar.png'),animations:'disabled'})
  await ranked.first().click()
  await expect(page.getByText('Point mort de revente')).toBeVisible()
  await expect(page.locator('.bid')).toContainText('37,0 %')
  await expect(page.locator('.bands')).toContainText(/220,00/)
  await page.reload()
  await expect(page.locator('.bands')).toContainText(/240,00/)
  await page.screenshot({path:info.outputPath('pcflip-decision.png'),animations:'disabled'})
  await page.setViewportSize({width:390,height:844})
  await page.getByLabel('Changer le thème').click()
  await expect(page.locator('.bands')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.screenshot({path:info.outputPath('pcflip-decision-mobile.png'),animations:'disabled'})
  expect((await readWorkspace(owner.id)).parts).toHaveLength(0)
})
