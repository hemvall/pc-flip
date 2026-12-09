import { test, expect, type Page } from '@playwright/test';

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
  await page.screenshot({ path: test.info().outputPath('opportunite.png'), fullPage: true, animations: 'disabled' });
  await page.getByLabel('URL du comparable').fill('https://example.test/comparable');
  await page.getByLabel('Prix (€)', { exact: true }).fill('160');
  await page.getByLabel('Vente constatée').check();
  await page.getByRole('button', { name: 'Ajouter un comparable' }).click();
  await expect(page.getByRole('link', { name: 'Vente déclarée' })).toBeVisible();
  await page.getByRole('link', { name: 'Ouvrir la négociation' }).click();
  await page.getByLabel('Budget maximum (€)').fill('80');
  await page.getByRole('button', { name: 'Enregistrer le budget' }).click();
  await expect(page.getByRole('status')).toContainText('Enregistré.');
  await page.getByRole('button', { name: 'Préparer un brouillon' }).click();
  await expect(page.getByLabel('Modifier le brouillon')).toHaveValue(/80,00\s*€/);
  await page.getByLabel('Message', { exact: true }).fill('Bonjour, le composant est disponible.');
  await page.getByRole('button', { name: 'Consigner le message' }).click();
  await expect(page.getByText('Bonjour, le composant est disponible.')).toBeVisible();
  await page.goto(dealUrl);
  await page.getByRole('button', { name: 'Enregistrer l’achat' }).click();
  await expect(page.getByRole('link', { name: 'Voir l’inventaire' })).toBeVisible();
  await page.goto('/configurations');
  await page.getByText('Créer une configuration', { exact: true }).click();
  await page.getByLabel('Nom du PC').fill('Tour de test');
  await page.getByLabel('Dépenses additionnelles (€)').fill('20');
  await page.getByLabel('Revente estimée (€)').fill('220');
  await page.getByRole('button', { name: 'Enregistrer la configuration' }).click();
  await page.getByRole('link', { name: 'Tour de test' }).click();
  await page.getByRole('button', { name: 'Ajouter à la configuration' }).click();
  await expect(page.getByRole('button', { name: 'Retirer' })).toBeVisible();
  await page.getByLabel('Prix de vente (€)').fill('250');
  await page.getByLabel('Frais de vente (€)').fill('5');
  await page.getByRole('button', { name: 'Enregistrer la vente' }).click();
  await expect(page.getByText(/125,00\s*€/)).toBeVisible();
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
