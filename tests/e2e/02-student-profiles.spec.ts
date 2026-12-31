import { expect, test } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachErrorGuards,
  enterDirectDemo,
  skipPreloader,
} from './helpers';

test.describe('Perfiles de Alumna: Eventos (Eva) y Shaleta (Anna)', () => {
  test('Alumna Eventos (Eva): sin Shaleta M/J, Domingos, Galería y solicitud de alta', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);
    await enterDirectDemo(page, /Miembro Eventos/i);

    // Landing en espacio estudiante de Eva
    await expect(page.getByText(/Hola,\s*Eva/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Miembro de Eventos/i)).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Pestaña Clases -> NO muestra segmento Shaleta (M/J), muestra Domingos y Calendario
    await page.getByRole('navigation').getByRole('button', { name: /Clases/i }).click();
    await expect(page.getByRole('heading', { name: /Domingos y Calendario/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /Shaleta \(M\/J\)/i })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })).toBeVisible();

    // Pestaña Galería visible
    await page.getByRole('navigation').getByRole('button', { name: /Galería/i }).click();
    await expect(page.getByRole('heading', { name: /^Galería$/i })).toBeVisible();
    await expect(page.locator('main button img').first()).toBeVisible({ timeout: 10_000 });

    // Volver a Inicio -> Pasar a Alumna Shaleta -> 1 día/sem (Martes) + Bizum (sin "alterna")
    await page.getByRole('navigation').getByRole('button', { name: /Inicio/i }).click();
    await page.getByRole('button', { name: /Pasar a Miembro Shaleta/i }).click();

    await expect(page.getByRole('heading', { name: /Pasar a Miembro Shaleta/i })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('body')).not.toContainText(/alterna|flexible/i);

    await page.getByRole('button', { name: /1 día\/sem \(Martes\)/i }).click();
    const upgradeDialog = page.getByRole('dialog');
    await expect(upgradeDialog.getByRole('button', { name: /^Bizum$/i })).toHaveCount(0);
    await expect(upgradeDialog.getByRole('button', { name: /^Transferencia$/i })).toHaveCount(0);
    await expect(upgradeDialog.getByText(/Efectivo/i).first()).toBeVisible();
    await upgradeDialog.getByRole('button', { name: /Enviar solicitud de alta/i }).click();

    // Verifica estado pendiente
    await expect(page.getByText(/Solicitud pendiente de validación por Laura/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/1 día\/sem · Martes/i)).toBeVisible();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });

  test('Alumna Shaleta (Anna Soler): inicio, clases, material PDF, calendario, retiros, galería y perfil', async ({
    page,
  }) => {
    const guards = attachErrorGuards(page);

    await page.goto('/');
    await skipPreloader(page);
    await enterDirectDemo(page, /Miembro Shaleta/i);

    // INICIO
    await expect(page.getByText(/Hola,\s*Anna/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Tu tarifa activa/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Mis inscripciones/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Recordatorio de pago de última semana -> SOLO efectivo + contacto con Laura (sin Bizum ni IBAN)
    await expect(page.getByRole('button', { name: /Copiar Bizum/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Copiar IBAN/i })).toHaveCount(0);
    await expect(
      page.getByText(/Ponte en contacto con Laura para hacer el pago de la mensualidad en efectivo/i)
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Contactar con Laura \(WhatsApp\)/i })
    ).toBeVisible();

    // Checkout de cuota Shaleta -> SOLO Efectivo (sin Bizum ni Transferencia) -> "Ya he pagado"
    const markCashPaidBtn = page.getByRole('button', { name: /Ya he pagado en efectivo/i });
    if (await markCashPaidBtn.isVisible()) {
      await markCashPaidBtn.click();
      const checkoutDialog = page.getByRole('dialog');
      await expect(checkoutDialog.getByRole('button', { name: /^Efectivo$/i })).toBeVisible({
        timeout: 10_000,
      });
      await expect(checkoutDialog.getByRole('button', { name: /^Bizum$/i })).toHaveCount(0);
      await expect(checkoutDialog.getByRole('button', { name: /^Transferencia$/i })).toHaveCount(0);
      await checkoutDialog.getByRole('button', { name: /Ya he pagado \(enviar a Laura\)/i }).click();
      await expect(
        checkoutDialog.getByRole('heading', { name: /Reserva en verificación/i })
      ).toBeVisible({ timeout: 10_000 });
      await expect(checkoutDialog).not.toContainText(/Bizum|Transferencia/i);
      await checkoutDialog.getByRole('button', { name: 'Cerrar', exact: true }).last().click();
      await expect(page.getByText(/Pendiente de confirmar por Laura/i)).toBeVisible({
        timeout: 10_000,
      });
    }

    // Campana de Avisos -> filtros Todos / Clases / Pagos / Eventos
    await page.getByRole('button', { name: /Notificaciones/i }).click();
    const avisosDialog = page.getByRole('dialog');
    await expect(avisosDialog.getByRole('heading', { name: /^Avisos$/i })).toBeVisible({
      timeout: 10_000,
    });
    for (const label of ['Todos', 'Clases', 'Pagos', 'Eventos']) {
      await avisosDialog.getByRole('button', { name: new RegExp(`^${label}$`, 'i') }).click();
    }
    await avisosDialog.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // CLASES
    await page.getByRole('navigation').getByRole('button', { name: /Clases/i }).click();
    await expect(page.getByRole('heading', { name: /^Clases$/i })).toBeVisible();

    // Material Necesario + enlace PDF + modal de zoom
    await expect(page.getByRole('heading', { name: /Material Necesario/i })).toBeVisible();
    const pdfLink = page.locator('a[href="/docs/material-shaleta-2026-2027.pdf"]').first();
    await expect(pdfLink).toBeVisible();

    await page.getByRole('button', { name: /Ampliar imagen de material necesario/i }).click();
    await expect(page.locator('img[alt*="ampliado"]')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // Badge de material extra (Rueda "Wheel")
    await expect(page.getByText(/Rueda "Wheel"/i).first()).toBeVisible();

    // Apuntarse a una clase futura disponible (si hay botón habilitado)
    const bookBtn = page.getByRole('button', { name: /Apuntarme a esta clase/i }).first();
    if (await bookBtn.isVisible()) {
      await bookBtn.click();
      await expect(page.getByText(/Plaza reservada/i).first()).toBeVisible({ timeout: 10_000 });
    }

    // Modal de confirmación de ausencia -> sin texto "liberar esterilla" ni "clase suelta"
    const absenceBtn = page.getByRole('button', { name: /Avisar ausencia/i }).first();
    await expect(absenceBtn).toBeVisible();
    await absenceBtn.click();
    await expect(page.getByRole('button', { name: /Confirmar ausencia/i })).toBeVisible({
      timeout: 10_000,
    });
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/liberar.*esterilla|clase suelta/i);
    await page.getByRole('button', { name: /^Cancelar$/i }).click();

    // Cambia a vista Mes -> título dinámico Calendario 2026 -> 2027
    await page.getByRole('button', { name: /^Mes$/i }).click();
    await expect(page.getByRole('heading', { name: /Calendario 2026 · La Shaleta/i })).toBeVisible();
    await page.getByRole('button', { name: /Año siguiente/i }).click();
    await expect(page.getByRole('heading', { name: /Calendario 2027 · La Shaleta/i })).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Cambia a segmento Domingos -> comprueba barra de encuesta / estado
    await page.getByRole('button', { name: /^Domingos$/i }).click();
    await expect(page.getByText(/plazas pagadas · .* en encuesta \/ mín\. 7/i).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/Plaza confirmada/i).first()).toBeVisible();

    // RETIROS -> abre dossier inscrito (Canva, programa, intolerancias)
    await page.getByRole('navigation').getByRole('button', { name: /Retiros/i }).click();
    await expect(page.getByRole('heading', { name: /Retiros & Talleres/i })).toBeVisible();
    await page.getByRole('button', { name: /Abrir dossier/i }).first().click();
    await expect(page.getByText(/Tu dossier de asistente/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Programa por días/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Guardar intolerancias/i })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();

    // GALERÍA -> imágenes cargan y lightbox abre
    await page.getByRole('navigation').getByRole('button', { name: /Galería/i }).click();
    const galleryImg = page.locator('main button img').first();
    await expect(galleryImg).toBeVisible({ timeout: 10_000 });
    const naturalWidth = await galleryImg.evaluate((el) => (el as HTMLImageElement).naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);
    await galleryImg.click();
    await expect(page.getByRole('button', { name: /Cerrar foto/i })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: /Cerrar foto/i }).click();

    // PERFIL -> cuota de calendario real (sin "alterna"), editar WhatsApp/intolerancias, modal Cambiar contraseña, botón push
    await page.getByRole('navigation').getByRole('button', { name: /Perfil/i }).click();
    await expect(page.getByRole('heading', { name: /Anna Soler/i })).toBeVisible();
    await expect(page.getByText(/clases en calendario/i)).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/alterna|flexible/i);

    const phoneInput = page.getByPlaceholder(/Teléfono WhatsApp/i);
    await phoneInput.fill('+34611223399');
    await page.getByRole('button', { name: /^Lactosa$/i }).click();
    await page.getByRole('button', { name: /Guardar contacto y preferencias/i }).click();

    // Botón de notificaciones push presente
    await expect(
      page.getByRole('button', { name: /Notificaciones push/i })
    ).toBeVisible();

    // Modal Cambiar contraseña abre y cierra limpiamente
    await page.getByRole('button', { name: /Cambiar contraseña/i }).click();
    await expect(page.getByRole('heading', { name: /Cambiar contraseña/i })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Cambiar contraseña/i })).toBeHidden();

    await assertNoHorizontalOverflow(page);
    guards.assertClean();
  });
});
