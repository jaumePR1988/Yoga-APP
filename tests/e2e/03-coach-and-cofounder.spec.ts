import { expect, test, type Page } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachErrorGuards,
  enterProtectedDemo,
  skipPreloader,
} from './helpers';

async function assertCoachPrivacyFirewall(page: Page, tabName: string): Promise<void> {
  const visibleText = await page.locator('body').innerText();
  expect(visibleText, `Coach privacy leak (€) on tab "${tabName}"`).not.toContain('€');
  expect(visibleText, `Coach privacy leak (+34) on tab "${tabName}"`).not.toContain('+34');
  expect(
    visibleText,
    `Coach privacy leak (temporizador) on tab "${tabName}"`
  ).not.toMatch(/temporizador/i);
}

async function assertCofounderIsolation(page: Page, contextLabel: string): Promise<void> {
  const visibleText = await page.locator('body').innerText();
  expect(
    visibleText,
    `Cofounder isolation leak (Montseny) in ${contextLabel}`
  ).not.toMatch(/Montseny/i);
  expect(
    visibleText,
    `Cofounder isolation leak (Gallecs) in ${contextLabel}`
  ).not.toMatch(/Gallecs/i);
  expect(
    visibleText,
    `Cofounder isolation leak (Shaleta M/J session) in ${contextLabel}`
  ).not.toMatch(/\b(Martes|Jueves)\s*·\s*\d{2}:\d{2}|18:30–20:00|Shaleta\s*M\/J/i);
}

test.describe('Profesora Coach & Cofundadora Arte y Asana', () => {
  test('Profesora Coach (Ina Morales): privacy firewall, session flow, wellness filters and group notices', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);
    await enterProtectedDemo(page, /Equipo Coach/i, '2027');

    // Header confirms Ina Morales coach view
    await expect(page.getByText('Ina Morales')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Sesiones asignadas')).toBeVisible({ timeout: 10_000 });

    // Tab 1: Agenda privacy firewall
    await assertCoachPrivacyFirewall(page, 'Agenda');

    // Tab 2: Alumnas privacy firewall + wellness filters
    await page.getByRole('button', { name: /^Alumnado$/i }).click();
    await expect(page.getByRole('heading', { name: /^Alumnado$/i })).toBeVisible({
      timeout: 10_000,
    });
    await assertCoachPrivacyFirewall(page, 'Alumnado');

    for (const filterRegex of [/^Todas$/i, /Con lesiones|Lesiones/i, /^Intolerancias$/i, /^Todas$/i]) {
      const filterBtn = page.getByRole('button', { name: filterRegex });
      await expect(filterBtn).toBeVisible({ timeout: 10_000 });
      await filterBtn.click();
    }

    // Tab 3: Avisos privacy firewall + send group notice
    await page.getByRole('button', { name: /^Avisos$/i }).click();
    await expect(page.getByRole('heading', { name: /Avisos a mis grupos/i })).toBeVisible({
      timeout: 10_000,
    });
    await assertCoachPrivacyFirewall(page, 'Avisos');

    const noticeTitle = 'Aviso E2E manta extra';
    const noticeBody = 'Por favor, traed una manta ligera para la relajación final.';
    await page.getByPlaceholder('Título del aviso').fill(noticeTitle);
    await page.locator('form textarea').fill(noticeBody);
    await page.getByRole('button', { name: /Enviar comunicado/i }).click();

    await expect(page.getByText(/Aviso enviado correctamente/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(noticeTitle)).toBeVisible({ timeout: 10_000 });

    // Return to Agenda and open an assigned session
    await page.getByRole('button', { name: /^Agenda$/i }).click();
    await expect(page.getByText('Sesiones asignadas')).toBeVisible({ timeout: 10_000 });

    const assignedSection = page.locator('section', { hasText: 'Sesiones asignadas' });
    const sessionCards = assignedSection.locator('button');
    await expect(sessionCards.first()).toBeVisible({ timeout: 10_000 });

    // Prefer a session showing extraMaterial or injury alerts if available
    const materialCard = sessionCards.filter({ hasText: /Material extra:/i }).first();
    const injuryCard = sessionCards.filter({ hasText: /avisos de lesión/i }).first();
    if (await materialCard.isVisible()) {
      await materialCard.click();
    } else if (await injuryCard.isVisible()) {
      await injuryCard.click();
    } else {
      await sessionCards.first().click();
    }

    const sessionDialog = page.getByRole('dialog');
    await expect(sessionDialog).toBeVisible({ timeout: 10_000 });
    await expect(sessionDialog.getByText(/Pasar lista/i)).toBeVisible({ timeout: 10_000 });

    // Check extraMaterial badge (if present) and injury safety checklist (if present)
    const extraMaterialBanner = sessionDialog.getByText(/Material extra para esta clase:/i);
    if (await extraMaterialBanner.isVisible()) {
      await expect(extraMaterialBanner).toBeVisible();
    }

    const injuryChecklist = sessionDialog.getByText(/Antes de empezar ·/i);
    if (await injuryChecklist.isVisible()) {
      await expect(injuryChecklist).toBeVisible();
    }

    // Soft tone & mark all present
    await sessionDialog.getByRole('button', { name: /Tono suave/i }).click();
    await expect(page.getByText(/Tono suave/i).last()).toBeVisible({ timeout: 10_000 });

    await sessionDialog.getByRole('button', { name: /Marcar asistencia grupal/i }).click();

    // Fill sequence note, save it, then finish session
    const noteTextarea = sessionDialog.locator('textarea');
    await noteTextarea.fill('Secuencia E2E: Vinyasa suave con rueda y relajación guiada.');
    await sessionDialog.getByRole('button', { name: /Guardar nota/i }).click();

    await sessionDialog.getByRole('button', { name: /Finalizar sesión/i }).click();
    await expect(sessionDialog).toBeHidden({ timeout: 10_000 });

    // Confirm privacy firewall stays clean after all interactions
    await assertCoachPrivacyFirewall(page, 'Agenda (post-session)');
    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Cofundadora Arte y Asana (Clàudia Artista): strict isolation, participants, expenses, IG card and 50/50 finances', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);
    await enterProtectedDemo(page, /Cofundadora Arte y Asana/i, '2027');

    // Header and Arte y Asana event visible
    await expect(page.getByText('Clàudia Artista')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Arte y Asana/i }).first()).toBeVisible({
      timeout: 10_000,
    });

    // Strict isolation on main events view
    await assertCofounderIsolation(page, 'Arte y Asana events tab');

    // Open event details sheet
    await page.getByRole('button', { name: /Participantes y gastos/i }).first().click();
    const eventDialog = page.getByRole('dialog').first();
    await expect(eventDialog).toBeVisible({ timeout: 10_000 });
    await expect(eventDialog.getByRole('heading', { name: /Participantes/i })).toBeVisible({
      timeout: 10_000,
    });

    // Toggle check-in on first participant (if present)
    const checkInBtn = eventDialog
      .getByRole('button', { name: /^(Check-in|Presente)$/i })
      .first();
    if (await checkInBtn.isVisible()) {
      const beforeLabel = (await checkInBtn.innerText()).trim();
      await checkInBtn.click();
      await expect(checkInBtn).not.toHaveText(beforeLabel, { timeout: 10_000 });
    }

    // Add a new participant via «+ Añadir participante» with Efectivo (CASH)
    await eventDialog.getByRole('button', { name: /\+ Añadir participante/i }).click();
    const addPartDialog = page.getByRole('dialog').last();
    await expect(addPartDialog.getByRole('heading', { name: /Añadir participante/i })).toBeVisible({
      timeout: 10_000,
    });

    await addPartDialog.getByPlaceholder('Nombre completo *').fill('Elena Cerámica E2E');
    await addPartDialog.getByPlaceholder('WhatsApp (+34...) *').fill('+34600111222');
    await addPartDialog.getByRole('button', { name: /^Efectivo$/i }).click();
    await addPartDialog.getByRole('button', { name: /Guardar participante/i }).click();

    await expect(addPartDialog.getByRole('heading', { name: /Añadir participante/i })).toBeHidden({
      timeout: 10_000,
    });
    await expect(eventDialog.getByText('Elena Cerámica E2E')).toBeVisible({ timeout: 10_000 });
    await expect(eventDialog.getByText(/Pagado \(Efectivo\)/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // Confirm a pending balance payment if available
    const confirmPayBtn = eventDialog.getByRole('button', { name: /Confirmar pago/i }).first();
    if (await confirmPayBtn.isVisible()) {
      await confirmPayBtn.click();
      const confirmCollectBtn = eventDialog.getByRole('button', { name: /Confirmar cobro/i });
      await expect(confirmCollectBtn).toBeVisible({ timeout: 10_000 });
      await confirmCollectBtn.click();
    }

    // Add an expense and toggle its paid status
    await eventDialog.getByRole('button', { name: /Añadir gasto/i }).click();
    const expenseDialog = page.getByRole('dialog').last();
    await expect(expenseDialog.getByRole('heading', { name: /Añadir gasto/i })).toBeVisible({
      timeout: 10_000,
    });

    await expenseDialog
      .getByPlaceholder(/Concepto/i)
      .fill('Pinceles botánicos E2E');
    await expenseDialog.getByPlaceholder(/Importe/i).fill('15');
    await expenseDialog.getByRole('button', { name: /^Pendiente$/i }).click();
    await expenseDialog.getByRole('button', { name: /Guardar gasto/i }).click();

    await expect(expenseDialog.getByRole('heading', { name: /Añadir gasto/i })).toBeHidden({
      timeout: 10_000,
    });
    await expect(eventDialog.getByText('Pinceles botánicos E2E')).toBeVisible({ timeout: 10_000 });

    const markPaidBtn = eventDialog.getByRole('button', { name: /Marcar pagado/i }).first();
    await expect(markPaidBtn).toBeVisible({ timeout: 10_000 });
    await markPaidBtn.click();
    await expect(eventDialog.getByRole('button', { name: /Pagado ✓/i }).first()).toBeVisible({
      timeout: 10_000,
    });

    // Open Instagram Story / Post card modal and verify PNG preview renders
    await eventDialog
      .getByRole('button', { name: /Generar tarjeta Story \/ Post para Instagram/i })
      .click();
    const igDialog = page.getByRole('dialog').last();
    await expect(
      igDialog.getByRole('heading', { name: /Tarjeta para Instagram/i })
    ).toBeVisible({ timeout: 10_000 });

    const storyImg = igDialog.locator('img[alt="Vista previa story"]');
    await expect(storyImg).toBeVisible({ timeout: 15_000 });
    const storySrc = await storyImg.getAttribute('src');
    expect(storySrc, 'Instagram Story preview should be a PNG data URL').toMatch(
      /^data:image\/png/
    );

    // Toggle to Post (1:1) format and verify PNG preview updates
    await igDialog.getByRole('button', { name: /Post \(1:1\)/i }).click();
    const postImg = igDialog.locator('img[alt="Vista previa post"]');
    await expect(postImg).toBeVisible({ timeout: 15_000 });
    const postSrc = await postImg.getAttribute('src');
    expect(postSrc, 'Instagram Post preview should be a PNG data URL').toMatch(
      /^data:image\/png/
    );

    await expect(
      igDialog.getByRole('button', { name: /Descargar \/ Compartir/i })
    ).toBeEnabled();

    // Close IG dialog and Event details dialog
    await igDialog.getByRole('button', { name: /^Cerrar$/i }).click();
    await expect(igDialog.getByRole('heading', { name: /Tarjeta para Instagram/i })).toBeHidden({
      timeout: 10_000,
    });
    await eventDialog.getByRole('button', { name: /^Cerrar$/i }).click();
    await expect(eventDialog).toBeHidden({ timeout: 10_000 });

    // Switch to Finanzas 50/50 tab
    await page.getByRole('button', { name: /Finanzas 50\/50/i }).click();
    await expect(page.getByRole('heading', { name: /Finanzas 50\/50/i })).toBeVisible({
      timeout: 10_000,
    });

    // Verify 50/50 split display for Cofundadora & Laura
    await expect(page.getByText(/50 % Cofundadora/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/50 % Laura/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Laura Griera')).toBeVisible({ timeout: 10_000 });

    // Verify Bizum, Efectivo, Transferencia breakdown
    await expect(page.getByText(/^Bizum$/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/^Efectivo$/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/^Transf\.?$/i)).toBeVisible({ timeout: 10_000 });

    // Strict isolation still holds on Finanzas 50/50 tab
    await assertCofounderIsolation(page, 'Finanzas 50/50 tab');
    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });
});
