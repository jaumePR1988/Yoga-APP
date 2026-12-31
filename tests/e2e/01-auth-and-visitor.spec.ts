import { expect, test } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachErrorGuards,
  enterDirectDemo,
  enterProtectedDemo,
  openDemoAccordion,
  skipPreloader,
} from './helpers';

test.describe('Acceso, Auth y Flujo Invitada', () => {
  test('preloader abre pantalla de acceso con invitado y tabs de auth', async ({ page }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);

    await expect(page.getByRole('button', { name: /Entrar como visitante/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Iniciar sesión$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Crear cuenta$/i })).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('protección con PIN 2027 en perfiles de equipo y acceso directo en alumnas demo', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    // 1. Alumna Shaleta -> directo sin modal de PIN
    await page.goto('/');
    await skipPreloader(page);
    await enterDirectDemo(page, /Miembro Shaleta/i);
    await expect(page.getByText(/Hola,\s*Anna/i)).toBeVisible({ timeout: 10_000 });
    await assertNoHorizontalOverflow(page);

    // 2. Alumna Eventos -> directo sin modal de PIN
    await page.goto('/');
    await skipPreloader(page);
    await enterDirectDemo(page, /Miembro Eventos/i);
    await expect(page.getByText(/Hola,\s*Eva/i)).toBeVisible({ timeout: 10_000 });

    // 3. Profesora Coach -> badge PIN, rechaza 0000, abre con 2027
    await page.goto('/');
    await skipPreloader(page);
    await openDemoAccordion(page);
    await expect(page.getByRole('button', { name: /Equipo Coach/i })).toContainText('PIN');
    await expect(page.getByRole('button', { name: /Cofundadora Arte y Asana/i })).toContainText('PIN');
    await expect(page.getByRole('button', { name: /Laura · Directora/i })).toContainText('PIN');

    await enterProtectedDemo(page, /Equipo Coach/i, '2027');
    await expect(page.getByText(/Hola,\s*Ina|Espacio Coach|Asistencia/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // 4. Cofundadora Arte y Asana -> rechaza 1111, abre con 2027
    await page.goto('/');
    await skipPreloader(page);
    await openDemoAccordion(page);
    await page.getByRole('button', { name: /Cofundadora Arte y Asana/i }).click();
    const pinInput = page.locator('form input[type="password"][inputmode="numeric"]');
    await expect(pinInput).toBeVisible({ timeout: 10_000 });
    const pinForm = pinInput.locator('xpath=ancestor::form[1]');
    await pinInput.fill('1111');
    await pinForm.getByRole('button', { name: /^Entrar$/i }).click();
    await expect(pinForm.getByText(/Código incorrecto/i)).toBeVisible({ timeout: 10_000 });
    await pinInput.fill('2027');
    await pinForm.getByRole('button', { name: /^Entrar$/i }).click();
    await expect(pinInput).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText(/Arte y Asana|Clàudia|Claudia/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // 5. Laura · Directora -> rechaza 0000, abre con 2027
    await page.goto('/');
    await skipPreloader(page);
    await enterProtectedDemo(page, /Laura · Directora/i, '2027');
    await expect(page.getByText(/Dirección|Hoy|Panel|Laura/i).first()).toBeVisible({
      timeout: 15_000,
    });

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('login real con Firebase Auth (alumna.prueba@shaleta.es)', async ({ page }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);

    await page.getByLabel(/Correo electrónico/i).fill('alumna.prueba@shaleta.es');
    await page.getByLabel(/Contraseña/i).first().fill('Shaleta2027');
    await page.getByRole('button', { name: /Entrar a mi espacio/i }).click();

    await expect(page.getByText(/Hola,\s*Alumna/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Tu tarifa activa|2 días\/semana/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('heading', { name: /Encuesta de Domingos/i })).toBeVisible({
      timeout: 10_000,
    });

    // Verifica acceso a Clases Shaleta M/J y Material Necesario
    await page.getByRole('navigation').getByRole('button', { name: /Clases/i }).click();
    await expect(page.getByRole('button', { name: /Shaleta \(M\/J\)/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('heading', { name: /Material Necesario/i })).toBeVisible({
      timeout: 10_000,
    });

    // Cambia a Domingos -> Encuesta de Domingos -> vota en el domingo 6/7 (Gallecs) -> pasa a 7/7 live
    await page.getByRole('button', { name: /^Domingos$/i }).click();
    const pollCard = page.locator('section[aria-label^="Encuesta de Domingos"]');
    await expect(pollCard).toBeVisible({ timeout: 10_000 });

    const gallecsRow = pollCard
      .locator('div.p-3\\.5')
      .filter({ hasText: /Domingo al Aire Libre · Gallecs/i })
      .first();
    await expect(gallecsRow).toBeVisible({ timeout: 10_000 });
    await gallecsRow.getByRole('button', { name: /Me va bien \(encuesta\)/i }).click();
    await expect(gallecsRow.getByText(/¡Mín\. 7 alcanzado!/i)).toBeVisible({ timeout: 10_000 });
    await expect(gallecsRow.getByRole('button', { name: /¡Somos ≥7! Pagar ahora/i })).toBeVisible({
      timeout: 10_000,
    });

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Crear cuenta: flujo completo sin contaminar Firebase Auth y sin texto de alternancia', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    // Intercepta únicamente el endpoint de registro real para no crear usuarios basura en Firebase Auth.
    // Al devolver error de red, registerUserAccount activa su fallback local y nos permite verificar toda la UI.
    await page.route('**/identitytoolkit.googleapis.com/**/accounts:signUp**', async (route) => {
      await route.abort('internetdisconnected');
    });

    await page.goto('/');
    await skipPreloader(page);

    await page.getByRole('button', { name: /^Crear cuenta$/i }).click();

    const uniqueEmail = `test.e2e.${Date.now()}@shaleta-demo.local`;
    await page.getByPlaceholder(/Nombre y apellidos/i).fill('Nuria Test');
    await page.getByPlaceholder('tu@correo.es').fill(uniqueEmail);
    await page.locator('form input[type="password"]').fill('Shaleta2027');
    await page.getByPlaceholder('+34 600 123 456').fill('+34600112233');

    // Selecciona intolerancia y solicita plaza en Shaleta
    await page.getByRole('button', { name: /^Gluten$/i }).click();
    await page.getByRole('button', { name: /Solicitar plaza en Shaleta/i }).click();

    // Verifica las 3 opciones fijas y ausencia total de "alterna"
    await expect(page.getByRole('button', { name: /1 día · Martes/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /1 día · Jueves/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /2 días · Mar\/Jue/i })).toBeVisible();
    await expect(page.locator('form')).not.toContainText(/alterna|flexible/i);

    await page.getByRole('button', { name: /1 día · Jueves/i }).click();
    await page.getByRole('button', { name: /Crear cuenta y solicitar plaza/i }).click();

    await expect(page.getByText(/Hola,\s*Nuria/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Solicitud pendiente de validación por Laura/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('body')).not.toContainText(/alterna|flexible/i);

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('flujo Invitada completo: audio, agenda, checkout, galería, info y FAQ', async ({ page }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);

    // Entrar como Invitado
    await page.getByRole('button', { name: /Entrar como visitante/i }).click();
    await expect(page.getByText(/Tu pausa cálida de yoga y calma/i)).toBeVisible({
      timeout: 10_000,
    });
    await assertNoHorizontalOverflow(page);

    // Home -> hoja de audio (3 presets orgánicos, sin "cuenco")
    await page.getByRole('button', { name: /Bambú, agua y calma/i }).click();
    await expect(page.getByRole('button', { name: /Lluvia & Calma/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /Brisa de Gallecs/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Calma de Shaleta/i })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/cuenco/i);

    // Play / Pause + guía de respiración 4-4-6
    const playToggle = page.getByRole('button', { name: /Reproducir música|Pausar música/i });
    await expect(playToggle).toBeVisible();
    await playToggle.click();

    const breathBtn = page.getByRole('button', { name: /Respiración guiada 4-4-6/i });
    await breathBtn.click();
    await expect(page.getByRole('button', { name: /Detener guía 4-4-6/i })).toBeVisible({
      timeout: 5_000,
    });
    await page.getByRole('button', { name: /Detener guía 4-4-6/i }).click();

    // Cierra hoja de audio
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Agenda -> Lista <-> Mes y título dinámico 2026 -> 2027
    await page.getByRole('navigation').getByRole('button', { name: /Agenda/i }).click();
    await expect(page.getByRole('heading', { name: /Agenda Shaleta/i })).toBeVisible();

    await page.getByRole('button', { name: /^Mes$/i }).click();
    await expect(page.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })).toBeVisible();
    await page.getByRole('button', { name: /Año siguiente/i }).click();
    await expect(page.getByRole('heading', { name: /Calendario 2027 · La Shaleta/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.getByRole('button', { name: /^Lista$/i }).click();

    // Encuesta de Domingos visible arriba de la lista
    await expect(page.locator('section[aria-label^="Encuesta de Domingos"]')).toBeVisible({
      timeout: 10_000,
    });

    // Abre Domingo Restaurativo en Sala -> barra de encuesta -> Checkout
    await page.getByRole('button', { name: /Domingo Restaurativo en Sala/i }).first().click();
    const evtDialog = page.getByRole('dialog');
    await expect(evtDialog.getByText(/plazas pagadas · .* en encuesta \/ mín\. 7/i)).toBeVisible({
      timeout: 10_000,
    });

    // Botón de reserva (en seed evt-sun-sala ya alcanzó el mínimo de 7: 6 pagadas + 2 encuesta)
    await evtDialog.getByRole('button', { name: /Reservar y pagar/i }).click();

    // Verifica estrictamente los 3 métodos de pago directos (sin Wallet/Tarjeta/Apple Pay/Google Pay)
    const bizumBtn = page.getByRole('button', { name: /^Bizum$/i });
    const cashBtn = page.getByRole('button', { name: /^Efectivo$/i });
    const transferBtn = page.getByRole('button', { name: /^Transferencia$/i });
    await expect(bizumBtn).toBeVisible({ timeout: 10_000 });
    await expect(cashBtn).toBeVisible();
    await expect(transferBtn).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/Wallet|Tarjeta|Apple Pay|Google Pay/i);

    // Rellena datos de invitada, acepta política de no cancelación y registra en Efectivo
    await page.getByPlaceholder(/Nombre y apellidos/i).fill('Marta Invitada');
    await page.getByPlaceholder('+34 600 123 456').fill('+34655443322');
    await page.getByPlaceholder('tu@correo.es').fill('marta.invitada@ejemplo.es');
    await page.locator('input[type="checkbox"]').check();
    await cashBtn.click();
    await expect(page.getByText(/efectivo/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Registrar sin abrir WhatsApp/i }).click();
    await expect(page.getByText(/Pendiente de verificar/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: 'Cerrar', exact: true }).last().click();

    // Galería -> filtro, lightbox, siguiente y cerrar
    await page.getByRole('navigation').getByRole('button', { name: /Galería/i }).click();
    await expect(page.getByRole('heading', { name: /^Galería$/i })).toBeVisible();
    await page.getByRole('button', { name: /^Gallecs$/i }).click();
    await page.getByRole('button', { name: /^Todo$/i }).click();

    const firstGalleryItem = page.locator('main button img').first();
    await expect(firstGalleryItem).toBeVisible({ timeout: 10_000 });
    await firstGalleryItem.click();
    await expect(page.getByRole('button', { name: /Cerrar foto/i })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: /^Siguiente$/i }).click();
    await expect(page.getByText(/2\s*\//)).toBeVisible();
    await page.getByRole('button', { name: /Cerrar foto/i }).click();
    await expect(page.getByRole('button', { name: /Cerrar foto/i })).toBeHidden();

    // Info / Estudio (tab "Shaleta") -> tarifa 1 día/sem -> waitlist preselecciona 1 día + día fijo (sin "alterna")
    await page.getByRole('navigation').getByRole('button', { name: /^Shaleta$/i }).click();
    await expect(page.getByRole('heading', { name: /Tarifas Shaleta/i })).toBeVisible();
    await page.getByRole('button', { name: /1 día\/sem/i }).first().click();

    await expect(page.getByRole('heading', { name: /Solicitar plaza en Shaleta/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /Martes fijo/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Jueves fijo/i })).toBeVisible();
    await expect(page.locator('form')).not.toContainText(/alterna|flexible/i);
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Expande un acordeón FAQ
    const faqBtn = page.getByRole('button', {
      name: /¿Necesito experiencia previa para venir a Shaleta\?/i,
    });
    await faqBtn.click();
    await expect(page.getByText(/No hace falta experiencia ni flexibilidad previa/i)).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('deep link /?event=evt-sun-sala abre la ficha del evento automáticamente', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/?event=evt-sun-sala');

    // El deep link /?event=evt-sun-sala entra directamente en VisitorApp y auto-abre el diálogo del evento
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByRole('heading', { name: /Domingo Restaurativo en Sala/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(dialog.getByText(/plazas pagadas · .* en encuesta \/ mín\. 7/i)).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });
});
