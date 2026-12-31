import { expect, test } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachErrorGuards,
  enterProtectedDemo,
  skipPreloader,
} from './helpers';

test.describe('Laura · Directora (Admin)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await skipPreloader(page);
    await enterProtectedDemo(page, /Laura.*Directora/i, '2027');
    await expect(
      page.getByRole('navigation', { name: 'Navegación principal' })
    ).toBeVisible({ timeout: 10_000 });
  });

  test('Hoy: profitability alert, auto reminder, verify payment, mark unpaid student paid with Efectivo', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });

    await expect(nav.getByRole('button', { name: /\bHoy$/i })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await assertNoHorizontalOverflow(page);

    // 1. Prominent < 40 €/h alert banner is visible
    const alertBanner = page.getByRole('alert');
    await expect(alertBanner).toBeVisible();
    await expect(alertBanner).toContainText(/Alerta de rentabilidad/i);
    await expect(alertBanner).toContainText(/Por debajo de 40/i);
    await expect(alertBanner).toContainText(/\/h neto/i);

    // 2. Trigger automatic payment reminder and verify status updates
    const reminderBtn = page.getByRole('button', {
      name: /Lanzar recordatorio automático/i,
    });
    await expect(reminderBtn).toBeVisible();
    await reminderBtn.click();
    await expect(page.getByText(/Enviado · \d{4}-\d{2}/i)).toBeVisible();

    // 3. Verify a pending payment
    const verifyBtn = page.getByRole('button', { name: /Confirmar cobro/i }).first();
    await expect(verifyBtn).toBeVisible();
    const initialVerifyCount = await page
      .getByRole('button', { name: /Confirmar cobro/i })
      .count();
    await verifyBtn.click();
    await expect(page.getByRole('button', { name: /Confirmar cobro/i })).toHaveCount(
      initialVerifyCount - 1
    );

    // 4. Mark an unpaid Shaleta student paid using Efectivo (and confirm Bizum remains available manually for Laura)
    const reminderHeading = page.getByRole('heading', {
      name: /Recordatorios de pago/i,
    });
    await expect(reminderHeading).toBeVisible();
    const initialHeadingText = (await reminderHeading.textContent()) ?? '';
    const cashBtn = page.getByRole('button', { name: /^Efectivo$/i }).first();
    await expect(cashBtn).toBeVisible();
    const unpaidCard = cashBtn.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(unpaidCard.getByRole('button', { name: /^Bizum$/i })).toBeVisible();
    await cashBtn.click();
    await unpaidCard.getByRole('button', { name: /Pagado/i }).click();
    await expect(reminderHeading).not.toHaveText(initialHeadingText);

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Shaleta: extra class, session coach/material/cancel/reactivate, student badges/search/alternate/role/create, live stats', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });

    await nav.getByRole('button', { name: /^Shaleta$/i }).click();
    await expect(page.locator('header')).toContainText('Shaleta');
    await assertNoHorizontalOverflow(page);

    // --- Sesiones ---
    await page.getByRole('button', { name: /Añadir clase extra/i }).click();
    const extraSheet = page.getByRole('dialog').last();
    await expect(extraSheet).toContainText('Añadir clase extra');
    await extraSheet.locator('input[type="time"]').nth(0).fill('18:30');
    await extraSheet.locator('input[type="time"]').nth(1).fill('19:30');
    await extraSheet
      .getByRole('button', { name: /Crear clase extra y actualizar costes/i })
      .click();
    await expect(extraSheet).toBeHidden();
    await expect(page.getByText(/18:30–19:30/).first()).toBeVisible();

    // Open an upcoming session to assign Coach puntual, toggle extraMaterial chips & cancel/reactivate
    const sessionCard = page
      .locator('main button')
      .filter({ hasText: /20:00–21:00|18:30–19:30/ })
      .first();
    await sessionCard.click();
    const sessSheet = page.getByRole('dialog').last();
    await expect(sessSheet).toContainText(/Logística de la clase/i);

    const coachSelect = sessSheet.getByLabel(/Asignar Coach puntual/i);
    const coachOptions = await coachSelect.locator('option').allTextContents();
    if (coachOptions.length > 1) {
      await coachSelect.selectOption({ index: 1 });
    }

    await sessSheet.getByRole('button', { name: /Rueda "Wheel"/i }).click();
    await sessSheet.getByRole('button', { name: /2 Bloques/i }).click();
    await sessSheet.getByRole('button', { name: /Guardar coach y material/i }).click();

    // Cancel and reactivate session
    const cancelBtn = sessSheet.getByRole('button', { name: /^Anular sesión$/i });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    const reactivateBtn = sessSheet.getByRole('button', { name: /^Reactivar$/i });
    await expect(reactivateBtn).toBeVisible();
    await reactivateBtn.click();
    await expect(
      sessSheet.getByRole('button', { name: /^Anular sesión$/i })
    ).toBeVisible();

    await sessSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(sessSheet).toBeHidden();

    // --- Alumnas ---
    await page.getByRole('button', { name: /^Alumnado$/i }).click();
    await expect(page.getByText(/Flexible \(M\/J\)/i).first()).toBeVisible();
    await expect(page.getByText(/Solo Eventos/i).first()).toBeVisible();
    await expect(page.getByText(/1 día · Martes/i).first()).toBeVisible();
    await expect(page.getByText(/1 día · Jueves/i).first()).toBeVisible();

    // Search a student
    const searchInput = page.getByPlaceholder(/Buscar persona/i);
    await searchInput.fill('Laura');
    await expect(page.getByText(/personas/i)).toBeVisible();
    await searchInput.fill('');

    // Filter to 1-day students and open one to test Laura-only isAlternate switch & role selector
    await page.getByRole('button', { name: /^1d ·/i }).click();
    const firstOneDayBtn = page
      .locator('main button')
      .filter({ hasText: /1 día ·|Flexible \(M\/J\)/ })
      .first();
    await firstOneDayBtn.click();

    const stuSheet = page.getByRole('dialog').last();
    const alternateSwitch = stuSheet.getByRole('switch');
    await expect(alternateSwitch).toBeVisible();
    const beforeChecked = await alternateSwitch.getAttribute('aria-checked');
    await alternateSwitch.click();
    await expect(alternateSwitch).toHaveAttribute(
      'aria-checked',
      beforeChecked === 'true' ? 'false' : 'true'
    );

    const roleSelect = stuSheet.getByLabel(/Rol en la app/i);
    await expect(roleSelect).toBeVisible();
    const roleOptions = await roleSelect.locator('option').allTextContents();
    expect(roleOptions.some((t) => /Miembro/i.test(t))).toBe(true);
    expect(roleOptions.some((t) => /Coach/i.test(t))).toBe(true);
    expect(roleOptions.some((t) => /Cofundadora/i.test(t))).toBe(true);
    await stuSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(stuSheet).toBeHidden();

    // Reset filter and create a new student
    await page.getByRole('button', { name: /^Todas$/i }).click();
    await page.getByRole('button', { name: /Añadir persona/i }).click();
    const newStuSheet = page.getByRole('dialog').last();
    await newStuSheet.getByPlaceholder('Nombre completo').fill('Elena E2E Prueba');
    await newStuSheet.getByPlaceholder('Email').fill('elena.e2e@shaleta.es');
    await newStuSheet.getByRole('button', { name: /Guardar persona/i }).click();
    await expect(newStuSheet).toBeHidden();
    await expect(page.getByText('Elena E2E Prueba')).toBeVisible();

    // --- Stats & Norma ---
    await page.getByRole('button', { name: /Stats & Norma/i }).click();
    await expect(page.getByText('Plazas libres en tiempo real')).toBeVisible();
    await expect(page.getByText('Fijas Martes')).toBeVisible();
    await expect(page.getByText('Fijas Jueves')).toBeVisible();
    await expect(page.getByText('2 días (M y J)')).toBeVisible();
    await expect(page.getByText('Flexibles (M/J)')).toBeVisible();
    await expect(page.getByText(/plaza[s]? libre[s]? ahora|Completo/i).first()).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Eventos: Retiros participant & Instagram modal, Domingos quorum & non-Sunday warning, Arte y Asana 50/50 split', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });

    await nav.getByRole('button', { name: /^Eventos$/i }).click();
    await expect(page.locator('header')).toContainText('Eventos');
    await assertNoHorizontalOverflow(page);

    // --- Retiros ---
    const retreatCardBtn = page
      .locator('main button')
      .filter({ hasText: /Plazas/ })
      .first();
    await retreatCardBtn.click();
    const retreatSheet = page.getByRole('dialog').last();
    await expect(retreatSheet).toContainText(/Centro de control · Retiro/i);

    // Open "+ Añadir participante" and add a new participant
    await retreatSheet.getByRole('button', { name: /\+ Añadir participante/i }).click();
    const addPartSheet = page.getByRole('dialog').last();
    await addPartSheet.getByRole('button', { name: /Persona nueva/i }).click();
    await addPartSheet.getByPlaceholder('Nombre y apellidos').fill('Lucía Retiro E2E');
    await addPartSheet.getByPlaceholder('WhatsApp (+34...)').fill('+34611223344');
    await addPartSheet.getByRole('button', { name: /Guardar participante/i }).click();
    await expect(page.getByRole('heading', { name: /Añadir participante/i })).toBeHidden();

    // Open Instagram share modal from retreat control center
    await retreatSheet.getByRole('button', { name: /Tarjeta Instagram/i }).click();
    const igSheet = page.getByRole('dialog').last();
    await expect(igSheet).toContainText('Tarjeta para Instagram');

    const previewImg = igSheet.locator('img[alt^="Tarjeta Instagram"]');
    await expect(previewImg).toBeVisible({ timeout: 15_000 });
    await expect(previewImg).toHaveAttribute('src', /^data:image\/png/);

    await igSheet.getByRole('button', { name: /Post \(1:1\)/i }).click();
    await expect(previewImg).toBeVisible({ timeout: 15_000 });
    await expect(previewImg).toHaveAttribute('src', /^data:image\/png/);

    await igSheet.getByRole('button', { name: /Story \(9:16\)/i }).click();
    await expect(previewImg).toBeVisible({ timeout: 15_000 });

    await igSheet.getByRole('button', { name: /Copiar enlace directo/i }).click();
    await igSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByText('Tarjeta para Instagram')).toBeHidden();

    await retreatSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(retreatSheet).toBeHidden();

    // --- Domingos ---
    await page.getByRole('button', { name: /^Domingos$/i }).click();
    await expect(page.getByRole('heading', { name: /Encuesta mensual de Domingos/i })).toBeVisible();
    await page.getByRole('button', { name: /Crear \/ publicar encuesta del mes/i }).click();
    const pollSheet = page.getByRole('dialog').last();
    await expect(pollSheet.getByRole('heading', { name: /Publicar encuesta mensual de Domingos/i })).toBeVisible();
    await pollSheet.getByRole('button', { name: /Publicar encuesta \(/i }).click();
    await expect(pollSheet).toBeHidden();
    await expect(page.getByText(/0 pag \+ 0 enc \/ 7/i).first()).toBeVisible();

    await expect(page.getByText(/Plazas confirmadas \(con pago\)/i).first()).toBeVisible();
    await expect(page.getByText(/Encuesta \(sin pagar\)/i).first()).toBeVisible();

    const mandatoryPayBtn = page
      .getByRole('button', { name: /Pedir pago obligatorio/i })
      .first();
    if (await mandatoryPayBtn.isVisible()) {
      await mandatoryPayBtn.click();
    }

    // Open "+ Nuevo", select Domingo en Sala, set a non-Sunday date (2026-12-30 Wednesday)
    await page.getByRole('button', { name: 'Nuevo evento' }).click();
    const newEvtSheet = page.getByRole('dialog').last();
    await newEvtSheet.locator('select').first().selectOption('SUNDAY_INDOOR');
    const dateInput = newEvtSheet.locator('input[type="date"]');
    await dateInput.fill('2026-12-30');
    await expect(newEvtSheet.getByText(/no en domingo/i)).toBeVisible();
    await newEvtSheet.getByRole('button', { name: /Ajustar a domingo/i }).click();
    await expect(dateInput).not.toHaveValue('2026-12-30');
    await expect(newEvtSheet.getByText(/no en domingo/i)).toBeHidden();
    await newEvtSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(newEvtSheet).toBeHidden();

    // --- Arte y Asana ---
    await page.getByRole('button', { name: /^Arte y Asana$/i }).click();
    const arteCardBtn = page
      .locator('main button')
      .filter({ hasText: /Break-even/ })
      .first();
    await arteCardBtn.click();
    const arteSheet = page.getByRole('dialog').last();
    await expect(arteSheet).toContainText(/Centro de control · Arte y Asana/i);
    await expect(arteSheet.getByText(/50 % Laura/i).first()).toBeVisible();
    await expect(arteSheet.getByText(/Reparto beneficio neto/i)).toBeVisible();

    await arteSheet.getByRole('button', { name: /Config\/Canva/i }).click();
    await expect(
      arteSheet.getByText(/Acceso compartido Cofundadora \(50 %\)/i)
    ).toBeVisible();
    const cofounderSwitch = arteSheet.getByRole('switch');
    await expect(cofounderSwitch).toBeVisible();
    const cfChecked = await cofounderSwitch.getAttribute('aria-checked');
    await cofounderSwitch.click();
    await expect(cofounderSwitch).toHaveAttribute(
      'aria-checked',
      cfChecked === 'true' ? 'false' : 'true'
    );
    await arteSheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(arteSheet).toBeHidden();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Finanzas: KPIs, payment method cards, AnnualCalendarGrid year switch, holiday room cost update, manual movement CRUD', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });

    await nav.getByRole('button', { name: /^Finanzas$/i }).click();
    await expect(page.locator('header')).toContainText('Finanzas');
    await assertNoHorizontalOverflow(page);

    // KPIs, < 40 €/h alert, 24 €/h room cost, Bizum/Efectivo/Transferencia cards
    const alertBanner = page.getByRole('alert');
    await expect(alertBanner).toBeVisible();
    await expect(alertBanner).toContainText(/por debajo de 40/i);

    await expect(page.getByText(/Beneficio real por hora/i)).toBeVisible();
    const roomCostLabel = page.getByText(/Coste sala \(24\s*€\/h\)/i).first();
    await expect(roomCostLabel).toBeVisible();
    const roomCostCard = roomCostLabel.locator('xpath=..');
    const roomCostBefore = (await roomCostCard.textContent()) ?? '';

    await expect(page.getByText('Ingresos cobrados por método')).toBeVisible();
    await expect(page.getByText(/^Bizum$/i).first()).toBeVisible();
    await expect(page.getByText(/^Efectivo$/i).first()).toBeVisible();
    await expect(page.getByText(/^Transf\.$/i).first()).toBeVisible();

    // Switch year on interactive AnnualCalendarGrid (2026 -> 2027)
    const calSection = page.locator('section[aria-label*="La Shaleta"]');
    await expect(
      calSection.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Calendario 2026 y festivos/i })
    ).toBeVisible();

    await calSection.getByRole('button', { name: 'Año siguiente' }).click();
    await expect(
      calSection.getByRole('heading', { name: /Calendario 2027 · La Shaleta/i })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Calendario 2027 y festivos/i })
    ).toBeVisible();

    // Switch back to 2026 and toggle an active Tue/Thu holiday to verify dynamic room cost updates
    await calSection.getByRole('button', { name: 'Año anterior' }).click();
    await expect(
      calSection.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })
    ).toBeVisible();

    const activeTueThuBtn = calSection
      .locator('button[aria-label*="Clase M/J activa"]')
      .first();
    await expect(activeTueThuBtn).toBeVisible();
    await activeTueThuBtn.click();
    await expect(roomCostCard).not.toHaveText(roomCostBefore);

    // Add and delete a manual movement
    await page.getByRole('button', { name: /^Añadir$/i }).click();
    const moveSheet = page.getByRole('dialog').last();
    await expect(moveSheet).toContainText('Nuevo movimiento');
    await moveSheet.getByPlaceholder('Concepto').fill('Incienso E2E Prueba');
    await moveSheet.getByPlaceholder('Importe (€)').fill('19.50');
    await moveSheet.getByRole('button', { name: /Guardar en balance/i }).click();
    await expect(moveSheet).toBeHidden();

    const movementRow = page
      .locator('main div.rounded-2xl')
      .filter({ hasText: 'Incienso E2E Prueba' })
      .first();
    await expect(movementRow).toBeVisible();
    await movementRow.getByRole('button', { name: 'Eliminar movimiento' }).click();
    await expect(page.getByText('Incienso E2E Prueba')).toHaveCount(0);

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Estudio: AnnualCalendarGrid year switch, Material Necesario PDF, Normativa, Roles asignados, Galería', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);
    const nav = page.getByRole('navigation', { name: 'Navegación principal' });

    await nav.getByRole('button', { name: /^Estudio$/i }).click();
    await expect(page.locator('header')).toContainText('Estudio');
    await assertNoHorizontalOverflow(page);

    // Interactive AnnualCalendarGrid (2026 -> 2027)
    const calSection = page.locator('section[aria-label*="La Shaleta"]');
    await expect(
      calSection.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })
    ).toBeVisible();
    await calSection.getByRole('button', { name: 'Año siguiente' }).click();
    await expect(
      calSection.getByRole('heading', { name: /Calendario 2027 · La Shaleta/i })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Calendario y festivos \(2027\)/i })
    ).toBeVisible();

    // Material Necesario PDF card
    await expect(
      page.getByRole('heading', { name: /Material Necesario \(Curso 2026–2027\)/i })
    ).toBeVisible();
    const pdfLink = page.getByRole('link', { name: /Descargar PDF/i });
    await expect(pdfLink).toHaveAttribute('href', '/docs/material-shaleta-2026-2027.pdf');

    // Roles asignados
    await expect(
      page.getByRole('heading', { name: /Roles asignados \(Coach y Cofundadora\)/i })
    ).toBeVisible();

    // Normativa (+ Apartado)
    await expect(
      page.getByRole('heading', { name: /Normativa del estudio/i })
    ).toBeVisible();
    const beforeNormCount = await page.getByRole('button', { name: 'Eliminar apartado' }).count();
    await page.getByRole('button', { name: '+ Apartado' }).click();
    await expect(page.getByRole('button', { name: 'Eliminar apartado' })).toHaveCount(
      beforeNormCount + 1
    );

    // Galería (Añadir foto sheet)
    await page.getByRole('button', { name: /Añadir foto/i }).click();
    const photoSheet = page.getByRole('dialog').last();
    await expect(photoSheet).toContainText('Añadir fotografía');
    await photoSheet
      .getByPlaceholder(/Título \(ej\. Práctica al atardecer\)/i)
      .fill('Foto E2E Estudio');
    await photoSheet
      .getByPlaceholder('Breve descripción')
      .fill('Descripción E2E de prueba.');
    await photoSheet.getByRole('button', { name: /Publicar en galería/i }).click();
    await expect(photoSheet).toBeHidden();
    await expect(page.getByText('Foto E2E Estudio')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });
});
