import { test, expect } from '@playwright/test';

async function goToModule(page, name) {
  await page.getByRole('link', { name }).click();
}

async function selectBasicRoute(page) {
  await page.goto('/');
  const search = page.getByPlaceholder(/Search attractions/i);
  await search.fill('Charminar', { force: true });
  await page.getByRole('button', { name: 'Set Start' }).click();

  await search.fill('Golconda Fort', { force: true });
  await page.getByRole('button', { name: '+ Goal' }).click();
  await search.fill('', { force: true });
}

async function selectStartOnly(page) {
  await page.goto('/');
  const search = page.getByPlaceholder(/Search attractions/i);
  await search.fill('Charminar', { force: true });
  await page.getByRole('button', { name: 'Set Start' }).click();
  await search.fill('', { force: true });
}

test.describe('Tourist Route Planner E2E', () => {
  test.setTimeout(60000);

  
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Backend connected')).toBeVisible({ timeout: 15000 });
  });

  test('Scenario 1: Generate itinerary successfully', async ({ page }) => {
    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);
    
    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=Path found').first()).toBeVisible({ timeout: 15000 });
  });

  test('Scenario 2: Budget too low', async ({ page }) => {
    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);
    
    const budgetInput = page.locator('input[type="number"]').first();
    await budgetInput.fill('1');

    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=No path found').first()).toBeVisible({ timeout: 15000 });
  });

  test('Scenario 3: Invalid attraction / API Failure Handling', async ({ page }) => {
    
    await page.route('**/api/search/run', route => {
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ detail: "Invalid attraction" })
      });
    });

    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);
    await page.click('button:has-text("Run ASTAR")');

    await expect(page.locator('text=Backend error').first()).toBeVisible({ timeout: 10000 });
  });

  test('Scenario 4: Time constraint exceeded', async ({ page }) => {
    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);

    const maxTimeInput = page.locator('input[type="number"]').nth(1);
    await maxTimeInput.fill('1');

    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=No path found').first()).toBeVisible({ timeout: 15000 });
  });

  test('Scenario 5: Weather changes recommendation', async ({ page }) => {
    await selectBasicRoute(page);
    await goToModule(page, /AI Travel Planner/);
    
    const weatherSelect = page.locator('select').nth(1);
    await weatherSelect.selectOption('rain');

    await page.click('button:has-text("Run Full Hybrid Pipeline")');
    await expect(page.locator('text=Hybrid done').first()).toBeVisible({ timeout: 20000 });
  });

  test('Scenario 6: Multi-goal route generation', async ({ page }) => {
    await selectBasicRoute(page);
    const birlaCard = page.locator('.card', { hasText: 'Birla Mandir' });
    await birlaCard.getByRole('button', { name: '+ Goal' }).click();

    await goToModule(page, /Route Finder/);
    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=Path found').first()).toBeVisible({ timeout: 15000 });
  });

  test('Scenario 7: Empty result handling', async ({ page }) => {
    await selectStartOnly(page);
    await goToModule(page, /Route Finder/);
    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=Select at least 1 goal').first()).toBeVisible({ timeout: 10000 });
  });

  test('Scenario 8: API failure handling (500 Error)', async ({ page }) => {
    await page.route('**/api/search/run', route => {
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: "Internal server error" })
      });
    });

    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);
    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=Backend error').first()).toBeVisible({ timeout: 10000 });
  });

  test('Scenario 9: Rate limit handling (429 Error)', async ({ page }) => {
    await page.route('**/api/search/run', route => {
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ message: "Too many requests" })
      });
    });

    await selectBasicRoute(page);
    await goToModule(page, /Route Finder/);
    await page.click('button:has-text("Run ASTAR")');
    await expect(page.locator('text=Backend error').first()).toBeVisible({ timeout: 10000 });
  });

  test('Scenario 10: Full happy-path user journey', async ({ page }) => {
    await selectBasicRoute(page);
    await goToModule(page, /Smart Schedule/);
    
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
    
    await page.click('button:has-text("Min-Conflicts")');
    
    await page.click('button:has-text("Schedule Attractions")');
    
    await expect(page.locator('text=Schedule Found').first()).toBeVisible({ timeout: 10000 });

    await goToModule(page, /AI Travel Planner/);
    await page.click('button:has-text("Run Full Hybrid Pipeline")');
    await expect(page.locator('text=Hybrid done').first()).toBeVisible({ timeout: 20000 });
  });

  test('Scenario 11: Switching city to Jaipur shows Jaipur attractions', async ({ page }) => {
    // Onboarding selects a city; Hyderabad remains the default.
    const citySelect = page.getByRole('combobox', { name: /city/i });
    await citySelect.selectOption({ label: 'Jaipur' });

    await expect(page.getByText('Hawa Mahal').first()).toBeVisible({ timeout: 15000 });
  });

});
